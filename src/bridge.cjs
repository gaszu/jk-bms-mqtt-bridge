'use strict';
const net = require('node:net');
const { Framer, inspect, decodeData } = require('./protocol.cjs');
const { identity, discovery } = require('./discovery.cjs');

// No MQTT subscription can reach the TCP socket. In future, optional control
// must be a separate explicitly configured component with exclusive bus
// ownership; this process deliberately has no socket.write path.
function runBridge(cfg, mqtt, log = console.log) {
    const bridgeStatus = identity(cfg, 0).bridgeStatus;
    // Discovery is per MQTT session; lastData tracks only published fresh DATA.
    // Layout (SETUP cell count) is per addressed BMS and per TCP session.
    const discovered = new Set(), lastData = new Map(), packCounts = new Map();
    const counts = { bytes:0, validData:0, validSetup:0, drops:0 };
    let socket, reconnect, stopped = false, mqttReady = false, readyGeneration = 0;
    const send = (topic, value, options = {}) => {
        if (mqtt.connected) mqtt.publish(topic, String(value), options);
    };
    const availability = (address, state) => {
        send(identity(cfg, address).bmsStatus, state, {retain:true,qos:1});
    };
    function offlineAll() {
        for (const address of lastData.keys()) availability(address, 'offline');
        lastData.clear();
    }
    function onMqttConnect() {
        // Retained per-BMS availability may survive a previous process crash.
        // Clear all possible addresses before setting the global state online.
        mqttReady = false;
        discovered.clear();
        lastData.clear();
        const generation = ++readyGeneration;
        // 1 global + 16 possible address statuses, no sensor discovery yet.
        let remaining = 17;
        const confirmed = error => {
            if (generation !== readyGeneration || stopped || !mqtt.connected) return;
            if (error) {
                ++readyGeneration;
                return;
            }
            if (--remaining === 0) {
                mqtt.publish(bridgeStatus,'online',{retain:true,qos:1},err=>{
                    if (generation === readyGeneration && !err && mqtt.connected && !stopped) mqttReady = true;
                });
            }
        };
        mqtt.publish(bridgeStatus,'offline',{retain:true,qos:1},confirmed);
        for (let address=0; address<=15; address++)
            mqtt.publish(identity(cfg,address).bmsStatus,'offline',{retain:true,qos:1},confirmed);
        mqtt.subscribe(cfg.mqtt_discovery_prefix + '/status', {qos:0}, err => {if(err) log('MQTT discovery status subscription failed');});
    }
    mqtt.on('connect', onMqttConnect);
    mqtt.on('close', () => { mqttReady = false; ++readyGeneration; discovered.clear(); lastData.clear(); });
    mqtt.on('message', (topic, payload) => {
        if (topic === cfg.mqtt_discovery_prefix + '/status' && payload.toString() === 'online') discovered.clear();
    });
    mqtt.on('error', () => { log('MQTT connection error'); });

    // Bound the diagnostics key set even for many unsupported byte lengths.
    // Logs contain aggregate counters, not raw payload or credentials.
    function reject(reason) {
        counts.drops++;
        const key = reason.startsWith('unsupported_') && /^unsupported_[0-9]+$/.test(reason) &&
            !['unsupported_300','unsupported_310'].includes(reason) ? 'unsupported_other_length' : reason;
        counts[key] = (counts[key] || 0) + 1;
    }
    function onReply(frame) {
        // Gate all DATA/SETUP before reading addresses or measurement offsets.
        const verdict = inspect(frame);
        if (verdict.reason) { reject(verdict.reason); return; }
        const { type, address } = verdict;
        if (type === 1) {
            counts.validSetup++;
            const count = frame.readInt32LE(114);
            packCounts.set(address, count >= 1 && count <= 16 ? count : null);
            if (packCounts.get(address) === null) {
                if (lastData.has(address)) availability(address,'offline');
                lastData.delete(address);
                reject('unsupported_cell_count');
            }
            return;
        }
        // SETUP is optional; use configured count until an addressed SETUP is
        // seen in this socket session. A known unsupported count stays offline.
        const cellCount = packCounts.has(address) ? packCounts.get(address) : cfg.cell_count;
        if (cellCount === null) { reject('unsupported_cell_count'); return; }
        counts.validData++;
        if (!mqttReady) return;
        const state = decodeData(frame, cellCount);
        const first = !lastData.has(address);
        const x = identity(cfg, address);
        for (const [key, value] of Object.entries(state)) {
            const d = discovery(cfg, address, key);
            if (!discovered.has(d.topic)) {
                discovered.add(d.topic);
                send(d.topic, JSON.stringify(d.config), {retain:true,qos:1});
            }
            send(d.config.state_topic, value, {retain:false,qos:0});
        }
        lastData.set(address, Date.now());
        if (first) availability(address,'online');
        // QoS0 states are intentionally not retained: stale readings are not
        // revived by MQTT re-connect or HA restart.
    }

    function connect() {
        if (stopped) return;
        const framer = new Framer(); // no retained bytes across connections
        const local = socket = net.createConnection(cfg.gateway.port, cfg.gateway.host);
        packCounts.clear();
        local.on('connect', () => log('Gateway connected (receive-only)'));
        local.on('data', chunk => {
            if (socket !== local || stopped) return;
            counts.bytes += chunk.length;
            framer.push(chunk, onReply, reject);
        });
        local.on('error', () => { log('Gateway connection error'); });
        local.on('close', () => {
            if (socket !== local || stopped) return;
            socket = undefined;
            offlineAll();
            reconnect = setTimeout(connect, 2000);
        });
        // A hung socket with no received bytes is closed and reconnected; this
        // also handles never receiving the first byte. No probe bytes are sent.
        local.setTimeout(cfg.offline_seconds * 1000, () => local.destroy());
    }
    const timer = setInterval(() => {
        // Per-BMS expiry is independent of traffic for its neighbours.
        const cutoff = Date.now() - cfg.offline_seconds * 1000;
        for (const [address, t] of lastData) if (t <= cutoff) {
            availability(address,'offline');
            lastData.delete(address);
        }
    }, Math.min(1000, cfg.offline_seconds * 1000));
    const statsTimer = setInterval(() => log('Gateway diagnostics ' + JSON.stringify(counts)), 60000);
    connect();

    function stop() {
        stopped = true;
        mqttReady = false;
        ++readyGeneration;
        clearInterval(timer);
        clearInterval(statsTimer);
        clearTimeout(reconnect);
        if (socket) socket.destroy();
        offlineAll();
        return new Promise(resolve => {
            if (!mqtt.connected) { mqtt.end(true); resolve(); return; }
            // Keep the timeout active through end(): a broker might ACK our
            // last will override yet stall an earlier QoS acknowledgement.
            let finished=false;
            const finish=()=>{if(!finished){finished=true;clearTimeout(fallback);resolve();}};
            const fallback=setTimeout(()=>{mqtt.end(true);finish();},2000);
            mqtt.publish(bridgeStatus,'offline',{retain:true,qos:1},err=>{
                if(finished)return;
                if(err){mqtt.end(true);finish();}
                else mqtt.end(false,{},finish);
            });
        });
    }
    return { stop, counts };
}
module.exports = {runBridge};
