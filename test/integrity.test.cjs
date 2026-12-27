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

test('manifest detects new root file, ignores only local untracked artifacts, rejects forced tracked secrets',async t=>{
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
    await fs.writeFile(path.join(dir,'extra.md'),'unlisted');
    assert.match(check().stderr,/Untracked or missing manifest file/);
    await fs.rm(path.join(dir,'extra.md'));
    for(const name of ['options.json','settings.local.json','debug.log','.env','.env.dev','cert.key','key.pem','test.pfx','test.p12']){
        await fs.writeFile(path.join(dir,name),'placeholder only');
    }
    await fs.mkdir(path.join(dir,'secrets'));
    await fs.writeFile(path.join(dir,'secrets','local.txt'),'placeholder only');
    assert.equal(check().status,0);
    const dockerignore=await fs.readFile(path.join(dir,'.dockerignore'),'utf8');
    for(const line of ['**/options.json','**/*.local.json','**/*.log','**/.env','**/.env.*','**/secrets','**/*.pem','**/*.key','**/*.pfx','**/*.p12'])
        assert.ok(dockerignore.split('\n').includes(line));
    const init=spawnSync('git',['init','-q'],{cwd:dir,encoding:'utf8'});
    assert.equal(init.status,0,init.stderr);
    const tracked=spawnSync('git',['add','-f','options.json'],{cwd:dir,encoding:'utf8'});
    assert.equal(tracked.status,0,tracked.stderr);
    assert.match(check().stderr,/Forbidden tracked local\/private file: options.json/);
});

test('plain release preserves historical per-file versions and rejects future versions',async t=>{
    const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bridge-versions-'));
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
    const m=JSON.parse(await fs.readFile(path.join(dir,'community-versions.json'),'utf8'));
    const pkg=require('../package.json');
    assert.match(pkg.version,/^\d+\.\d+\.\d+$/);
    const historical=Object.values(m.files).find(x=>x.version.endsWith('-gaszu.1'));
    assert.ok(historical,'Original development provenance should be retained');
    m.files['src/protocol.cjs'].version=pkg.version+'-gaszu.1';
    await fs.writeFile(path.join(dir,'community-versions.json'),JSON.stringify(m));
    assert.equal(check().status,0);
    m.files['src/protocol.cjs'].version=(Number(pkg.version.split('.')[0])+1)+'.0.0';
    await fs.writeFile(path.join(dir,'community-versions.json'),JSON.stringify(m));
    assert.match(check().stderr,/Future file version: src\/protocol.cjs/);
});
