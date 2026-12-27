'use strict';
const fs = require('node:fs');
function endpoint(value, name) {
    // Match the inherited host:port notation (bracketed IPv6 is supported).
    if (typeof value !== 'string' || !value.trim() || /[/@?#\s]/.test(value)) throw new Error(name + ': expected host:port');
    let u;
    try { u = new URL('tcp://' + value); } catch { throw new Error(name + ': expected host:port'); }
    const port = Number(u.port);
    if (!u.hostname || !Number.isInteger(port) || port < 1 || port > 65535 || u.pathname !== '') throw new Error(name + ': invalid endpoint');
    return { host: u.hostname.replace(/^\[|\]$/g, ''), port };
}
// HA form types are checked again here because standalone JSON uses this
// entrypoint too. A bridge id is durable identity (not a display label).
function configuration(raw) {
    const bridge_id = raw.bridge_id ?? 'local';
    const mqtt_discovery_prefix = raw.mqtt_discovery_prefix ?? 'homeassistant';
    if (typeof bridge_id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,30}$/.test(bridge_id))
        throw new Error('bridge_id: lowercase letters, digits, underscore/hyphen, 1–31 characters');
    if (typeof mqtt_discovery_prefix !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(mqtt_discovery_prefix))
        throw new Error('mqtt_discovery_prefix: one valid MQTT topic component');
    // HA status is a birth/will topic, not a heartbeat. Existing clients
    // retain the discovery-prefix default; an explicit topic permits HA
    // installations that configure a different birth/will topic.
    if (raw.ha_status_topic !== undefined && raw.ha_status_topic !== null && typeof raw.ha_status_topic !== 'string')
        throw new Error('ha_status_topic: valid plain MQTT topic required');
    const ha_status_topic = raw.ha_status_topic || mqtt_discovery_prefix + '/status';
    if (typeof ha_status_topic !== 'string' || /[+#\u0000- ]/.test(ha_status_topic) ||
        ha_status_topic.length > 255 || ha_status_topic.startsWith('jkbms_bridge/') || ha_status_topic.startsWith('BMS_')) throw new Error('ha_status_topic: valid plain MQTT topic required');
    const cell_count = raw.cell_count ?? 16;
    if (!Number.isInteger(cell_count) || cell_count < 1 || cell_count > 16) throw new Error('cell_count must be 1–16');
    const offline_seconds = raw.offline_seconds ?? 90;
    if (!Number.isInteger(offline_seconds) || offline_seconds < 10 || offline_seconds > 3600) throw new Error('offline_seconds must be 10–3600');
    if (raw.legacy_ids !== undefined && typeof raw.legacy_ids !== 'boolean') throw new Error('legacy_ids must be boolean');
    if (raw.mqtt_tls !== undefined && typeof raw.mqtt_tls !== 'boolean') throw new Error('mqtt_tls must be boolean');
    // Reject accidentally imported unsupported legacy mode choices instead
    // of implicitly changing the transport or becoming an active master.
    if (raw.use_gateway === false || raw.bms_broadcasting === false || raw.CAN_bus_usage === true)
        throw new Error('This bridge supports passive TCP gateway only; active polling/CAN is not supported');
    return {
        gateway: endpoint(raw.gateway_ip_port, 'gateway_ip_port'),
        mqtt: endpoint(raw.mqttadresse_port, 'mqttadresse_port'),
        bridge_id, mqtt_discovery_prefix, ha_status_topic, cell_count, offline_seconds,
        legacy_ids: raw.legacy_ids === true,
        mqtt_tls: raw.mqtt_tls === true,
        mqttuser: typeof raw.mqttuser === 'string' && raw.mqttuser ? raw.mqttuser : undefined,
        mqttpass: typeof raw.mqttpass === 'string' && raw.mqttpass ? raw.mqttpass : undefined
    };
}
// Supervisor supplies options.json at /data. Standalone can point to a
// separate private file, and parse failures deliberately omit its content.
function readConfig() {
    let raw;
    try { raw = JSON.parse(fs.readFileSync(process.env.JKBMS_CONFIG || '/data/options.json', 'utf8')); }
    catch { throw new Error('Cannot read configuration JSON'); }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Configuration must be a JSON object');
    return configuration(raw);
}
module.exports = { configuration, readConfig };
