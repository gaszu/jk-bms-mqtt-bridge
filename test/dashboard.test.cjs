/* SPDX-FileCopyrightText: 2026 Adam Gasz and GASZU contributors
 * SPDX-License-Identifier: MIT */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

// No network, HA installation or third-party dependency. Execute actual card
// logic against synthetic HA states; this is a DOM shim, not a visual test.
function card(){
    const registered=new Map();
    const context={
        HTMLElement: class { attachShadow(){
            this.shadowRoot={innerHTML:'',querySelector:()=>this.rootMock={innerHTML:''}};
        }},
        customElements:{get:name=>registered.get(name),define:(name,type)=>registered.set(name,type)},
        setInterval:()=>1,clearInterval:()=>{},Date,Number,String
    };
    const source=fs.readFileSync(path.resolve(__dirname,'../dashboard/gaszu-process-card-v2.js'),'utf8');
    vm.runInNewContext(source,context);
    return new (registered.get('gaszu-process-card'))();
}
test('Royal card renders existing MQTT states without control calls or fake zero',()=>{
    const el=card();
    const states={};
    const set=(suffix,state)=>states['sensor.jkbms_local_'+suffix]={state:String(state)};
    states['binary_sensor.jkbms_local_bridge_diag_mqtt_connected']={state:'on'};
    set('bridge_diag_gateway_status','connected');
    set('bridge_diag_ha_status','online');
    set('bridge_diag_reason','Prawidłowa komunikacja');
    const fresh=new Date(Date.now()-1000).toISOString();
    set('bridge_diag_last_data_at',fresh);
    for(const i of [1,2,3,4]){
        const b='bms_'+i+'_';
        set(b+'diag_last_data_at',fresh);
        set(b+'soc_pourcentage',70+i);
        set(b+'tension_totale_volt',53.2);
        set(b+'courant_total',-12.345);
    }
    el.setConfig({prefix:'jkbms_local',addresses:[1,2,3,4],version:'1.1.0'});
    el.hass={states,callService:()=>{throw new Error('card must not call a service')}};
    assert.match(el.rootMock.innerHTML,/4\/4 BMS/);
    assert.match(el.rootMock.innerHTML,/Komunikacja prawidłowa/);
    delete states['sensor.jkbms_local_bms_2_diag_last_data_at'];
    states['sensor.jkbms_local_bms_2_diag_reason']={state:'No DATA <script>'};
    el.hass={states};
    assert.match(el.rootMock.innerHTML,/Problem z komunikacją/);
    assert.match(el.rootMock.innerHTML,/No DATA &lt;script&gt;/);
    assert.doesNotMatch(el.rootMock.innerHTML,/No DATA <script>/);
    assert.match(el.rootMock.innerHTML,/Brak poleceń wysyłanych do BMS/);
});
