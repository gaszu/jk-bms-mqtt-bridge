'use strict';
const net = require('node:net');
const { Framer, inspect, decodeData } = require('./protocol.cjs');
const { identity, discovery, diagnosticIdentity, diagnosticDiscovery } = require('./discovery.cjs');

// No MQTT subscription can reach the TCP socket. In future, optional control
// must be a separate explicitly configured component with exclusive bus
// ownership; this process deliberately has no socket.write path.
function runBridge(cfg, mqtt, log = console.log) {
    const bridgeStatus = identity(cfg, 0).bridgeStatus;
    // Discovery is per MQTT session; lastData tracks only published fresh DATA.
    // Layout (SETUP cell count) is per addressed BMS and per TCP session.
    // Observed remembers diagnostic timestamps, never a reusable measurement.
    const discovered = new Set(), lastData = new Map(), packCounts = new Map();
    const observed = new Map(), diagValues = new Map(), recentLog = new Map();
    const counts = { bytes:0, validData:0, validSetup:0, drops:0 };
    let socket, reconnect, stopped = false, mqttReady = false, readyGeneration = 0;
    let gatewayState = 'connecting', haState = 'unknown', haReceivedAt = null;
    let session = 0, retryDelay = 2000, lastReject = null;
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
    function announce(d) {
        if (!discovered.has(d.topic)) {
            discovered.add(d.topic);
            send(d.topic, JSON.stringify(d.config), {retain:true,qos:1});
        }
    }
    function stateDiag(topic, value) {
        // Only state changes + periodic age updates; no QoS1 diagnostic
        // backlog if MQTT becomes unresponsive. Configs remain retained QoS1.
        const str = String(value);
        if (diagValues.get(topic) === str) return;
        diagValues.set(topic,str);
        send(topic,str,{retain:true,qos:0});
    }
    function fieldDiag(address, key, label, value, kind = 'text') {
        const d = diagnosticDiscovery(cfg,address,key,label,kind);
        announce(d);
        if (value !== undefined && value !== null) stateDiag(d.config.state_topic,value);
    }
    function reasonFor(address, now) {
        const sample = observed.get(address);
        if (gatewayState !== 'connected') return 'Gateway ' + gatewayState;
        if (packCounts.has(address) && packCounts.get(address) === null) return 'Unsupported BMS cell count';
        if (!sample || sample.session !== session) return 'Waiting for valid DATA after TCP reconnect';
        if (now - sample.at >= cfg.offline_seconds * 1000) return 'No fresh DATA (stale)';
        if (!lastData.has(address)) return 'Waiting for fresh DATA publication';
        return 'Receiving fresh DATA';
    }
    function publishDiagnostics() {
        if (!mqttReady || !mqtt.connected || stopped) return;
        const now = Date.now(), root = diagnosticIdentity(cfg,null).base;
        announce(diagnosticDiscovery(cfg,null,'mqtt_connected','Łączność MQTT / MQTT connection','mqtt'));
        fieldDiag(null,'ha_status','Status HA / Home Assistant status',haState);
        fieldDiag(null,'gateway_status','Status bramki / Gateway status',gatewayState);
        // Birth/will is only the latest reported status: absent retained
        // message means unknown, not "HA offline". It is not a heartbeat.
        const haReason = haState === 'online' ? 'HA reports online' :
            haState === 'offline' ? 'HA reports offline' : 'HA status unknown (no birth/will)';
        const fresh = [...lastData.values()].filter(t=>now-t < cfg.offline_seconds*1000).length;
        const latestRejection = lastReject?.session === session ? '; last rejection: ' + lastReject.reason : '';
        const detail = gatewayState !== 'connected' ? 'Gateway ' + gatewayState :
            fresh ? 'Fresh DATA from ' + fresh + ' BMS' :
                (observed.size ? 'Waiting for fresh valid DATA' : 'Waiting for first valid DATA') + latestRejection;
        fieldDiag(null,'reason','Stan komunikacji / Communication reason',haReason + '; ' + detail);
        // Receive time (including retained birth/will), not a heartbeat and
        // not an assumed HA uptime. Unknown is explicit without a timestamp.
        fieldDiag(null,'ha_signal_received','Odebrano status HA / HA signal received',
            haReceivedAt === null ? 'unknown' : new Date(haReceivedAt).toISOString());
        const newest = Math.max(0,...[...observed.values()].map(s=>s.at));
        stateDiag(root+'/data_seen',newest ? 'online' : 'offline');
        fieldDiag(null,'last_data_at','Ostatnia poprawna DATA / Last valid DATA',
            newest ? new Date(newest).toISOString() : null,'timestamp');
        fieldDiag(null,'last_data_age','Wiek DATA / DATA age',newest ? Math.max(0,Math.floor((now-newest)/1000)) : null,'age');
        for (const [address,sample] of observed) {
            const base = diagnosticIdentity(cfg,address).base;
            stateDiag(base+'/seen','online');
            fieldDiag(address,'reason','Stan komunikacji BMS / BMS communication',reasonFor(address,now));
            fieldDiag(address,'last_data_at','Ostatnia poprawna DATA / Last valid DATA',new Date(sample.at).toISOString(),'timestamp');
            fieldDiag(address,'last_data_age','Wiek DATA / DATA age',Math.max(0,Math.floor((now-sample.at)/1000)),'age');
        }
    }
    function limitedLog(key, message) {
        // Repeated reconnect failures on a broken network must not flood HA logs.
        const now = Date.now();
        if (!recentLog.has(key) || now-recentLog.get(key)>=60000) {
            recentLog.set(key,now);
            log(message);
        }
    }
    function onMqttConnect() {
        // Retained per-BMS availability may survive a previous process crash.
        // Clear all addresses and diagnostic-seen flags before going online.
        mqttReady = false;
        discovered.clear();
        diagValues.clear();
        lastData.clear();
        haState = 'unknown';
        haReceivedAt = null;
        const generation = ++readyGeneration;
        // 1 global + 16 telemetry + 16 diagnostic statuses + 1 root data-seen.
        let remaining = 34;
        const confirmed = error => {
            if (generation !== readyGeneration || stopped || !mqtt.connected) return;
            if (error) {
                ++readyGeneration;
                limitedLog('mqtt-init','MQTT availability initialization failed');
                return;
            }
            if (--remaining === 0) {
                mqtt.publish(bridgeStatus,'online',{retain:true,qos:1},err=>{
                    if (generation === readyGeneration && !err && mqtt.connected && !stopped) {
                        mqttReady = true;
                        publishDiagnostics();
                    }
                });
            }
        };
        mqtt.publish(bridgeStatus,'offline',{retain:true,qos:1},confirmed);
        mqtt.publish(diagnosticIdentity(cfg,null).base+'/data_seen','offline',{retain:true,qos:1},confirmed);
        for (let address=0; address<=15; address++) {
            mqtt.publish(identity(cfg,address).bmsStatus,'offline',{retain:true,qos:1},confirmed);
            mqtt.publish(diagnosticIdentity(cfg,address).base+'/seen','offline',{retain:true,qos:1},confirmed);
        }
        mqtt.subscribe(cfg.ha_status_topic, {qos:0}, err => {if(err) limitedLog('mqtt-subscribe','MQTT HA status subscription failed');});
    }
    mqtt.on('connect', onMqttConnect);
    mqtt.on('close', () => {
        mqttReady = false;
        ++readyGeneration;
        discovered.clear();
        diagValues.clear();
        lastData.clear();
        haState = 'unknown';
        haReceivedAt = null;
    });
    mqtt.on('message', (topic, payload) => {
        if (topic !== cfg.ha_status_topic) return;
        const state = payload.toString();
        if (state !== 'online' && state !== 'offline') return;
        haState = state;
        haReceivedAt = Date.now();
        if (state === 'online') discovered.clear();
        publishDiagnostics();
    });
    mqtt.on('error', () => { limitedLog('mqtt-error','MQTT connection error'); });

    function reject(reason) {
        counts.drops++;
        const key = reason.startsWith('unsupported_') && /^unsupported_[0-9]+$/.test(reason) &&
            !['unsupported_300','unsupported_310'].includes(reason) ? 'unsupported_other_length' : reason;
        counts[key] = (counts[key] || 0) + 1;
        // A bad frame cannot prove an address; report its reason at bridge
        // level instead. First rejection is immediate, subsequent ones are
        // coalesced by the diagnostic timer.
        const first = !lastReject || lastReject.session !== session;
        const reasons = { checksum:'JK checksum mismatch', ack_crc:'ACK CRC mismatch',
            header_type:'unsupported JK type/header', ack_shape:'ACK address/function/register mismatch',
            setup_address_mismatch:'SETUP address conflicts with ACK',
            unsupported_300:'300-byte profile has no independent ACK identity',
            unsupported_310:'310-byte profile not supported',
            unsupported_other_length:'unsupported frame length',
            unsupported_cell_count:'unsupported cell count',short_candidate:'short candidate',buffer_limit:'frame buffer limit' };
        lastReject = {session,reason:reasons[key] || 'unsupported frame'};
        if (first) publishDiagnostics();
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
                publishDiagnostics();
            }
            return;
        }
        // SETUP is optional; use configured count until an addressed SETUP is
        // seen in this socket session. A known unsupported count stays offline.
        const cellCount = packCounts.has(address) ? packCounts.get(address) : cfg.cell_count;
        if (cellCount === null) { reject('unsupported_cell_count'); return; }
        counts.validData++;
        const received = Date.now();
        observed.set(address,{at:received,session});
        if (!mqttReady) return;
        const state = decodeData(frame, cellCount);
        const first = !lastData.has(address);
        for (const [key, value] of Object.entries(state)) {
            const d = discovery(cfg, address, key);
            announce(d);
            send(d.config.state_topic, value, {retain:false,qos:0});
        }
        lastData.set(address, received);
        if (first) {
            availability(address,'online');
            publishDiagnostics();
        }
        // QoS0 states are intentionally not retained: stale readings are not
        // revived by MQTT re-connect or HA restart.
    }

    function connect() {
        if (stopped) return;
        gatewayState = 'connecting';
        publishDiagnostics();
        const framer = new Framer(); // no retained bytes across connections
        const local = socket = net.createConnection(cfg.gateway.port, cfg.gateway.host);
        session++;
        packCounts.clear();
        local.on('connect', () => {
            if (socket !== local || stopped) return;
            gatewayState = 'connected';
            retryDelay = 2000;
            limitedLog('gateway-connected','Gateway connected (receive-only)');
            publishDiagnostics();
        });
        local.on('data', chunk => {
            if (socket !== local || stopped) return;
            counts.bytes += chunk.length;
            framer.push(chunk, onReply, reject);
        });
        local.on('error', () => { limitedLog('gateway-error','Gateway connection error'); });
        local.on('close', () => {
            if (socket !== local || stopped) return;
            socket = undefined;
            gatewayState = 'disconnected';
            offlineAll();
            publishDiagnostics();
            // The one retry timer is bounded by an exponential backoff; no
            // concurrent socket or unbounded queue of retry attempts.
            reconnect = setTimeout(connect, retryDelay);
            retryDelay = Math.min(30000,retryDelay*2);
        });
        // A hung socket with no received bytes is closed and reconnected; this
        // also handles never receiving the first byte. No probe bytes are sent.
        local.setTimeout(cfg.offline_seconds * 1000, () => local.destroy());
    }
    const timer = setInterval(() => {
        // Per-BMS expiry is independent of traffic for its neighbours.
        const cutoff = Date.now() - cfg.offline_seconds * 1000;
        let change = false;
        for (const [address, t] of lastData) if (t <= cutoff) {
            availability(address,'offline');
            lastData.delete(address);
            change = true;
        }
        if (change) publishDiagnostics();
    }, Math.min(1000, cfg.offline_seconds * 1000));
    const diagTimer = setInterval(publishDiagnostics,10000);
    const statsTimer = setInterval(() => log('Gateway diagnostics ' + JSON.stringify(counts)), 60000);
    connect();

    function stop() {
        stopped = true;
        mqttReady = false;
        ++readyGeneration;
        clearInterval(timer);
        clearInterval(diagTimer);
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
