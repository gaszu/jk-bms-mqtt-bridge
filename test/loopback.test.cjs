'use strict';
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const net=require('node:net');
const {spawn}=require('node:child_process');
const test=require('node:test');
const assert=require('node:assert/strict');
const packet=require('mqtt-packet'); // locked MQTT.js transitive dependency
const {frame,poll}=require('./fixtures.cjs');

const wait=async (check,ms=5000)=>{
    const deadline=Date.now()+ms;
    while(Date.now()<deadline) {
        const value=check();
        if(value) return value;
        await new Promise(resolve=>setTimeout(resolve,20));
    }
    throw Error('Timed out waiting for expected loopback state');
};
const serve=server=>new Promise((resolve,reject)=>{
    server.once('error',reject);server.listen(0,'127.0.0.1',()=>resolve(server.address().port));
});
const close=server=>new Promise(resolve=>server.close(resolve));

test('actual CLI receives passive gateway bytes, publishes MQTT discovery/state, resets session', {timeout:20000},async t=>{
    const incoming=[],gatewayClients=[],brokerClients=[],published=[];
    const gateway=net.createServer(socket=>{
        gatewayClients.push(socket);
        socket.on('data',data=>incoming.push(Buffer.from(data)));
        socket.on('error',()=>{});
    });
    const broker=net.createServer(socket=>{
        brokerClients.push(socket);
        socket.on('error',()=>{});
        const parser=packet.parser({protocolVersion:4});
        socket.on('data',buf=>parser.parse(buf));
        parser.on('error',()=>socket.destroy());
        parser.on('packet',p=>{
            if(p.cmd==='connect') {
                assert.equal(p.will.topic,'jkbms_bridge/test/availability');
                assert.equal(p.will.payload.toString(),'offline');
                assert.equal(p.will.retain,true);
                socket.write(packet.generate({cmd:'connack',returnCode:0,sessionPresent:false}));
            }
            if(p.cmd==='subscribe') {
                assert.deepEqual(p.subscriptions.map(s=>s.topic),['homeassistant/status']);
                socket.write(packet.generate({cmd:'suback',messageId:p.messageId,granted:[0]}));
            }
            if(p.cmd==='publish') {
                published.push({topic:p.topic,payload:p.payload.toString(),retain:p.retain,qos:p.qos});
                if(p.qos===1)socket.write(packet.generate({cmd:'puback',messageId:p.messageId}));
            }
            if(p.cmd==='pingreq')socket.write(packet.generate({cmd:'pingresp'}));
            if(p.cmd==='disconnect')socket.end();
        });
    });
    const gatewayPort=await serve(gateway),mqttPort=await serve(broker);
    const dir=await fs.mkdtemp(path.join(os.tmpdir(),'jkbms-loopback-'));
    const config=path.join(dir,'options.json');
    await fs.writeFile(config,JSON.stringify({
        gateway_ip_port:'127.0.0.1:'+gatewayPort,mqttadresse_port:'127.0.0.1:'+mqttPort,
        bridge_id:'test',offline_seconds:10,cell_count:16
    }));
    const child=spawn(process.execPath,['src/main.cjs'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,JKBMS_CONFIG:config},stdio:['ignore','pipe','pipe']});
    const exited=new Promise(resolve=>child.once('exit',resolve));
    let out='';
    child.stdout.on('data',b=>out+=b);child.stderr.on('data',b=>out+=b);
    t.after(async()=>{
        if(child.exitCode===null){child.kill('SIGTERM');await Promise.race([exited,new Promise(r=>setTimeout(r,2500))]);}
        if(child.exitCode===null)child.kill('SIGKILL');
        for(const s of [...gatewayClients,...brokerClients])s.destroy();
        await Promise.all([close(gateway),close(broker)]);
        await fs.rm(dir,{recursive:true,force:true});
    });
    const states=(address,field)=>published.filter(p=>p.topic==='jkbms_bridge/test/BMS_'+address+'/'+field);
    const status=(address,state)=>published.some(p=>p.topic==='jkbms_bridge/test/BMS_'+address+'/availability'&&p.payload===state);
    await wait(()=>published.some(p=>p.topic==='jkbms_bridge/test/availability'&&p.payload==='online')&&gatewayClients.length===1);
    // Initial status reset must precede online. No ghost discovery.
    assert.equal(published.filter(p=>p.topic.endsWith('/availability')&&p.payload==='offline').length,17);
    assert.ok(!published.some(p=>p.topic.endsWith('/config')));
    // Give broker PUBACK the opportunity to reach the client before traffic.
    await new Promise(resolve=>setTimeout(resolve,80));
    const a=gatewayClients[0];
    const bytes=Buffer.concat([poll(1),frame(1,63),poll(2),frame(2,82),poll(3),frame(3,77,1,18),poll(3),frame(3,77),poll(4),frame(4,70).subarray(0,300),poll(1)]);
    for(let i=0;i<bytes.length;i+=13)a.write(bytes.subarray(i,i+13));
    await wait(()=>states(1,'SOC_pourcentage').length&&states(2,'SOC_pourcentage').length&&status(1,'online')&&status(2,'online'));
    assert.equal(states(1,'SOC_pourcentage').at(-1).payload,'63');
    assert.equal(states(2,'SOC_pourcentage').at(-1).payload,'82');
    assert.equal(states(3,'SOC_pourcentage').length,0);
    assert.equal(states(4,'SOC_pourcentage').length,0);
    assert.equal(states(2,'Courant_total').at(-1).payload,'-12.345');
    assert.equal(states(2,'SOC_pourcentage').at(-1).retain,false);
    const configPacket=published.find(p=>p.topic==='homeassistant/sensor/jkbms_test_bms_2_soc_pourcentage/config');
    assert.ok(configPacket);assert.equal(configPacket.retain,true);
    assert.equal(JSON.parse(configPacket.payload).availability_mode,'all');
    assert.equal(JSON.parse(configPacket.payload).device_class,'battery');
    assert.ok(!published.some(p=>p.topic.endsWith('/command')));
    assert.equal(incoming.length,0);

    // One old reply buffered on session A must never be published after B.
    const before=published.length;
    a.write(frame(1,11));
    await new Promise(resolve=>setTimeout(resolve,100));
    assert.equal(states(1,'SOC_pourcentage').length,1);
    a.destroy();
    await wait(()=>published.slice(before).some(p=>p.topic==='jkbms_bridge/test/BMS_1/availability'&&p.payload==='offline'));
    await wait(()=>gatewayClients.length===2,5000);
    const b=gatewayClients[1];b.write(Buffer.concat([poll(2),frame(2,88),poll(1)]));
    await wait(()=>states(2,'SOC_pourcentage').at(-1)?.payload==='88');
    assert.equal(states(1,'SOC_pourcentage').length,1);
    assert.equal(incoming.length,0);

    // HA discovery status "online" requests fresh config, not commands.
    const configCount=published.filter(p=>p.topic===configPacket.topic).length;
    brokerClients.at(-1).write(packet.generate({cmd:'publish',topic:'homeassistant/status',payload:'online',qos:0,retain:false}));
    await new Promise(resolve=>setTimeout(resolve,70));
    b.write(Buffer.concat([frame(2,89),poll(1)]));
    await wait(()=>states(2,'SOC_pourcentage').at(-1)?.payload==='89'&&published.filter(p=>p.topic===configPacket.topic).length>configCount);

    // Simulated broker disconnect clears all retained status before recovery.
    const beforeMQTT=published.length;
    brokerClients.at(-1).destroy();
    await wait(()=>brokerClients.length===2,5000);
    await wait(()=>published.slice(beforeMQTT).some(p=>p.topic==='jkbms_bridge/test/availability'&&p.payload==='online'));
    await new Promise(resolve=>setTimeout(resolve,80));
    assert.equal(published.slice(beforeMQTT).filter(p=>p.topic.endsWith('/availability')&&p.payload==='offline').length,17);
    assert.equal(states(2,'SOC_pourcentage').at(-1).payload,'89');
    b.write(Buffer.concat([frame(2,90),poll(1)]));
    await wait(()=>states(2,'SOC_pourcentage').at(-1)?.payload==='90');
    assert.equal(incoming.length,0);
    const beforeStop=published.length;
    child.kill('SIGTERM');
    const code=await Promise.race([exited,new Promise(resolve=>setTimeout(()=>resolve('timeout'),3000))]);
    assert.equal(code,0,out);
    assert.ok(published.slice(beforeStop).some(p=>p.topic==='jkbms_bridge/test/availability'&&p.payload==='offline'));
});
