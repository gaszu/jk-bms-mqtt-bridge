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
