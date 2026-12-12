'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const S=require('../src/system-placement');
const W=require('../src/workbook');
const G=require('../src/graph-scene');
const C=require('../src/assembly-core');
const H=require('../src/history');
const P=require('../src/pair-wiring');
const Links=require('../src/system-links');
const Atlas=require('../src/system-demo');

function fixture(){
 const p=require('../src/practice-project').project();
 p.connections.push({id:'rx_d',instance:'rx',port:'data',expr:'stream_data'});
 // Start with default input/output placement so READY is on the opposite edge.
 p.workbook.diagrams={};
 delete p.workbook.graphPositions;
 return p;
}
function pairSides(project){
 const between=P.create(project).between('tx','rx');
 const local=P.diagram(project,between,{left:'tx',right:'rx'});
 return Object.fromEntries(local.nodes.flatMap(n=>n.pins.map(t=>[t.e.key,t.side])));
}

test('vertical layout keeps reverse ready with its stream in Top and pair without rewriting RTL, module drawings or saved definitions',()=>{
 const p=fixture(),before=structuredClone(p);
 const links=Links.build(p).links,rtl=C.exportVerilog(p),a=S.plan(p,'tx',links,'vertical');
 assert.equal(a.blocked,'');
 assert.deepEqual(a.counts,{left:2,right:3,top:0,bottom:0});
 assert.deepEqual(p,before);
 assert.equal(pairSides(p)['tx::ready'],'left');
 S.apply(p,'tx',a);
 const b=S.plan(p,'rx',links,'vertical');
 S.apply(p,'rx',b);
 assert.equal(S.plan(p,'tx',links,'vertical').changed,false);
 const scene=G.create(p,{layoutOnly:true}),pair=pairSides(p);
 for(const name of ['ready','data','valid']){
  assert.equal(scene.points['tx::'+name].side,'right');
  assert.equal(pair['tx::'+name],'right');
  assert.equal(scene.points['rx::'+name].side,'left');
  assert.equal(pair['rx::'+name],'left');
 }
 assert.deepEqual(p.workbook.diagrams,before.workbook.diagrams);
 assert.deepEqual(p.modules,before.modules);
 assert.equal(C.exportVerilog(p),rtl);
 const drawing=G.create(p);
 assert.equal(drawing.edges.length,7);
 assert.doesNotMatch(G.svg(drawing),/NaN/);
 assert.match(G.vbs(p),/tx_inst/);
 const saved=W.read(W.envelope(p)).project;
 assert.deepEqual(saved,p);
 const patch=H.changes(before,p);
 assert.deepEqual(H.apply(p,{patch},true),before);
 assert.deepEqual(H.apply(before,{patch},false),p);
});

test('horizontal placement matches actual bar geometry and keeps distinct aliases of shared definitions untouched',()=>{
 const p=Atlas.create(),links=Links.build(p).links;
 const siblings=p.instances.filter(i=>i.module==='hub');
 assert.ok(siblings.length>1);
 const target=siblings[0].id,sibling=siblings[1].id;
 const before=structuredClone(p),a=S.plan(p,target,links,'horizontal');
 assert.equal(a.blocked,'');
 assert.ok(a.counts.top>0&&a.counts.bottom>0);
 S.apply(p,target,a);
 assert.deepEqual(p.modules,before.modules);
 assert.deepEqual(p.connections,before.connections);
 assert.deepEqual(p.instances,before.instances);
 const scene=G.create(p,{layoutOnly:true});
 for(const pin of ['s_core_awready','s_core_awvalid','s_core_rdata'])assert.equal(scene.points[target+'::'+pin].side,'top');
 for(const pin of ['m_memory_awready','m_memory_awvalid','m_memory_rdata'])assert.equal(scene.points[target+'::'+pin].side,'bottom');
 assert.equal(scene.points[sibling+'::s_core_awready'].side,'right');
 const b=S.plan(p,target,links,'vertical');
 S.apply(p,target,b);
 const next=G.create(p,{layoutOnly:true}),hub=next.placed.find(e=>e.instance.id===target);
 assert.equal(next.points[target+'::s_core_awready'].side,'left');
 assert.equal(next.points[sibling+'::s_core_awready'].side,'right');
 assert.equal(hub.groups.filter(g=>g.name==='s_core').length,1);
 assert.equal(hub.groups.find(g=>g.name==='s_core').members.length,39);
});

test('locked placements, manual routes and stale previews fail without mutation',()=>{
 const p=fixture(),links=Links.build(p).links;
 const old=S.plan(p,'tx',links,'horizontal');
 p.workbook.layoutLocks=['tx'];
 assert.match(S.plan(p,'tx',links,'vertical').blocked,/鎖定/);
 assert.throws(()=>S.apply(p,'tx',old),/重新預覽/);
 delete p.workbook.layoutLocks;
 p.workbook.wireRoutes={'tx::tx_valid|rx::rx_valid|net_valid':{x:1111,y:222}};
 const before=structuredClone(p),protectedPlan=S.plan(p,'rx',links,'horizontal');
 assert.match(protectedPlan.blocked,/手動/);
 assert.throws(()=>S.apply(p,'rx',protectedPlan),/手動/);
 assert.deepEqual(p,before);
 delete p.workbook.wireRoutes;
 p.workbook.graphPositions={tx:{x:1300,y:180},rx:{x:650,y:180}};
 const reversed=S.plan(p,'tx',links,'vertical');
 assert.equal(reversed.blocked,'');
 assert.equal(reversed.sides.tx_ready,'left');
 assert.equal(reversed.sides.tx_valid,'left');
 const saved=structuredClone(p.workbook.graphPositions);
 S.apply(p,'tx',reversed);
 assert.deepEqual(p.workbook.graphPositions,saved);
});
