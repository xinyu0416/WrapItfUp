'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const H=require('../src/hierarchy'),W=require('../src/workbook'),A=require('../src/assembly-actions');
const Demo=require('../src/hierarchy-demo'),History=require('../src/history');
const route=['p2','u_ctrl','u_slot'];
const errors=p=>H.report(p).problems.filter(x=>x.severity==='error');
test('flat files stay v1 until a body is created, and undo can return to v1',()=>{
  const p=Demo.create();delete p.hierarchy;
  const before=JSON.stringify(p);assert.equal(W.envelope(p).schemaVersion,1);
  const next=H.create(p,['p2']);assert.equal(JSON.stringify(p),before);
  assert.equal(W.envelope(next).schemaVersion,2);
  const reread=W.read(W.envelope(next)).project;
  assert.equal(H.view(reread,['p0']).nets.length,5);
  assert.equal(H.uses(next,'d_port_path').length,4);
  const undo=History.apply(next,{patch:History.changes(p,next)},true);assert.deepEqual(undo,p);
});
test('a shared change affects four paths and one generated definition, original stays intact',()=>{
  const p=Demo.create(),s=H.view(p,route);
  assert.deepEqual(H.resolve(p,route).names,['quad_bytes','p2','u_ctrl','u_slot']);
  A.applyConnections(s,[{instance:'u_select',port:'a',expr:'alternate'}]);
  const next=H.put(p,route,s);
  assert.equal(H.view(p,route).connections[0].expr,'normal');
  const saved=W.envelope(next,{scopePath:route});
  const restored=W.read(saved);assert.deepEqual(restored.workspace.scopePath,route);
  for(const r of H.uses(restored.project,'d_command_slot'))assert.equal(H.view(restored.project,r.path).connections[0].expr,'alternate');
  const before=H.files(p),after=H.files(restored.project);
  assert.deepEqual(after.filter((x,i)=>x.text!==before[i].text).map(x=>x.path),['generated/command_slot.v']);
  assert.deepEqual(after.filter(x=>x.path.startsWith('generated/')).map(x=>x.path),
    ['generated/command_slot.v','generated/read_ctrl.v','generated/port_path.v','generated/quad_bytes.v']);
  assert.deepEqual(History.apply(next,{patch:History.changes(p,next)},true),p);
});
test('changing a boundary width checks parent and child on every path without truncation',()=>{
  const p=Demo.create(),v=H.view(p,route);v.nets[0].range='[2:0]';
  const q=H.put(p,route,v);assert.equal(errors(q).length,8);
  assert.equal(errors(q).filter(x=>x.path.length===2).length,4);
  assert.equal(errors(q).filter(x=>x.path.length===3).length,4);
  assert.throws(()=>H.files(q),/p0/);assert.deepEqual(errors(W.read(W.envelope(q)).project),errors(q));
});
test('stable port IDs keep parent endpoints and internal expressions on rename',()=>{
  const p=Demo.create(),v=H.view(p,route);
  A.renameNet(v,'pin_normal','select_a');
  const next=H.put(p,route,v);
  assert.equal(H.view(next,route.slice(0,2)).connections[0].port,'select_a');
  assert.equal(H.view(next,route).connections[0].expr,'select_a');
  assert.deepEqual(errors(next),[]);
  const changed=A.clone(next);
  changed.modules.find(m=>m.name==='command_slot').ports[0].name='renamed_again';
  H.sync(changed,next);
  assert.equal(H.view(changed,route).connections[0].expr,'renamed_again');
  assert.deepEqual(errors(changed),[]);
});
test('cycles and missing nested module definitions fail with the path',()=>{
  const p=Demo.create(),i=H.body(p,'d_command_slot').instances[0];
  i.defId='absent';assert.throws(()=>W.read(W.envelope(p)),/p0.*u_ctrl.*u_slot.*u_select/);
  i.defId='d_port_path';i.module='port_path';assert.throws(()=>H.report(p),/循環引用.*u_slot/);
});
test('parameter overrides are evaluated for each caller, independently of default values',()=>{
  const p=Demo.create(),lane=p.modules.find(m=>m.name==='port_path');
  lane.parameters=[{name:'SIZE',value:'2'}];
  H.body(p,lane.id).nets[0].range='[SIZE-1:0]';
  assert.deepEqual(errors(p),[]);
  p.instances[2].parameters={SIZE:'3'};
  const invalid=errors(p);assert(invalid.length>0);assert(invalid.every(x=>x.path[0]==='p2'));
  assert.throws(()=>H.files(p),/p2/);
});
test('an external implementation stays intact, and a new structural copy starts empty',()=>{
  const p=Demo.create(),route=['p1','u_pick'];
  assert.throws(()=>H.create(p,route),/新/);
  const q=H.create(p,route,'other_pick');
  assert.deepEqual(q.rtlSources,p.rtlSources);assert.deepEqual(q.modules.slice(0,p.modules.length),p.modules);
  assert.equal(H.resolve(q,route).m.name,'other_pick');
  assert.equal(H.view(q,route).instances.length,0);assert.equal(H.view(q,route).nets.length,3);
  assert.throws(()=>H.files(q),/byte_out/);
});
test('an interface-only child is listed explicitly as a black box',()=>{
  const p=Demo.create();p.modules.find(m=>m.name==='byte_pick').interfaceOnly=true;
  const files=H.files(p);assert(files.some(x=>x.path==='stubs/byte_pick.v'));
  assert.match(files.find(x=>x.path==='README.txt').text,/Black boxes: byte_pick/);
});
