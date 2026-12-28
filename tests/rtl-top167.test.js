'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const C=require('../src/assembly-core'),W=require('../src/workbook');
const T=require('../src/rtl-top-import'),I=require('../src/import-review-r118');
const pair='module link(input a, output b);assign b=a; endmodule\n';
const material=text=>({name:'design.sv',text,role:'rtl'});
const fresh=()=>W.normalize(C.newProject());
const intake=text=>T.previewIntake(fresh(),[material(text)]);
test('ordered ports, empty positional ports and implicit scalar wires round-trip',()=>{
 const m='module wire_pass #(parameter W=4)(input [W-1:0] d, output [W-1:0] q, output spare); endmodule\n';
 const req=intake(pair+m+'module demo(input i,output o,input [7:0] d,output [7:0] q); link a(i,temp); link b(temp,o); wire_pass #(8) c(d,q,); endmodule');
 assert.deepEqual(T.analyze(req),[{name:'demo',root:true}]);
 const p=T.restore(req,'demo'),out=C.exportVerilog(p);
 assert.equal(p.nets.filter(n=>n.name==='temp').length,1);
 assert.equal(p.nets.find(n=>n.name==='temp').range,'');
 assert.equal(p.instances[2].parameters.W,'8');
 assert.deepEqual(p.connections.map(c=>c.expr),['i','temp','temp','o','d','q','']);
 assert.match(out,/wire temp;/);assert.match(out,/\.spare\(\)/);assert.match(out,/\.a\(temp\)/);
 const saved=W.read(W.envelope(p)).project;
 assert.equal(C.exportVerilog(saved),out);
});
test('default_nettype none rejects implicit wires, assign target declares a scalar, RHS alone cannot',()=>{
 const source=pair+'module demo(input i,output o); assign stage=i; link u(stage,o); endmodule';
 const t=T.restore(intake(source),'demo');
 assert.ok(t.nets.some(n=>n.name==='stage'&&n.implicit));
 assert.throws(()=>T.restore(intake('`default_nettype none\n'+source),'demo'),/default_nettype none/);
 assert.ok(T.restore(intake('`default_nettype none\n`default_nettype wire\n'+source),'demo').nets.some(n=>n.name==='stage'));
 assert.throws(()=>T.restore(intake(source.replace('stage=i','stage=typo')),'demo'),/typo/);
 assert.throws(()=>T.restore(intake(source.replace('u(stage,o)','u(stage,.b(o))')),'demo'),/不可混用/);
});
const incomplete=pair+`module demo(input i, output o);
 wire t, s;
 link good_a(.a(i),.b(t));
 always @(*) begin if (i) begin s = t; end else s = 0; end
 generate if (1) begin: foo link hidden(.a(i),.b()); end endgenerate
 link good_b(s,o);
 absent other(.foo(t),.bar(s));
endmodule`;
test('read-only picture isolates unsupported blocks, preserves missing leaf pins, never changes source project',()=>{
 const project=fresh(),before=JSON.stringify(project),plan=T.previewIntake(project,[material(incomplete)]);
 assert.throws(()=>T.restore(plan,'demo'),/always|generate/);
 const p=T.diagram(plan,'demo');
 assert.deepEqual(p.instances.map(i=>i.name),['good_a','good_b','other']);
 assert.deepEqual(p.connections.map(c=>c.expr),['i','t','s','o','t','s']);
 const mod=p.modules.find(m=>m.name==='absent');
 assert.deepEqual(mod.ports.map(p=>p.name),['foo','bar']);
 assert.ok(mod.ports.every(p=>p.unknownWidth&&p.direction==='unknown'));
 assert.deepEqual(p.readOnlyDiagram.issues.map(i=>i.name),['always','generate','absent']);
 assert.equal(JSON.stringify(project),before);
 for(const fn of [C.exportVerilog,C.exportOrg,C.renderVerilog,C.renderOrg])assert.throws(()=>fn(p,{allowErrors:true}),/部分還原/);
});
test('ifdef is labelled and neither alternative is fabricated as an unconditional link',()=>{
 const plan=intake(pair+'module demo(input i,output o);\n`ifdef ASIC\nlink a(i,o);\n`else\nlink b(i,o);\n`endif\nlink after_block(i,);endmodule');
 assert.throws(()=>T.restore(plan,'demo'));
 const p=T.diagram(plan,'demo');
 assert.deepEqual(p.instances.map(i=>i.name),['after_block']);
 assert.deepEqual(p.readOnlyDiagram.issues.map(i=>i.name),['ifdef']);
});
test('one unsupported SystemVerilog type preserves declaration for viewing and valid sibling source for editing',()=>{
 const text=pair+'module special(input pkg::sample_t din, output logic [7:0] dout); endmodule\n'+
 'module demo(input i,output [7:0] o);wire t; link u(i,t);special v(.din(t),.dout(o));endmodule';
 const req=intake(text);
 assert.deepEqual(req.modules.map(m=>m.name),['link','demo']);
 assert.equal(req.partialOnly,true);
 assert.equal(req.project.archivedRtlSources[0].text,text);
 assert.ok(!req.project.rtlSources[0].text.includes('module special'));
 assert.ok(I.addInstances(req.project,{link:1}).project.instances.length===1);
 const p=T.diagram(req,'demo'),port=p.modules.find(m=>m.name==='special').ports[0];
 assert.equal(port.name,'din');assert.equal(port.direction,'input');assert.equal(port.unknownWidth,true);
 assert.equal(port.rawDeclaration,'input pkg::sample_t din');
 assert.equal(p.connections.length,4);
 assert.throws(()=>T.restore(req,'demo'));
});
test('classic positional order uses the module header, not declaration order',()=>{
 const req=intake('module flip(z,a); input a; output z; endmodule\nmodule demo(input i,output o); flip a(x,i); flip b(o,x);endmodule');
 const expected=[['z','x'],['a','i'],['z','o'],['a','x']];
 for(const p of [T.restore(req,'demo'),T.diagram(req,'demo')])assert.deepEqual(p.connections.map(c=>[c.port,c.expr]),expected);
});
test('ordinary behavioral leaf definitions still default to manual import',()=>{
 const req=intake('module demo(input clk,output reg q); always @(posedge clk) q<=~q;endmodule');
 assert.deepEqual(T.analyze(req),[]);
 assert.equal(T.diagramCandidates(req)[0].name,'demo');
 assert.equal(T.diagram(req,'demo').readOnlyDiagram.issues[0].name,'always');
});
test('package imports leave standard pins intact and unsupported modports unknown',()=>{
 const text=pair+'module special import pkg::*; (input logic clk, bus_if.master bus, output sample_t data); endmodule\n'+
 'module demo(input i); wire t; link u(i,t); special a(.clk(i),.bus(t),.data());endmodule';
 const req=intake(text),p=T.diagram(req,'demo');
 const [clk,bus,data]=p.modules.find(m=>m.name==='special').ports;
 assert.equal(T.diagramCandidates(req)[0].name,'demo');
 assert.equal(clk.direction,'input');assert.ok(!clk.unknownWidth);
 assert.equal(bus.direction,'unknown');assert.equal(bus.rawDeclaration,'bus_if.master bus');
 assert.ok(bus.unknownWidth&&data.unknownWidth);
 assert.equal(data.direction,'output');
});
