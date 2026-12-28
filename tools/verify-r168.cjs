'use strict';
// Usage: node tools/verify-r168.cjs <directory-containing-the-six-unpacked-inputs>
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const C=require('../src/assembly-core'),W=require('../src/workbook'),T=require('../src/rtl-top-import');
const R=require('../src/partial-drawing'),F=require('../src/architecture-flow'),D=require('../src/group-diagram');
const N=require('../src/net-review-r132'),G=require('../src/graph-wiring'),architecture=require('../mcp/architecture');
if(!process.argv[2])throw Error('Provide the unpacked test directory.');
const read=f=>fs.readFileSync(path.join(process.argv[2],f),'utf8');
function source(name,top='npu_soc_top'){
  const file=name+'.v',plan=T.previewIntake(W.normalize(C.newProject()),[{name:file,role:'rtl',text:read(file)}]);
  if(name==='soc_full')return W.normalize(T.restore(plan,top));
  const p=W.normalize(T.diagram(plan,top));
  assert.throws(()=>C.exportVerilog(p,{allowErrors:true}),/部分還原/);
  return p;
}
const full=source('soc_full'),grouped=W.read(JSON.parse(read('soc_with_groups.wiu.json'))).project;
const top=source('soc_top_only'),always=source('soc_always');
function pins(p){
  const view=p.readOnlyDiagram?T.projectDiagram(p):p;
  return Object.fromEntries(G.endpoints(view).filter(e=>!e.top).map(e=>[e.instanceName+'.'+e.port.name,[e.connection?.viewPort?.direction||e.port.direction,e.connection?.viewPort?.width||e.width]]));
}
const reference=pins(full);
assert.equal(Object.keys(reference).length,480);
assert.deepEqual(pins(top),reference);
assert.deepEqual(pins(always),reference);
let expected;
for(const p of [full,grouped,top,always]){
  const m=p.readOnlyDiagram?R.model(p):D.model(p,N.index(p));
  const path=F.draw(m,p,{layer:'path'}),all=F.draw(m,p,{layer:'all'});
  const pos=path.scene.nodes.map(n=>[n.name,n.x,n.y,n.width,n.height]);
  if(p===full)expected=pos;
  if(p===always)assert.deepEqual(pos,expected);
  assert.equal(pos.length,9);
  assert.equal(path.scene.references.length,0);
  assert.equal(path.scene.edges.filter(e=>/AXI|APB/.test(e.label)&&e.a.owner!=='["top"]'&&e.b.owner!=='["top"]').length,13);
  assert.ok(all.scene.references.length<=5);
  for(const item of all.scene.references)assert.doesNotMatch(item.edge.label,/AXI|APB/);
  const coverage=D.coverage(m,all.scene);
  assert.equal(coverage.total,480);
  assert.equal(coverage.shown,480);
  assert.doesNotMatch(all.svg,/Pins 480\/480/);
  const out=architecture(p);
  if(p.readOnlyDiagram)assert.match(out.svg,/部分還原/);
}
const a=architecture(source('real_top','real_top')).svg;
for(const k of ['always','cpu_req','cpu_gnt','en_q','addr_q','u_lane','×4'])assert.ok(a.includes(k),k);
const e=architecture(source('top_only_expr','sys_top')).svg;
for(const k of ['u_sync','u_mid1','邏輯','en_b','rst_n'])assert.ok(e.includes(k),k);
console.log('PASS: six r168 files, 480 pins, main/all routes, partial RTL guard and SVG labels.');

