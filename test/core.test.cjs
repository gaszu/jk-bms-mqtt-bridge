'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const { frame,poll }=require('./fixtures.cjs');
const { Framer, inspect, decodeData, crc16, sum8 }=require('../src/protocol.cjs');
const { identity,discovery,diagnosticDiscovery }=require('../src/discovery.cjs');
const { configuration }=require('../src/config.cjs');
const cfg=opts=>configuration({gateway_ip_port:'127.0.0.1:502',mqttadresse_port:'127.0.0.1:1883',...opts});

test('standard CRC16 independent check vector', ()=>assert.equal(crc16(Buffer.from('123456789')),0x4b37));
test('DATA gate proves address, body and ACK separately',()=>{
    for(let i=0;i<16;i++) assert.deepEqual(inspect(frame(i)),{type:2,address:i});
    const body=frame(2);body[6]^=1;assert.equal(inspect(body).reason,'checksum');
    const ack=frame(3);ack[306]^=1;assert.equal(inspect(ack).reason,'ack_crc');
    assert.equal(inspect(frame(16)).reason,'ack_shape');
    const other=frame(2);other[303]=0x1e;other.writeUInt16LE(crc16(other,300,306),306);
    assert.equal(inspect(other).reason,'ack_shape');
});
test('SETUP address must agree with ACK',()=>{
    const b=frame(3,0,1);assert.deepEqual(inspect(b),{type:1,address:3});
    b.writeUInt32LE(4,270);b[299]=sum8(b);assert.equal(inspect(b).reason,'setup_address_mismatch');
});
test('unsupported length not attributed to any BMS',()=>{
    assert.equal(inspect(frame(1).subarray(0,300)).reason,'unsupported_300');
    assert.equal(inspect(Buffer.concat([frame(1),Buffer.alloc(2)])).reason,'unsupported_310');
});
test('all TCP split points preserve exact candidate lengths and identities',()=>{
    const data=Buffer.concat([Buffer.from([9,9]),poll(2),frame(2,75),poll(3),frame(3,55),Buffer.concat([frame(4),Buffer.from([0xde,0xad])]),poll(1),frame(1).subarray(0,300),poll(2),frame(2,70),poll(4)]);
    const expected=[{type:2,address:2},{type:2,address:3},{reason:'unsupported_310'},{reason:'unsupported_300'},{type:2,address:2}];
    for(let split=0;split<=data.length;split++){
        const f=new Framer(),got=[];
        f.push(data.subarray(0,split),b=>got.push(inspect(b)),()=>{});
        f.push(data.subarray(split),b=>got.push(inspect(b)),()=>{});
        assert.deepEqual(got,expected,'split '+split);
    }
    const f=new Framer(),got=[];
    for(const byte of data) f.push(Buffer.from([byte]),b=>got.push(inspect(b)),()=>{});
    assert.deepEqual(got,expected);
});
test('partial candidate from one TCP session never moves to the next',()=>{
    let got=[]; const a=new Framer(); a.push(frame(1),b=>got.push(inspect(b)),()=>{});
    const b=new Framer();b.push(Buffer.concat([poll(2),frame(2),poll(3)]),v=>got.push(inspect(v)),()=>{});
    assert.deepEqual(got,[{type:2,address:2}]);
});
test('framer caps noise and resumes',()=>{
    const f=new Framer(),reasons=[],got=[];
    f.push(Buffer.concat([Buffer.from([0x55,0xaa,0xeb,0x90]),Buffer.alloc(18000)]),()=>{},r=>reasons.push(r));
    f.push(Buffer.concat([poll(1),frame(1),poll(2)]),b=>got.push(inspect(b)),r=>reasons.push(r));
    assert.ok(reasons.includes('buffer_limit'));
    assert.deepEqual(got,[{type:2,address:1}]);
});
test('measurement scaling and signed current, real 0, computed cell spread',()=>{
    const b=frame(3,0),d=decodeData(b,16);
    assert.equal(d.Courant_total_A,-12.345);assert.equal(d.Sonde_1_temp_T,-2.1);
    assert.equal(d.Puissance_Totale_W,3.578);assert.equal(d.Tension_Totale_volt_V,51.43);
    assert.equal(d.SOC_pourcentage_P,0);assert.equal(d.Cell_1_ohm_R,0.035);
    assert.equal(d.Cell_16_volt_V,3.215);assert.equal(d.cell_voltage_delta_V,0.015);
    assert.equal(d.cell_voltage_min_number_N,1);assert.equal(d.cell_voltage_max_number_N,16);
    assert.equal(d.Switch_Decharge_B,0);assert.equal(d.Balance_Action_B,1);
});
test('invalid optional telemetry omitted; incomplete group never invents spread',()=>{
    const b=frame(2,255);b.writeUInt16LE(0,6);b[198]=4;b[172]=9;
    const d=decodeData(b,16);
    for(const key of ['SOC_pourcentage_P','Cell_1_volt_V','Cell_1_ohm_R','cell_voltage_delta_V','Switch_Charge_B','Balance_Action_B'])assert.ok(!(key in d));
});
test('isolated discovery; legacy opt-in preserves MQTT topic and unique id',()=>{
    const d=discovery(cfg(),2,'Cell_1_volt_V');
    assert.equal(d.config.state_topic,'jkbms_bridge/local/BMS_2/Cell_1_volt');
    assert.equal(d.config.availability_mode,'all');assert.equal(d.config.expire_after,90);
    assert.notEqual(d.config.unique_id,discovery(cfg({bridge_id:'other'}),2,'Cell_1_volt_V').config.unique_id);
    assert.notEqual(d.config.unique_id,discovery(cfg(),3,'Cell_1_volt_V').config.unique_id);
    const l=discovery(cfg({legacy_ids:true}),2,'Cell_1_volt_V');
    assert.equal(l.config.state_topic,'BMS_2/Cell_1_volt');
    assert.equal(l.config.unique_id,'BMS_2_device_bms_Cell_1_volt_v4');
    assert.equal(l.topic,'homeassistant/sensor/bms_2_bms_Cell_1_volt/config');
    assert.equal(identity(cfg(),0).deviceName,'JK-BMS local master');
    assert.ok(!JSON.stringify(l.config).includes('command_topic'));
});
test('only passive configuration, bounds, and valid endpoints',()=>{
    for(const options of [{gateway_ip_port:'x'},{gateway_ip_port:'x:0'},{mqttadresse_port:'host:65536'},{bridge_id:'a/#'},{cell_count:17},{offline_seconds:2},{use_gateway:false},{bms_broadcasting:false},{CAN_bus_usage:true}])
        assert.throws(()=>cfg(options));
    assert.equal(cfg({gateway_ip_port:'[::1]:502'}).gateway.host,'::1');
    assert.equal(cfg({legacy_ids:true}).legacy_ids,true);
});

test('diagnostic identities are isolated, bridge MQTT LWT remains visible, custom birth topic valid',()=>{
    const normal=cfg(), d=diagnosticDiscovery(normal,null,'mqtt_connected','MQTT','mqtt');
    assert.equal(d.config.state_topic,'jkbms_bridge/local/availability');
    assert.ok(!('availability' in d.config));assert.equal(d.config.payload_off,'offline');
    const b=diagnosticDiscovery(normal,2,'last_data_age','Age','age');
    assert.equal(b.config.state_topic,'jkbms_bridge/local/BMS_2/diagnostics/last_data_age');
    assert.equal(b.config.unit_of_measurement,'s');
    assert.notEqual(b.config.unique_id,diagnosticDiscovery(normal,3,'last_data_age','Age','age').config.unique_id);
    assert.ok(b.config.availability.some(a=>a.topic.endsWith('/diagnostics/seen')));
    assert.equal(cfg({mqtt_discovery_prefix:'test'}).ha_status_topic,'test/status');
    assert.equal(cfg({ha_status_topic:'custom/home/status'}).ha_status_topic,'custom/home/status');
    for(const bad of ['ha/#','ha/+','has space','jkbms_bridge/local/availability','BMS_1/status',true]) assert.throws(()=>cfg({ha_status_topic:bad}));
});
