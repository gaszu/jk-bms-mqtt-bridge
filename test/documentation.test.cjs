'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {decodeData}=require('../src/protocol.cjs');
const {discovery}=require('../src/discovery.cjs');
const {configuration}=require('../src/config.cjs');
const {frame}=require('./fixtures.cjs');

test('Technical reference shared MQTT field table covers every published DATA key and actual identity examples',()=>{
    const docs=fs.readFileSync(path.resolve(__dirname,'../docs/TECHNICAL.md'),'utf8');
    const config=configuration({gateway_ip_port:'127.0.0.1:502',mqttadresse_port:'127.0.0.1:1883'});
    const values=decodeData(frame(1,63),16);
    const keys=Object.keys(values).map(k=>{
        const field=discovery(config,1,k).config.state_topic.split('/').at(-1);
        return field.replace(/^Cell_(\d+)_/,'Cell_{i}_');
    });
    const fieldRows=docs.slice(docs.indexOf('**Mapa aktualnie dekodowanych danych'),docs.indexOf('Wartości liczbowe są sensorami'));
    for(const field of new Set(keys))assert.ok(fieldRows.includes('`'+field+'`'),'Missing documented MQTT field '+field);
    const cfg=discovery(config,1,'Cell_1_volt_V');
    assert.ok(docs.includes(cfg.config.state_topic));
    assert.ok(docs.includes(cfg.config.default_entity_id));
    assert.ok(docs.includes(cfg.config.unique_id));
});

test('HA descriptions are short and full documentation is maintained on GitHub',()=>{
    const root=path.resolve(__dirname,'..');
    const read=(f)=>fs.readFileSync(path.join(root,f),'utf8');
    for(const f of ['README.md','DOCS.md','CHANGELOG.md']){
        const text=read(f);
        assert.ok(text.length<1600,f+' is not a short UI description');
        assert.match(text,/https:\/\/github\.com\/gaszu\/jk-bms-mqtt-bridge\/blob\/main\/docs\//);
    }
    const history=read('docs/CHANGELOG.md');
    for(const patch of [0,1,2,3,4,5,6])assert.ok(history.includes('0.1.'+patch+'-gaszu.1'));
    assert.ok(history.includes('## 1.0.0'));
    assert.ok(read('docs/HAOS.md').includes('ha_status_topic'));
    assert.ok(read('docs/TECHNICAL.md').includes('## Architektura'));
});

test('hardware guide is linked and documents receive-only configuration',()=>{
    const root=path.resolve(__dirname,'..');
    const read=f=>fs.readFileSync(path.join(root,f),'utf8');
    assert.match(read('README.md'),/docs\/HARDWARE\.md/);
    const guide=read('docs/HARDWARE.md');
    for(const text of ['GPIO18','GPIO21','115200','uart_tcp:','port: 502','RS485-2','JK-PB2A16S20P','RX','hardware-diagram.svg'])assert.ok(guide.includes(text));
    const yaml=guide.split('```yaml')[1].split('```')[0];
    assert.doesNotMatch(yaml,/tx_pin|flow_control_pin/);
    const svg=read('docs/hardware-diagram.svg');
    assert.match(svg,/Waveshare ESP32-S3-RS485-CAN/);
    assert.match(svg,/A2 → A\+ \(RJ45 pin 2\)/);
    assert.match(svg,/B2 → B− \(RJ45 pin 1\)/);
});
