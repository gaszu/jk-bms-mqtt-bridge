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

test('release documentation markers and internal links match the current version',()=>{
    const root=path.resolve(__dirname,'..');
    const read=f=>fs.readFileSync(path.join(root,f),'utf8');
    const version=require('../package.json').version;
    const prefix='https://github.com/gaszu/jk-bms-mqtt-bridge/blob/main/';
    for(const f of ['README.md','NOTICE.md','CHANGELOG.md','docs/TECHNICAL.md','docs/CHANGELOG.md'])
        assert.ok(read(f).includes(version),f+' lacks current version');
    assert.match(read('config.yaml'),new RegExp('^version: '+version.replaceAll('.','\\.')+'$','m'));
    const files=['README.md','DOCS.md','CHANGELOG.md','NOTICE.md','AGENTS.md',
        'docs/TECHNICAL.md','docs/HAOS.md','docs/HARDWARE.md','docs/CHANGELOG.md'];
    const githubHeading=s=>s.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu,'').replaceAll(' ','-');
    for(const f of files){
        const source=read(f);
        for(const m of source.matchAll(/\]\(([^\s)]+)\)/g)){
            let target=m[1],loc=path.dirname(f);
            if(target.startsWith(prefix)){target=target.slice(prefix.length);loc='';}
            else if(/^https?:\/\//.test(target))continue; // external references checked in release review
            const [file,fragment]=target.split('#');
            const local=file ? path.normalize(path.join(loc,file)) : f;
            assert.ok(fs.existsSync(path.join(root,local)),f+' has broken link: '+target);
            if(fragment){
                const headings=[...read(local).matchAll(/^#{1,6}\s+(.+)$/gm)].map(x=>githubHeading(x[1]));
                assert.ok(headings.includes(decodeURIComponent(fragment)),f+' has broken anchor: '+target);
            }
        }
    }
    const crypto=require('node:crypto');
    const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex');
    assert.equal(hash('artwork/icon.svg'),'a7c1d000036cb26e21572c5a7808e05659916b3d6f637021ad19d974a82ff0d5');
    assert.equal(hash('icon.png'),'03c12f18257d61575f66fd20a4ad0c29c22a5f583e1c46bb9f3f19beb2a9a034');
    assert.match(read('LICENSE'),/PolyForm Noncommercial License 1\.0\.0/);
    assert.match(read('NOTICE.md'),/Jean-Luc Martinelli/);
});

test('public landing visibly embeds the approved logo and hardware diagram',()=>{
    const root=path.resolve(__dirname,'..');
    const readme=fs.readFileSync(path.join(root,'README.md'),'utf8');
    // Match Markdown image syntax, not ordinary links. Relative targets are
    // resolved from the README and stored in the repository.
    const images=[...readme.matchAll(/!\[([^\]]+)\]\(([^\s)]+)\)/g)];
    assert.equal(images.length,2);
    assert.deepEqual(images.map(x=>x[2]),['logo.png','docs/hardware-diagram.png']);
    for(const text of ['RX-only','308 B','300/310 B','MQTT Discovery','LWT','świeżość','Cztery BMS'])assert.ok(readme.includes(text));
    for(const [,alt,target] of images){
        assert.ok(alt.length>8);
        assert.ok(fs.existsSync(path.join(root,target)));
    }
    const crypto=require('node:crypto');
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'logo.png'))).digest('hex'),
        'e0c6a047dfef75c56db426066162467f72359bb2a96888084b4c816f6b601488');
    const diagram=fs.readFileSync(path.join(root,'docs/hardware-diagram.png'));
    assert.equal(diagram.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.equal(diagram.readUInt32BE(16),1040);
    assert.equal(diagram.readUInt32BE(20),570);
    assert.equal(crypto.createHash('sha256').update(diagram).digest('hex'),'61414d1a7a5bd411d713627b6f8fa5a26ffcaf6fe2885fdf79ed357c9bfb6c8c');
});

test('native integration name is RS485 while the MQTT publishing app retains identity',()=>{
    const root=path.resolve(__dirname,'..');
    const manifest=require('../custom_components/gaszu_jk_bms_bridge/manifest.json');
    assert.equal(manifest.domain,'gaszu_jk_bms_bridge');
    assert.equal(manifest.name,'GASZU – JK-BMS RS485 Bridge');
    assert.equal(manifest.version,require('../package.json').version);
    const app=fs.readFileSync(path.join(root,'config.yaml'),'utf8');
    assert.ok(app.includes('name: GASZU – JK-BMS MQTT Bridge'));
    assert.ok(app.includes('slug: jk_bms_passive_mqtt_bridge'));
});
