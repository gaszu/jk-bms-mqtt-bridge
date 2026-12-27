'use strict';
const VERSION = '0.1.4-gaszu.1';
// 'master' is only the legacy MQTT label for explicit address 0. It is
// not evidence of a master JK module in a YamBMS installation.
const bmsString = address => address === 0 ? 'master' : String(address);
// Default identities include the stable bridge id so two buses may share
// BMS address 1 safely. Legacy ids are a deliberate one-publisher migration.
function identity(cfg, address) {
    const id = 'BMS_' + bmsString(address);
    const bridge = 'jkbms_bridge/' + cfg.bridge_id;
    const prefix = 'jkbms_' + cfg.bridge_id + '_' + id.toLowerCase();
    return {
        deviceID: cfg.legacy_ids ? id + '_device' : prefix,
        deviceName: cfg.legacy_ids ? id : 'JK-BMS ' + cfg.bridge_id + ' ' + bmsString(address),
        baseTopic: cfg.legacy_ids ? id : bridge + '/' + id,
        objectPrefix: cfg.legacy_ids ? id.toLowerCase() + '_bms_' : prefix + '_',
        bmsStatus: bridge + '/' + id + '/availability',
        bridgeStatus: bridge + '/availability'
    };
}
function discovery(cfg, address, key) {
    const x = identity(cfg, address);
    // Source keys retain a unit/type suffix for mapping; MQTT state topics use
    // only the stable key itself, and binary states are sensors, not controls.
    const suffix = key.split('_').at(-1);
    const clean = key.slice(0, -(suffix.length + 1));
    const binary = suffix === 'B';
    const domain = binary ? 'binary_sensor' : 'sensor';
    const objectId = x.objectPrefix + (cfg.legacy_ids ? clean : clean.toLowerCase());
    const config = {
        name: clean, unique_id: cfg.legacy_ids ? x.deviceID + '_bms_' + clean + '_v4' : objectId,
        object_id: objectId, default_entity_id: domain + '.' + objectId,
        state_topic: x.baseTopic + '/' + clean,
        availability: [{topic:x.bridgeStatus},{topic:x.bmsStatus}],
        // Both publisher readiness and per-BMS freshness are required.
        availability_mode:'all',
        device:{identifiers:[x.deviceID],name:x.deviceName,manufacturer:'JK-BMS',model:'JK-BMS RS485 (passive)',sw_version:VERSION}
    };
    if (binary) {
        config.payload_on = '1';
        config.payload_off = '0';
    } else {
        const units = {V:['V','voltage'],A:['A','current'],W:['W','power'],T:['°C','temperature'],Ah:['Ah'],R:['Ω'],P:['%']};
        if (suffix === 'S') config.unit_of_measurement = 's';
        if (units[suffix]) {
            config.unit_of_measurement = units[suffix][0];
            config.state_class = 'measurement';
            if (units[suffix][1]) config.device_class = units[suffix][1];
            if (suffix === 'P' && clean.startsWith('SOC')) config.device_class = 'battery';
            if (['V','A','R'].includes(suffix)) config.suggested_display_precision = 3;
        }
    }
    // Individual omitted fields must expire even if other fields from that
    // same addressed BMS continue to arrive.
    config.expire_after = cfg.offline_seconds;
    return { topic: cfg.mqtt_discovery_prefix + '/' + domain + '/' + objectId + '/config', config };
}
// Diagnostics use new isolated identifiers; attaching per-address diagnostics
// to the same BMS device does not change any existing telemetry topic/ID.
// Diagnostics stay visible when BMS telemetry goes offline, but only after
// the BMS was actually identified in this process.
function diagnosticIdentity(cfg, address) {
    const bridge = 'jkbms_bridge/' + cfg.bridge_id;
    if (address === null) return {
        base: bridge + '/diagnostics', prefix: 'jkbms_' + cfg.bridge_id + '_bridge',
        deviceID: 'jkbms_' + cfg.bridge_id + '_bridge',
        deviceName: 'JK-BMS bridge ' + cfg.bridge_id,
        bridgeStatus: bridge + '/availability'
    };
    const x = identity(cfg, address);
    return {
        base: bridge + '/BMS_' + bmsString(address) + '/diagnostics',
        prefix: 'jkbms_' + cfg.bridge_id + '_bms_' + bmsString(address),
        deviceID: x.deviceID, deviceName: x.deviceName, bridgeStatus: x.bridgeStatus
    };
}
function diagnosticDiscovery(cfg, address, key, label, kind = 'text') {
    const x = diagnosticIdentity(cfg, address);
    const binary = kind === 'mqtt';
    const domain = binary ? 'binary_sensor' : 'sensor';
    const objectId = x.prefix + '_diag_' + key;
    const config = {
        name: label, unique_id: objectId, object_id: objectId,
        default_entity_id: domain + '.' + objectId, entity_category:'diagnostic',
        state_topic: binary ? x.bridgeStatus : x.base + '/' + key,
        device:{identifiers:[x.deviceID], name:x.deviceName, manufacturer:'JK-BMS',
            model:'JK-BMS RS485 (passive)', sw_version:VERSION}
    };
    if (binary) {
        // This entity reads LWT directly. Gating it on that same topic would
        // hide the explicit offline state it is meant to communicate.
        config.payload_on = 'online';
        config.payload_off = 'offline';
        config.device_class = 'connectivity';
    } else {
        config.availability = [{topic:x.bridgeStatus}];
        if (address !== null) config.availability.push({topic:x.base + '/seen'});
        if (address === null && ['timestamp','age'].includes(kind))
            config.availability.push({topic:x.base + '/data_seen'});
        config.availability_mode = 'all';
        if (kind === 'timestamp') config.device_class = 'timestamp';
        if (kind === 'age') config.unit_of_measurement = 's';
    }
    return { topic:cfg.mqtt_discovery_prefix + '/' + domain + '/' + objectId + '/config', config };
}
module.exports = { identity, discovery, diagnosticIdentity, diagnosticDiscovery, VERSION };
