'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const W=require('../src/workbook'),C=require('../src/assembly-core'),I=require('../src/import-review-r118'),T=require('../src/rtl-top-import'),D=require('../src/group-diagram'),N=require('../src/net-review-r132'),F=require('../src/architecture-flow');
const rtl=require('node:fs').readFileSync(require.resolve('../examples/review167/t_and.v'),'utf8');
function restore(text){
 const plan=I.intake(W.normalize(C.newProject()),[{name:'t_and.v',text,role:'rtl'}]);
 return T.restore(plan,'t_and');
}
const cases=[
 ['and',rtl,['q0','q1'],'q0 & q1'],
 ['not',rtl.replace('q0 & q1','~q0'),['q0'],'~q0'],
 ['mux',rtl.replace('rst_n);','rst_n, input wire sel);').replace('q0 & q1','q0').replace('din(d1)','din(sel ? d0 : d1)'),['sel','d0','d1'],'sel ? d0 : d1'],
 ['assign',rtl.replace('q0 & q1','e').replace('src u_a','wire e; assign e = q0 & q1; src u_a'),['q0','q1'],'assign e = q0 & q1'],
 ['alias',rtl.replace('q0 & q1','e').replace('src u_a','wire e; assign e = q0; src u_a'),[],null],
 ['concat',rtl.replace('q0 & q1','q0').replace('din(d1)','din({d0[7:4], d1[3:0]})'),[],null]
];
for(const [name,text,inputs,formula] of cases)test('r167 architecture dependencies / '+name,()=>{
 const p=restore(text),original=JSON.stringify(p),d=D.model(p,N.index(p));
 for(const layer of ['path','all']){
   const out=F.draw(d,p,{layer}),audit=D.coverage(d,out.scene);
   assert.equal(audit.total,p.connections.length);
   assert.deepEqual(audit.problems,[]);assert.deepEqual(out.scene.warnings,[]);
   const logic=out.scene.edges.filter(e=>e.logic);
   assert.deepEqual(logic.flatMap(e=>[...e.nets]).sort(),[...inputs].sort());
   for(const e of logic){
     assert.ok(e.label.includes('邏輯')&&e.expression.includes(formula));
     assert.ok(e.members.every(m=>m.logic&&m.to.pin===(name==='mux'?'din':'en')&&m.to.instanceName==='u_c'));
   }
   if(inputs.length)assert.match(out.svg,/stroke-dasharray="9 4 2 4"/);
   if(name==='alias'||name==='concat')assert.ok(out.scene.edges.some(e=>e.members.some(m=>m.from.instanceName==='u_a'&&m.to.pin==='en')));
   if(name==='concat')assert.equal(out.scene.edges.flatMap(e=>e.members).filter(m=>m.to.pin==='din'&&m.bitCount===4).length,2);
 }
 assert.equal(JSON.stringify(p),original);
});
test('r167 lost binding names appear independently of the generated diagram and stop export',async()=>{
 const p=restore(rtl),d=D.model(p,N.index(p));
 const filtered=F.draw(d,p,{layer:'path'}).scene;
 filtered.edges=filtered.edges.filter(e=>!e.nets.has('q1'));
 assert.match(D.coverage(d,filtered).problems.join(' '),/u_b.q.*u_c.en.*q1/);
 d.edges=d.edges.filter(e=>!e.nets.has('q0'));
 const scene=F.draw(d,p,{layer:'path'}).scene;
 assert.equal(scene.total,6);
 const lost=D.coverage(d,scene);
 assert.equal(lost.total,10);assert.match(lost.problems.join(' '),/u_a.q.*u_c.en.*q0/);
 p.connections.find(c=>c.port==='en').expr='q0 & missing_net';
 const warnings=[],downloads=[],host={querySelector:()=>null,addEventListener(){}};
 const ui=require('../src/group-diagram-ui').create(host,{getProject:()=>p,getIndex:()=>N.index(p),filename:()=>p.top,
  blocked:x=>warnings.push(x),download:(...xs)=>downloads.push(xs)});
 ui.render();
 for(const kind of ['png','svg','slide','copy','visio'])await ui.output(kind);
 assert.equal(warnings.length,5);assert.ok(warnings.every(x=>/u_c.en.*missing_net/.test(x.join(' '))));assert.equal(downloads.length,0);
 assert.throws(()=>require('../mcp/architecture')(p),/u_c.en.*missing_net/);
 assert.throws(()=>C.exportVerilog({...p,readOnlyDiagram:{issues:[]}},{allowErrors:true}),/部分還原/);
});
