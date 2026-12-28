'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
const root=__dirname;
const manifest=require('./community-versions.json');
const pkg=require('./package.json');
const { VERSION }=require('./src/discovery.cjs');

const versionTuple=s=>{
    // Accept historical development labels without renumbering unchanged files.
    // A plain release follows its same-core development version in SemVer order.
    const m=/^(\d+)\.(\d+)\.(\d+)(?:-gaszu\.(\d+))?$/.exec(s);
    if(!m)throw new Error('Unsupported file version: '+s);
    return [...m.slice(1,4).map(Number),m[4]===undefined?1:0,Number(m[4]||0)];
};
const laterThan=(a,b)=>{
    const x=versionTuple(a),y=versionTuple(b);
    const i=x.findIndex((v,j)=>v!==y[j]);
    return i!==-1 && x[i]>y[i];
};
if(!/^\d+\.\d+\.\d+$/.test(pkg.version) || manifest.version!==pkg.version || VERSION!==pkg.version ||
    require("./package-lock.json").version!==pkg.version || require("./package-lock.json").packages[""].version!==pkg.version ||
    !fs.readFileSync(path.join(root,'config.yaml'),'utf8').includes('version: '+pkg.version+'\n'))
    throw new Error('Version mismatch in runtime, add-on or manifest');

// Enumerate all package files, not a hardcoded list of existing modules.
// Private files ignored by Git and Docker are exempt only when untracked.
// Git checkout verification additionally includes the index to catch a
// mistakenly force-added ignored file. Container builds have no .git.
const ignoredPart=name=>['.git','node_modules','__pycache__','secrets','options.json','.env','secrets.yaml','.esphome','build-only.yaml'].includes(name)||
    /(?:\.local\.json|\.log|\.pem|\.key|\.pfx|\.p12|\.pyc)$/.test(name)||name.startsWith('.env.')||/\.(?:pcap|bin)$/.test(name)||/capture.*\.json$/.test(name);
const ignoredFile=file=>file.split('/').some(ignoredPart);
function allFiles(dir=''){
    const entries=fs.readdirSync(path.join(root,dir),{withFileTypes:true});
    return entries.flatMap(e=>{
        const file=dir ? dir+'/'+e.name : e.name;
        if(ignoredFile(file)||file==='community-versions.json')return [];
        if(e.isDirectory())return allFiles(file);
        if(!e.isFile())throw new Error('Unsupported source file type: '+file);
        return [file];
    });
}
const expected=new Set(allFiles());
if(fs.existsSync(path.join(root,'.git'))){
    const tracked=spawnSync('git',['ls-files','-z','--cached'],{cwd:root,encoding:'utf8'});
    if(tracked.error||tracked.status!==0)throw new Error('Cannot verify Git tracked files');
    for(const file of tracked.stdout.split('\0').filter(Boolean)){
        if(file==='community-versions.json')continue;
        if(ignoredFile(file))throw new Error('Forbidden tracked local/private file: '+file);
        expected.add(file);
    }
}
const actual=Object.keys(manifest.files).sort();
if(JSON.stringify([...expected].sort())!==JSON.stringify(actual))throw new Error('Untracked or missing manifest file');
for(const [file,entry]of Object.entries(manifest.files)){
    if(laterThan(entry.version,pkg.version))throw new Error('Future file version: '+file);
    if(!/^[a-f0-9]{64}$/.test(entry.sha256))throw new Error('Invalid manifest digest: '+file);
    const digest=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');
    if(digest!==entry.sha256)throw new Error('Integrity mismatch: '+file);
}
console.log('Verified '+expected.size+' source, package, test and licensing files for '+pkg.version);
