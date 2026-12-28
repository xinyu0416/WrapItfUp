'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fixture=require('./fixtures/dense-top.cjs'),review=require('../src/net-review-r132');
const D=require('../src/group-diagram'),panel=require('../src/group-diagram-ui');
function setup(){
  const p=fixture(3,4);
  for(const pin of p.modules[0].ports)pin.group=pin.name.endsWith('3')?'Clock':'Stream';
  for(const n of p.nets)if(n.direction!=='wire')n.group='Pins';
  const listeners={},host={querySelector:()=>null,addEventListener:(k,f)=>{listeners[k]=f;}};
  let scope='u0';
  const ui=panel.create(host,{getProject:()=>p,getIndex:()=>review.index(p),scope:()=>scope});
  const action=(archAction,layer)=>listeners.click({preventDefault(){},target:{closest:()=>({dataset:{archAction,layer}})}});
  return {ui,p,action,scope:s=>{scope=s;}};
}
test('views remember filters per instance path and reset on workbook restore',()=>{
  const {ui,p,scope,action}=setup(),before=JSON.stringify(p);
  const clock=/data-layer="clock" aria-pressed="true"/;
  ui.render(false);action('layer','clock');assert.match(ui.render(false),clock);
  assert.doesNotMatch(ui.render(true),clock);
  assert.match(ui.render(false),clock);
  scope('u1');assert.doesNotMatch(ui.render(false),clock);
  scope('u0');assert.match(ui.render(false),clock);
  ui.restore([],null);assert.doesNotMatch(ui.render(false),clock);
  assert.equal(JSON.stringify(p),before);
});
test('toolbar and SVG agree about skipped routes, without deleting edges',()=>{
  const {ui,p,action}=setup(),m=D.model(p,review.index(p));
  const architecture=Object.fromEntries(m.nodes.map(n=>[n.key,{x:150,y:140}]));
  p.workbook.groupDiagram={bundleLayouts:{[JSON.stringify(['flow','','all',false,false])]:{architecture}}};
  ui.render();action('layer','all');const html=ui.render();
  const counts=html.match(/Interfaces (\d+)\/(\d+).*?(\d+) unrouted/);
  assert.ok(counts);assert.equal(+counts[2],m.edges.length);
  assert.ok(html.includes(counts[1]+'/'+counts[2]+' 組介面 · '+counts[3]+' 組未繪製'));
});
