
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Demo=require('../src/system-demo'),H=require('../src/system-hierarchy'),C=require('../src/assembly-core');
const M=require('../src/system-map'),T=require('../src/system-topology');
require('../src/system-links');require('../src/system-workspace');
const ui=globalThis.WIUSystemWorkspace;
test('system grouping preserves all directed paths and keeps internal paths separate',()=>{
 const p=Demo.create(),start=JSON.stringify(p),d=ui.index(p);
 const all=T.summarize(d,['bus','clock','reset','control','irq','data','debug']);
 assert.equal(all.nodes.size,6);
 assert.equal(all.best.id,'gFabric');
 const flow=[...all.pairs.values()].find(e=>e.a==='gCompute'&&e.b==='gFabric');
 assert.deepEqual([flow.forward,flow.reverse,flow.links.length],[448,176,16]);
 const allEdges=[...[...all.pairs.values()].flatMap(e=>e.links),...[...all.nodes.values()].flatMap(n=>n.internal)];
 assert.equal(allEdges.length,new Set(allEdges).size);
 assert.equal(allEdges.length,d.links.links.length);
 assert.equal(T.summarize(d,['bus']).pairs.size,4);
 assert.equal(T.summarize(d,['irq']).pairs.size,1);
 assert.equal(JSON.stringify(p),start);
});
test('nested area regrouping preserves identity and renders escaped, navigable SVGs',()=>{
 const p=Demo.create(),data=ui.index(p);
 const tree=M.group(data.rows,r=>r.paths);
 assert.equal(tree.byPath.get('Compute/Cluster 1/Cores').members.length,4);
 const root=M.map(tree.tree,{width:780,title:'<design & name>',depth:14,folded:new Set(),selected:'core0'});
 assert.match(root,/&lt;design &amp; name&gt;/);
 assert.equal(root.match(/data-sys="pick"/g).length,128);
 const partial=M.map(tree.tree,{width:780,title:'test',depth:14,folded:new Set(['Fabric']),selected:''});
 assert.equal(partial.match(/data-sys="pick"/g).length,112);
 data.rows[0].paths='<svg onload="bad">';data.rows[0].name='</text><script>bad';
 const model=T.summarize(data,['bus']);
 const pic=T.picture({model,center:model.best.id,width:760,selected:'',labels:{}});
 const fan=M.fan({focus:data.rows[0],width:760,links:data.rows[0].edges,byId:data.byId,chosen:'',caption:l=>l.name,role:'cpu',domain:''});
 for(const svg of [pic,fan,root,partial])assert.doesNotMatch(svg,/<script>|<svg onload=|undefined|NaN/);
});
test('four RTL levels use declared instances and survive an exported workbook',()=>{
 const p=Demo.nested(),W=require('../src/workbook'),Q=W.read(W.envelope(p)).project;
 assert.deepEqual(C.validate(Q),[]);
 const scan=H.scan(Q);assert.deepEqual(scan.warnings,[]);
 assert.deepEqual(scan.children.tile.map(k=>[k.name,k.children[0].module]),[['u_low','xor_nibble'],['u_high','xor_nibble']]);
 assert.equal(C.exportVerilog(p),C.exportVerilog(Q));
});
test('system camera restores a single slice and rejects stale project state',()=>{
 const p=Demo.create(),host={get:()=>p},workspace=ui.create(host);
 workspace.restore({dim:'domains',id:'core0',page:'links',link:'distinct',net:'data',sigKey:'bit 1',zoom:2.5,fold:['sub',2]});
 const saved=workspace.snapshot();
 assert.equal(saved.zoom,2);assert.deepEqual(saved.fold,['sub']);assert.equal(saved.sigKey,'bit 1');
 p.workbook.projectId='another';assert.equal(workspace.snapshot(),null);
});
