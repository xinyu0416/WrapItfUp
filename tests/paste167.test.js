'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/assembly-core'),A=require('../src/assembly-actions'),R=require('../src/workflow-r119'),fixture=require('./fixtures/paste-41.cjs');
const paste=(p,text,options={})=>R.pastedConnections(p,text,{create:true,...options});
function manual(){
 const {project:p,tsv}=fixture();
 const row=A.pinRows(p).find(r=>r.port.name==='clk_axi');
 p.nets.push(R.newWire(p,'clk_axi',row));
 A.applyConnections(p,[{instance:row.instance,port:row.port.name,expr:'clk_axi'}]);
 return {p,tsv};
}
test('a first input typed manually and a fresh 41-row paste produce identical hardware',()=>{
 const {p,tsv}=manual();
 assert.equal(p.nets[0].direction,'input');
 assert.equal(C.validate(p).filter(i=>i.severity==='error'&&i.code!=='UNCONFIGURED_PIN').length,0);
 const original=JSON.stringify(p);
 const plan=paste(p,tsv),fresh=paste(fixture().project,tsv);
 assert.deepEqual(plan.errors,[]);assert.deepEqual(fresh.errors,[]);
 assert.equal(plan.changes.length,41);assert.equal(fresh.nets.length,24);
 assert.equal(plan.nets.length,23);assert.equal(plan.updates.length,0);
 assert.equal(plan.project.nets.length,24);assert.equal(plan.project.connections.length,41);
 assert.equal(JSON.stringify(p),original);
 assert.equal(C.exportVerilog(plan.project),C.exportVerilog(fresh.project));
 assert.equal(plan.project.nets.filter(n=>n.name==='clk_axi').length,1);
});
test('old undriven wire is repaired as a reversible declaration, preserving ID, comment and group',()=>{
 const {p,tsv}=manual(),net=p.nets[0];
 Object.assign(net,{direction:'wire',comment:'clock input',group:'Clock'});
 const review=C.validate(p,{editing:true}).find(x=>x.code==='UNDRIVEN_NET');
 assert.equal(review.severity,'warning');
 assert.equal(C.validate(p).find(x=>x.code==='UNDRIVEN_NET').severity,'error');
 assert.throws(()=>C.exportVerilog(p,{editing:true}),/undriven/);
 const original=JSON.stringify(p),plan=paste(p,tsv);
 assert.deepEqual(plan.errors,[]);assert.equal(plan.updates.length,1);
 assert.deepEqual(plan.project.nets[0],{...net,direction:'input'});
 assert.ok(plan.proposals.find(x=>x.previous==='wire'&&x.external&&x.net.id===net.id));
 for(const en of [true,false]){
  const forced=paste(p,tsv,{en,directions:new Map([['clk_axi','wire']])});
  assert.match(forced.errors[0],en?/undriven.*Top input/:/缺少驅動端.*Top input/);
  assert.equal(forced.errors.length,1);
 }
 assert.equal(JSON.stringify(p),original);
});
test('existing Top input collision is surfaced and requires explicit conversion to wire',()=>{
 const {p,tsv}=manual(),text=tsv.replace('out_valid\tout_valid','out_valid\tclk_axi');
 const conflict=paste(p,text,{en:true});
 assert.match(conflict.errors[0],/two drivers.*internal wire/);
 assert.equal(conflict.updates.length,0);
 const fixed=paste(p,text,{directions:new Map([['clk_axi','wire']])});
 assert.deepEqual(fixed.errors,[]);assert.equal(fixed.updates.length,1);
 assert.equal(fixed.project.nets[0].direction,'wire');
 assert.equal(p.nets[0].direction,'input');
});
test('partially driven wires, invalid widths and duplicate drivers remain errors',()=>{
 const {project:p}=fixture();
 p.nets.push({id:'x',name:'partial',range:'[63:0]',direction:'wire',signed:false,comment:''});
 p.assigns=[{id:'a',target:'partial[31:0]',expr:"32'd0"}];
 const bad=paste(p,'ingress_inst.in_data\tpartial');
 assert.equal(bad.updates.length,0);assert.match(bad.errors[0],/bit 32/);
 assert.match(paste(p,'ingress_inst.clk_axi\tpartial[31:0]').rows[0].errors[0],/需要 1 bit/);
 assert.match(paste(p,'ingress_inst.clk_axi\tpartial[99]').rows[0].errors[0],/超出/);
 const other=paste(p,'ingress_inst.in_ready\ttwo\negress_inst.out_valid\ttwo');
 assert.match(other.errors[0],/兩個驅動端/);
 const row=A.pinRows(p).find(r=>r.port.direction==='output');
 const net=R.newWire(p,'line',row);p.nets.push(net);A.applyConnections(p,[{instance:row.instance,port:row.port.name,expr:'line'}]);
 assert.equal(C.validate(p).find(i=>i.code==='UNUSED_DRIVER').severity,'warning');
});

