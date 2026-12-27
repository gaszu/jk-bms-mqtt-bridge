'use strict';
// Synthetic byte arrays. No claims of field capture or firmware qualification.
const { crc16, sum8 } = require('../src/protocol.cjs');
function poll(address=1,type=2) {
    const b = Buffer.from([address,0x10,0x16,type===2?0x20:0x1e,0,1,2,0,0,0,0]);
    b.writeUInt16LE(crc16(b,0,9),9);
    return b;
}
function frame(address, soc=75, type=2, cells=16) {
    const b = Buffer.alloc(308);
    b.set([0x55,0xaa,0xeb,0x90,type],0);
    if(type===1) { b.writeInt32LE(cells,114); b.writeUInt32LE(address,270); }
    else {
        for(let i=0;i<16;i++){ b.writeUInt16LE(3200+i,6+i*2); b.writeInt16LE(35+i,80+i*2); }
        b.writeInt16LE(253,144); b.writeUInt32LE(3578,154); b.writeInt32LE(-12345,158);
        b.writeInt16LE(-21,162); b.writeInt16LE(209,164);
        b.writeInt16LE(-200,170); b[172]=100; b[173]=soc;
        b.writeInt32LE(90000,174);b.writeInt32LE(120000,178); b.writeInt32LE(13,182);
        b[190]=99;b[198]=1;b[199]=0;b[200]=1;b.writeUInt16LE(5143,234);
    }
    b[299]=sum8(b);
    b.set([address,0x10,0x16,type===2?0x20:0x1e,0,1],300);
    b.writeUInt16LE(crc16(b,300,306),306);
    return b;
}
module.exports={frame,poll};
