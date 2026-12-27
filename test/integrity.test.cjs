'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {spawnSync}=require('node:child_process');
test('manifest rejects altered source and new unmanifested module', async t=>{
    const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bridge-integrity-'));
    t.after(()=>fs.rm(dir,{recursive:true,force:true}));
    const root=path.resolve(__dirname,'..');
    const manifest=require('../community-versions.json');
    for(const file of [...Object.keys(manifest.files),'community-versions.json']){
        const dest=path.join(dir,file);
        await fs.mkdir(path.dirname(dest),{recursive:true});
        await fs.copyFile(path.join(root,file),dest);
    }
    const check=()=>spawnSync(process.execPath,['verify.cjs'],{cwd:dir,encoding:'utf8'});
    assert.equal(check().status,0);
    await fs.appendFile(path.join(dir,'src','protocol.cjs'),'\n// changed\n');
    assert.match(check().stderr,/Integrity mismatch: src\/protocol.cjs/);
    await fs.copyFile(path.join(root,'src','protocol.cjs'),path.join(dir,'src','protocol.cjs'));
    await fs.writeFile(path.join(dir,'src','unexpected.cjs'),'module.exports = {};');
    assert.match(check().stderr,/Untracked or missing manifest file/);
});
