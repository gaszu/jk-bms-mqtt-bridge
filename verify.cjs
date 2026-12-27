'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const root=__dirname;
const manifest=require('./community-versions.json');
const pkg=require('./package.json');
const { VERSION }=require('./src/discovery.cjs');
if(manifest.version!==pkg.version || VERSION!==pkg.version ||
    !fs.readFileSync(path.join(root,'config.yaml'),'utf8').includes('version: '+pkg.version+'\n'))
    throw new Error('Version mismatch in runtime, add-on or manifest');
const fileNames=dir=>fs.readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(e=>
    e.isDirectory()?fileNames(path.join(dir,e.name)):[path.join(dir,e.name)]);
const expected=[...fileNames('src'),...fileNames('test'),'package.json','package-lock.json','config.yaml','build.yaml','Dockerfile','LICENSE','NOTICE.md','LICENSING.md','PREMIUM_LICENSE.md','COMMERCIAL_LICENSE.md','README.md','CHANGELOG.md','AGENTS.md','example-config.json','verify.cjs','.dockerignore','.gitignore','DOCS.md','repository.yaml','.github/workflows/ci.yml'].sort();
if(JSON.stringify(expected)!==JSON.stringify(Object.keys(manifest.files).sort()))throw new Error('Untracked or missing manifest file');
for(const [file,entry]of Object.entries(manifest.files)){
    if(entry.version!==pkg.version)throw new Error('Version mismatch: '+file);
    const digest=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');
    if(digest!==entry.sha256)throw new Error('Integrity mismatch: '+file);
}
console.log('Verified '+expected.length+' source, package, test and licensing files for '+pkg.version);
