'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {reviewGroups}=require('../src/net-review-r132');
const C=require('../src/assembly-core');
test('gen_top naming warnings stay navigable and never hide true errors or electrical advisories',()=>{
 const warning=code=>({code,severity:'warning'}),error=code=>({code,severity:'error'});
 const a=warning('ORG_CUSTOM_INSTANCE'),b=warning('MODULE_FILENAME_ALIAS'),c=error('ORG_CUSTOM_INSTANCE'),
 d=warning('OPEN_INPUT'),e=error('MULTIPLE_DRIVERS'),f=error('UNCONFIGURED_PIN'),g=warning('ORG_SIGNED');
 const input=Object.freeze([a,b,c,d,e,f,g]);
 const {errors,warnings,wiring,ordered,delivery}=reviewGroups(input);
 assert.deepEqual(errors,[c,e,f]);
 assert.deepEqual(warnings,[d,g]);
 assert.deepEqual(wiring,[c,e,f,d,g]);
 assert.deepEqual(delivery,[a,b]);
 assert.deepEqual(ordered,[c,e,f,d,g,a,b]);
 assert.equal(ordered[0],c);
});
test('validation and delivery retain the full list of custom instance warnings',()=>{
 const p=C.newProject();p.modules.push({id:'element',name:'element',ports:[],parameters:[],filename:'element.v'});
 for(let i=0;i<80;i++)p.instances.push({id:'i'+i,name:'u'+i,module:'element',parameters:{}});
 const warnings=C.validate(p,{target:'org'}),saved=JSON.stringify(warnings);
 const {delivery,wiring}=reviewGroups(warnings);
 assert.equal(delivery.filter(i=>i.code==='ORG_CUSTOM_INSTANCE').length,80);
 assert.equal(wiring.filter(i=>i.code==='ORG_CUSTOM_INSTANCE').length,0);
 assert.equal(JSON.stringify(warnings),saved);
 assert.equal(JSON.stringify(C.validate(p,{target:'org'})),saved);
});
