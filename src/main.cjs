'use strict';
const mqtt = require('mqtt');
const { readConfig } = require('./config.cjs');
const { identity, VERSION } = require('./discovery.cjs');
const { runBridge } = require('./bridge.cjs');
let cfg;
try { cfg = readConfig(); } catch(error) {
    // Invalid raw JSON errors can contain config fragments; avoid logging secrets.
    console.error('Configuration invalid: ' + error.message);
    process.exitCode = 1;
}
if (cfg) {
    console.log('JK-BMS passive MQTT bridge ' + VERSION);
    // MQTT connection is separate from the gateway socket. The retained LWT
    // invalidates all BMS availability when this process dies unexpectedly.
    const client = mqtt.connect({
        protocol: cfg.mqtt_tls ? 'mqtts' : 'mqtt',
        host:cfg.mqtt.host,port:cfg.mqtt.port,
        username:cfg.mqttuser,password:cfg.mqttpass,
        clientId:'jkbms-passive-' + cfg.bridge_id,
        reconnectPeriod:2000,connectTimeout:10000,queueQoSZero:false,
        clean:true,will:{topic:identity(cfg,0).bridgeStatus,payload:'offline',retain:true,qos:1}
    });
    const bridge = runBridge(cfg, client);
    let closing = false;
    const stop = async () => {
        if (closing) return;
        closing = true;
        await bridge.stop();
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
}
