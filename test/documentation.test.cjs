'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {decodeData}=require('../src/protocol.cjs');
const {discovery}=require('../src/discovery.cjs');
const {configuration}=require('../src/config.cjs');
const {frame}=require('./fixtures.cjs');

test('README shared MQTT field table covers every published DATA key and actual identity examples',()=>{
    const docs=fs.readFileSync(path.resolve(__dirname,'../README.md'),'utf8');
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
