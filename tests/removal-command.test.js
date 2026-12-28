'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/assembly-core'),W=require('../src/workbook');
const X=require('../src/architecture-actions'),H=require('../src/history');
const {batch}=require('../mcp/drawing170');
const F=require('../src/architecture-flow'),D=require('../src/group-diagram'),N=require('../src/net-review-r132');
const blank=()=>W.normalize(C.newProject());
function restore(p,next){
 const entry={patch:H.changes(p,next)};
 const back=H.apply(next,entry,true);
 assert.deepEqual(back,p);assert.deepEqual(H.apply(back,entry,false),next);
}
function sample(){
 const a=X.add(blank(),'CPU'),b=X.copy(a.project,a.id),c=X.add(b.project,'SRAM');
 const e=X.sketch(c.project,a.id,c.id,'req'),f=X.sketch(e.project,b.id,c.id,'ack');
 return {a:a.id,b:b.id,c:c.id,e:e.id,f:f.id,p:f.project};
}
test('first deletion after RTL import keeps every surviving origin, including the same module',()=>{
 const T=require('../src/rtl-top-import');
 const text=[
   'module src(output wire [7:0] q);endmodule',
   'module dst(input wire [7:0] a,input wire [7:0] b);endmodule',
   'module soc();wire [7:0] x,y;src u0(.q(x));src u1(.q(y));dst u2(.a(x),.b(y));endmodule'
 ].join('\n');
 const p=T.restore(T.previewIntake(blank(),[{name:'soc.v',text,role:'rtl'}]),'soc');
 const layer='all',key=JSON.stringify(['flow','',layer,false,false]);
 const boxes=q=>new Map(F.draw(D.model(q,N.index(q)),q,{layer,layout:q.workbook.groupDiagram?.bundleLayouts?.[key]?.architecture||{}}).scene.nodes.map(n=>[n.key,[n.x,n.y]]));
 const orig=boxes(p),before=structuredClone(p);
 assert.equal(p.workbook.groupDiagram,undefined);assert.equal(orig.size,3);
 const next=X.remove(p,{blocks:[p.instances[0].id],layer}).project;
 const survivors=boxes(next);assert.equal(survivors.size,2);
 for(const [id,xy] of survivors)assert.deepEqual(xy,orig.get(id));
 assert.deepEqual(next.modules,p.modules);assert.deepEqual(p,before);restore(p,next);
});
test('delete a wire by ID, with duplicate labels and no side writes in the browser or MCP',()=>{
 const {p,e,f}=sample(),expected=structuredClone(p);
 p.workbook.sketchLinks[1].label=expected.workbook.sketchLinks[1].label='req';
 expected.workbook.sketchLinks.splice(0,1);
 const before=structuredClone(p),next=X.remove(p,{sketches:[e]}).project;
 assert.deepEqual(next,expected);assert.equal(next.workbook.sketchLinks[0].id,f);
 assert.deepEqual(batch(p,[{op:'deleteWire',wire:e}]).project,next);
 assert.deepEqual(p,before);restore(p,next);
});
test('missing or stale selection fails the entire removal before any edits',()=>{
 const {p,e,a}=sample(),before=structuredClone(p);
 for(const args of [{blocks:[a],sketches:['missing']},{blocks:[a],edges:[{key:'gone'}]},{sketches:[e],nets:['missing']},{blocks:[a,'gone']}])
   assert.throws(()=>X.remove(p,args));
 assert.deepEqual(p,before);
});
test('visibility intersection discards hidden IDs including hidden top pins, then one undo restores all',()=>{
 const {p,a,b,c,e,f}=sample(),before=structuredClone(p),api=require('../src/commands/remove');
 const scene={nodes:[a,b,c].map(id=>({key:id,instanceId:id})),edges:[{key:e,sketch:e},{key:f,sketch:f}]};
 const selected={keys:[a,b,e,f,'top:invisible']},visible=new Set([b,c,f]);
 const items=api.visibleRemoval(scene,selected,visible);
 assert.deepEqual(items.blocks,[b]);assert.deepEqual(items.sketches,[f]);assert.deepEqual(items.pins,[]);
 assert.equal(api.visibleRemoval(scene,selected,new Set()),null);
 const next=X.remove(p,items).project;
 assert.deepEqual(next.instances,p.instances.filter(i=>i.id!==b));assert.deepEqual(next.modules,p.modules);
 assert.deepEqual(next.workbook.sketchLinks,p.workbook.sketchLinks.filter(s=>s.id===e));
 assert.deepEqual(next.rtlSources,p.rtlSources);assert.deepEqual(p,before);restore(p,next);
 assert.deepEqual(batch(p,[{op:'deleteBlock',block:b}]).project,next);
});
test('unrelated changes while removing a block are rejected, including layout and survivor names',t=>{
 const {p,a}=sample(),before=structuredClone(p),remove=W.removeInstanceWithLayout;
 let fault;
 t.mock.method(W,'removeInstanceWithLayout',function(q,id){const r=remove(q,id);fault(q);return r;});
 for(fault of [q=>q.instances[0].name='bad',q=>q.modules[0].name='bad',q=>q.workbook.graphAutoR99={autoSize:{manual:true}},q=>q.top='bad',q=>q.workbook.sketchLinks[0].width=1]){
  assert.throws(()=>X.remove(p,{blocks:[a]}),/Unexpected command write/);assert.deepEqual(p,before);
 }
});
test('whole RTL net removal shares the MCP command and keeps the other net unchanged',()=>{
 const a=X.quick(blank(),'cpu irq intc 1'),p=X.quick(a.project,'cpu read ram 16').project;
 const before=structuredClone(p),id=p.nets.find(n=>n.name==='irq').id;
 const next=X.remove(p,{nets:[id]}).project;
 assert.deepEqual(next.nets,p.nets.filter(n=>n.id!==id));assert.deepEqual(next.connections,p.connections.filter(c=>c.expr!=='irq'));
 const m=batch(p,[{op:'deleteWire',wire:id}]);assert.equal(m.ok,true);assert.deepEqual(next,m.project);
 assert.deepEqual(p,before);restore(p,next);
});
test('a forged physical branch cannot unlink a different receiver',()=>{
 const p=X.quick(X.quick(blank(),'cpu irq intc 1').project,'cpu irq ram 1').project;
 const scene=F.draw(D.model(p,N.index(p)),p,{layer:'all'}).scene;
 const [a,b]=scene.edges,before=structuredClone(p);
 const fake={...a,members:b.members};
 assert.throws(()=>X.remove(p,{edges:[fake],allEdges:scene.edges}));assert.deepEqual(p,before);
 const result=X.remove(p,{edges:[a],allEdges:scene.edges}).project;
 assert.ok(result.connections.some(c=>c.instance===b.members[0].to.instance));restore(p,result);
});

test('unrelated declarations, receivers and stored auto-size flags are outside the write set',t=>{
 const A=require('../src/assembly-actions');
 const p=X.quick(X.quick(blank(),'cpu irq intc 1').project,'cpu read ram 16').project;
 const id=p.nets.find(n=>n.name==='irq').id,remove=A.removeNets;
 p.workbook.graphAutoR99={autoSize:{manual:true,active:false},routes:{}};
 const before=structuredClone(p);
 let fault;
 t.mock.method(A,'removeNets',(q,ids)=>{const r=remove(q,ids);fault(q);return r});
 for(fault of [q=>q.nets[0].range='[1:0]',q=>q.connections[0].expr='bad',q=>q.workbook.graphAutoR99.autoSize.manual=false]){
  assert.throws(()=>X.remove(p,{nets:[id]}),/Unexpected command write/);
  assert.deepEqual(p,before);
 }
});
