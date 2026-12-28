'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const UI=require('../src/workspace-ui'),R=require('../src/routing-quality-r98');
const H=require('../src/hierarchy'),Demo=require('../src/hierarchy-demo'),Scene=require('../src/graph-scene');

test('one multi-instance switch next to the normal sheet, only when eligible',()=>{
 for(const current of ['table','multi','cards','nets']){
  const mode=UI.tabs(current,false,true);
  assert.equal(mode.match(/value="multi"/g).length,1);
  assert.equal(mode.match(/ selected/g).length,1);
  assert.ok(mode.includes('value="'+current+'" selected'));
  assert.doesNotMatch(mode,/value="multi" disabled/);
 }
 assert.match(UI.tabs('table',true,false),/value="multi" disabled/);
 assert.doesNotMatch(UI.tabs('graph'),/value="multi"/);
});
test('reserved vertical tracks allow their assigned pin and exclude neighbours',()=>{
 const src={x:0,y:100,side:'right',trackX:50,key:'a'},dst={x:420,y:300,side:'left',key:'b'};
 const scene={points:{a:src,b:dst},placed:[],topBoundary:{left:0,right:420,headerBottom:0,bottom:420,lanes:{left:2,right:2,pitch:28}}};
 const edge={source:'a',target:'b'},ctx=R.contextFor(scene);
 const allowed=x=>R.valid([src,{x,y:100},{x,y:300},dst],edge,scene,ctx);
 assert.equal(allowed(50),true);
 assert.equal(allowed(78),false);
 assert.equal(allowed(120),true);
 assert.equal(allowed(342),false);
 dst.trackX=342;
 assert.equal(allowed(342),true);
 delete scene.topBoundary.lanes;
 assert.equal(allowed(78),true);
});
test('editor label sizing is opt-in and never persists in the scene or SVG export',()=>{
 const project=H.view(Demo.create(),['p2','u_ctrl','u_slot']);
 const scene=Scene.create(project),svg=Scene.svg(scene);
 const key=scene.items.find(s=>s.role==='port-name').key;
 assert.match(Scene.svg(scene,{pinCaps:new Map([[key,25]])}),/--pin-cap:25px/);
 assert.doesNotMatch(svg,/data-fit-pin|--pin-cap/);
 assert.equal(Scene.svg(scene),svg);
});
