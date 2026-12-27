'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
test('HA branding assets and display name preserve installation identity',()=>{
    const root=path.resolve(__dirname,'..');
    const read=(file)=>fs.readFileSync(path.join(root,file),'utf8');
    const name='GASZU – JK-BMS MQTT Bridge';
    assert.ok(read('config.yaml').includes('name: '+name+'\n'));
    assert.ok(read('repository.yaml').includes('name: '+name));
    assert.ok(read('README.md').startsWith('# '+name+'\n'));
    assert.ok(read('config.yaml').includes('slug: jk_bms_passive_mqtt_bridge\n'));
    // PNG signature and IHDR dimensions are enough for a dependency-free check.
    for(const [file,w,h] of [['icon.png',128,128],['logo.png',250,100]]){
        const png=fs.readFileSync(path.join(root,file));
        assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
        assert.equal(png.subarray(12,16).toString(),'IHDR');
        assert.equal(png.readUInt32BE(16),w);
        assert.equal(png.readUInt32BE(20),h);
    }
});
