/* SPDX-FileCopyrightText: 2026 Adam Gasz and GASZU contributors
 * SPDX-License-Identifier: MIT */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f));
const text=f=>read(f).toString('utf8');
const sha=f=>crypto.createHash('sha256').update(read(f)).digest('hex');
test('original Community notices remain intact and file-level MIT is narrow',()=>{
    const scope=require('../license-scope.json');
    assert.equal(scope.default_license,'PolyForm-Noncommercial-1.0.0');
    // Known hashes from the published v1.2.1 source tree.
    assert.equal(sha('LICENSE'),'49376385ab3a7fce484a6dabb704e26ae43d32276637d551f603caad92806f01');
    assert.equal(sha('LICENSING.md'),'216a08123d2d85ff4c37bddab71b6a37ec126e59aa9d0dc68b6d24af0005d26e');
    assert.equal(sha('PREMIUM_LICENSE.md'),'a3cb6e2eb964de5daa4ecb25c2bf975faa41f493be79bfe109cf67bedb090d57');
    assert.equal(sha('COMMERCIAL_LICENSE.md'),'da753544b349e4f50a84a2e98673c91deec5cf2aa4f28488738484db86db30e9');
    assert.match(text('NOTICE.md'),/Jean-Luc Martinelli/);
    assert.match(text('NOTICE.md'),/f6214023c96432ecdbb22f24d72671a8aa71d858/);
    const allowed=/^(custom_components\/gaszu_jk_bms_bridge\/|dashboard\/|artwork\/|docs\/brand\/)/;
    const exact=new Set(['icon.png','logo.png','icon.png.license','logo.png.license','test/ha/test_model.py','test/ha/test_ha_api.py','test/dashboard.test.cjs','test/license-scope.test.cjs','docs/LICENSE-SCOPE.md','license-scope.json','experiments/official-modbus/read_exchange.py','experiments/official-modbus/test_read_exchange.py','experiments/official-modbus/README.md','experiments/direct-esp32/components/gaszu_rs485_reader/__init__.py','experiments/direct-esp32/components/gaszu_rs485_reader/freshness.h','experiments/direct-esp32/components/gaszu_rs485_reader/reader.h','experiments/direct-esp32/tests/freshness.cpp','experiments/direct-esp32/tests/test_passive_scope.py']);
    const files=scope.explicit_mit_files;
    assert.equal(new Set(files).size,files.length);
    for(const f of files){
        assert.ok(allowed.test(f)||exact.has(f),'MIT path outside reviewed scope: '+f);
        assert.ok(fs.existsSync(path.join(root,f)));
    }
    for(const d of ['custom_components/gaszu_jk_bms_bridge','dashboard','artwork','docs/brand']){
        assert.deepEqual(read(d+'/LICENSE'),read('LICENSES/MIT.txt'));
        const walk=(dir)=>fs.readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(e=>{
            const f=dir+'/'+e.name;
            return e.isDirectory()?walk(f):e.name==='LICENSE'?[]:[f];
        });
        for(const f of walk(d))assert.ok(files.includes(f),'Undeclared independent file: '+f);
    }
    for(const f of exact)assert.ok(files.includes(f));
    assert.match(text('LICENSES/MIT.txt'),/MIT License/);
    assert.match(text('LICENSES/MIT.txt'),/Adam Gasz and GASZU contributors/);
    for(const f of files.filter(f=>f.endsWith('.py')||f.endsWith('.js')||f.endsWith('.cjs')))
        assert.match(text(f),/SPDX-License-Identifier: MIT/);
    assert.match(text('icon.png.license'),/SPDX-License-Identifier: MIT/);
    assert.match(text('logo.png.license'),/SPDX-License-Identifier: MIT/);
    assert.ok(!files.some(f=>f.startsWith('src/')||f==='config.yaml'||f==='package-lock.json'));
    assert.match(text('README.md'),/MIT \/ PolyForm Noncommercial/);
    assert.match(text('Dockerfile'),/license-scope.json/);
});
