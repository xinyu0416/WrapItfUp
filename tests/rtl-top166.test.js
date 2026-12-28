'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const W=require('../src/workbook'),C=require('../src/assembly-core');
const I=require('../src/import-review-r118'),T=require('../src/rtl-top-import');
const rtl=(text,name='wired.v')=>({text,name,role:'rtl'});
const plan=(...files)=>I.intake(W.normalize(C.newProject()),files);
const child='module lane(input [7:0] i, output [7:0] o); assign o=i; endmodule\n';
const top='module wired(input [15:0] d,output [15:0] q, output v);\n'+
 'wire [7:0] a, b, c;\n'+
 'lane u0(.i(d[7:0]),.o(a)); lane u1(.i(a),.o(b));\n'+
 'lane u2(.i(d[15:8]),.o(c)); checkword u3(.inword({c, b}),.valid(v));\n'+
 'assign q = {c, b}; endmodule';
const design=child+'module checkword(input [15:0] inword,output valid);assign valid=|inword;endmodule\n'+top;
test('wired Top preserves four concrete instances through save, load and RTL reimport',()=>{
 const request=plan(rtl(design)),before=JSON.stringify(request.project);
 assert.deepEqual(T.analyze(request),[{name:'wired',root:true}]);
 const restored=T.restore(request,'wired');
 assert.equal(JSON.stringify(request.project),before);
 assert.deepEqual(restored.instances.map(t=>t.name),['u0','u1','u2','u3']);
 assert.deepEqual(restored.connections.map(t=>t.expr),['d[7:0]','a','a','b','d[15:8]','c','{c, b}','v']);
 assert.deepEqual(restored.modules.map(t=>t.name),['lane','checkword']);
 assert.equal(restored.archivedRtlSources[0].text,design);
 assert.equal(restored.rtlSources[0].name,'wired_children.v');
 assert.doesNotMatch(restored.rtlSources[0].text,/\bmodule wired\b/);
 const reloaded=W.read(JSON.parse(JSON.stringify(W.envelope(restored)))).project;
 const out=C.exportVerilog(reloaded);
 assert.match(out,/assign q = \{c, b\};/);
 assert.match(out,/\.inword\(\{c, b\}\)/);
 assert.match(out,/\.i\(d\[15:8\]\)/);
 assert.equal(reloaded.archivedRtlSources[0].text,design);
 const again=T.restore(plan(rtl(reloaded.rtlSources[0].text,'children.v'),rtl(out)),'wired');
 assert.deepEqual(again.connections,restored.connections);
 assert.equal(C.exportVerilog(again),out);
});
test('separate files, named parameters, signed range, constants, wire initializer and explicit NC',()=>{
 const leaf=rtl('module pass #(parameter W=4)(input signed [W-1:0] a, input en, output [W-1:0] y,output empty); endmodule','pass.v');
 const request=plan(leaf,rtl('module wired #(parameter integer N=8)(input signed [N-1:0] d,output [N-1:0] q);\n'+
  'wire signed [N-1:0] tmp = d; // a semicolon ;\n'+
  "pass #(.W(N)) u0 (.a(tmp),.en(1'b1),.y(q),.empty()); endmodule"));
 const p=T.restore(request,'wired'),v=C.exportVerilog(p);
 assert.equal(p.rtlSources.length,1);
 assert.equal(p.rtlSources[0].text,leaf.text);
 assert.equal(p.instances[0].parameters.W,'N');
 assert.equal(p.connections[3].expr,'');
 assert.match(v,/input signed \[N-1:0\] d;/);
 assert.match(v,/wire signed \[N-1:0\] tmp;/);
 assert.match(v,/assign tmp = d;/);
 assert.match(v,/\.en\(1'b1\)/);
 assert.match(v,/\.empty\(\)/);
});
test('unrepresentable wired RTL never silently commits a subset',()=>{
 for(const change of ['generate if (1) begin: g lane ux(.i(d[7:0]),.o()); end endgenerate',
   'initial begin $display(1); end','always @* q = d;', 'not_present ux();',
   'lane ux(d,q);','lane ux(.i(d));','lane ux(.i(a),.i(d),.o());','lane ux(.i(a),.unknown(q));']){
   const req=plan(rtl(design.replace('assign q',change+'\nassign q'))),before=JSON.stringify(req);
   assert.throws(()=>T.restore(req,'wired'),undefined,change);
   assert.equal(JSON.stringify(req),before);
 }
});
test('manual mode and existing project are protected',()=>{
 const request=plan(rtl(child));
 assert.deepEqual(T.analyze(request),[]);
 assert.equal(I.addInstances(request.project,{lane:2}).project.instances.length,2);
 const full=plan(rtl(design));
 full.project.nets.push({name:'reserved',id:'n1',direction:'input'});
 assert.equal(T.available(full.project),false);
 assert.throws(()=>T.restore(full,'wired'),/已有 Top/);
});
test('more than one possible Top requires explicit disambiguation',()=>{
 const req=plan(rtl(design+'\n'+top.replace('wired','other')));
 assert.deepEqual(T.analyze(req).filter(t=>t.root).map(t=>t.name),['wired','other']);
 assert.equal(T.restore(req,'other').top,'other');
});
test('mixed line endings retain source offsets and unsupported generate reports the construct',()=>{
 const text=design.replace(/\n/g,'\r\n')+'\n'+child.replace('lane','second');
 const p=T.restore(plan(rtl(text)),'wired');
 assert.equal(p.archivedRtlSources[0].text,text);
 assert.ok(p.rtlSources[0].text.endsWith(child.replace('lane','second')));
 assert.doesNotMatch(p.rtlSources[0].text,/module wired/);
 const gen=plan(rtl(child+'module wired(input [7:0] d); generate if(1) begin: g lane ux(.i(d),.o());end endgenerate endmodule'));
 assert.throws(()=>T.restore(gen,'wired'),/generate/);
});
