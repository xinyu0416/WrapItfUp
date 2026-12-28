'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const C=require('../src/assembly-core'),W=require('../src/workbook');
const T=require('../src/rtl-top-import'),R=require('../src/partial-drawing'),F=require('../src/architecture-flow');
function open(text,name='design'){
 const plan=T.previewIntake(W.normalize(C.newProject()),[{name:'top.v',text,role:'rtl'}]);
 const source=T.diagram(plan,name),before=JSON.stringify(source);
 const p=T.projectDiagram(source),data=R.model(source);
 const out=F.draw(data,source,{layer:'path'});
 assert.equal(JSON.stringify(source),before);
 assert.ok(source.readOnlyDiagram&&p.readOnlyDiagram);
 assert.throws(()=>C.exportVerilog(p,{allowErrors:true}),/部分還原/);
 return {plan,source,p,data,out};
}
const pin=(p,inst,port)=>p.connections.find(c=>c.instance===p.instances.find(i=>i.name===inst).id&&c.port===port).viewPort;
test('missing IPs obtain AXI/APB request and response roles and Top widths only in the projection',()=>{
 const {source,p,data,out}=open(
 'module design #(parameter W=64)(input wire clk,input wire [W-1:0] d,output wire q);'+
 'wire [W-1:0] mem_awaddr;wire mem_awready;wire [15:0] csr_paddr;wire csr_pready;'+
 'front u_front(.clk(clk),.d(d),.m_axi_awaddr(mem_awaddr),.m_axi_awready(mem_awready));'+
 'fabric u_int(.s0_axi_awaddr(mem_awaddr),.s0_axi_awready(mem_awready),.m_apb_paddr(csr_paddr),.m_apb_pready(csr_pready));'+
 'peripheral u_per(.s_apb_paddr(csr_paddr),.s_apb_pready(csr_pready),.done(q));endmodule');
 assert.ok(source.modules.every(m=>m.unknownModule&&m.ports.every(port=>port.direction==='unknown')));
 assert.equal(pin(p,'u_front','clk').direction,'input');
 assert.equal(pin(p,'u_front','d').width,64);
 assert.equal(pin(p,'u_front','m_axi_awaddr').direction,'output');
 assert.equal(pin(p,'u_front','m_axi_awready').direction,'input');
 assert.equal(pin(p,'u_per','s_apb_pready').direction,'output');
 assert.equal(pin(p,'u_per','s_apb_paddr').direction,'input');
 assert.equal(pin(p,'u_per','done').direction,'output');
 assert.equal(pin(p,'u_int','s0_axi_awaddr').width,64);
 assert.equal(pin(p,'u_int','m_apb_paddr').width,16);
 assert.ok(p.connections.every(c=>c.viewPort.inferred));
 assert.equal(data.partial.notes.length,0);
 assert.equal(data.audit.problems.size,0);
 assert.match(out.svg,/64b/);assert.match(out.svg,/推測/);
 assert.ok(out.scene.edges.filter(e=>!e.io).every(e=>e.master&&e.forward&&e.reverse));
});
test('a Top-only logic expression keeps both the driver and the external input',()=>{
 const {p,out,data}=open('module design(input clk,input rst_n,input go, output q);wire en_b;sync u_sync(.clk(clk),.d(go),.q(en_b));stage u_mid1(.clk(clk),.rst_n(rst_n & en_b),.z(q));endmodule');
 assert.equal(pin(p,'u_sync','q').direction,'output');
 assert.equal(pin(p,'u_mid1','rst_n').direction,'input');
 const incoming=out.scene.edges.filter(e=>e.logic).flatMap(e=>e.members);
 assert.deepEqual(incoming.map(m=>m.net).sort(),['en_b','rst_n']);
 assert.ok(incoming.every(m=>m.expression==='rst_n & en_b'&&m.to.instanceName==='u_mid1'));
 assert.equal(data.audit.problems.size,0);
});
test('ambiguous contacts do not invent driver arrows, valid / ready infer directions using interface relationships',()=>{
 const a=open('module design();wire [15:0] bus;unknown u(.aa(bus));unknown2 v(.bb(bus));endmodule');
 const edge=a.out.scene.edges[0];
 assert.ok(edge.unknownDirection&&!edge.master&&!edge.forward&&!edge.reverse);
 assert.equal(edge.width,16);
 const {p,out}=open('module design();wire v,r;wire [31:0] d;producer u(.st_valid(v),.st_ready(r),.st_data(d));consumer b(.wr_valid(v),.wr_ready(r),.wr_data(d));endmodule');
 assert.equal(pin(p,'u','st_data').direction,'output');
 assert.equal(pin(p,'u','st_ready').direction,'input');
 assert.equal(pin(p,'b','wr_ready').direction,'output');
 assert.equal(out.scene.edges.length,1);
 assert.match(out.svg,/32b/);
});
test('behavioral summaries connect only when consumed, survive save / reload, and do not fabricate RTL',()=>{
 const {p,source,data}=open('module controller(output req,output gnt);endmodule module receiver(input d);endmodule '+
 'module design(input clk);wire cpu_req,cpu_gnt;reg en_q;reg trace_q;controller u_cpu(.req(cpu_req),.gnt(cpu_gnt));'+
 'always @(posedge clk) if(cpu_req) en_q<=cpu_gnt; else en_q<=0;'+
 'always @(posedge clk) trace_q <= cpu_gnt;receiver u_dst(.d(en_q));endmodule');
 assert.equal(p.instances.length,3);
 assert.equal(source.instances.length,2);
 assert.equal(data.partial.notes.length,1);
 assert.deepEqual(p.readOnlyDiagram.issues[0].reads,['cpu_req','cpu_gnt']);
 assert.deepEqual(p.readOnlyDiagram.issues[0].writes,['en_q']);
 assert.deepEqual(p.readOnlyDiagram.issues[0].control,['clk']);
 assert.match(p.modules.find(m=>m.behavior).desc,/cpu_req.*cpu_gnt.*en_q/);
 assert.ok(data.edges.some(e=>e.members.some(m=>m.net==='en_q'&&m.to.instanceName==='u_dst')));
 const saved=W.read(W.envelope(source)).project;
 const again=T.projectDiagram(saved);
 assert.deepEqual(again.instances.map(i=>i.id),p.instances.map(i=>i.id));
 assert.throws(()=>C.exportVerilog(saved,{allowErrors:true}),/部分還原/);
});
test('a repeated module is represented once using the loop count and aggregate bus',()=>{
 const source='module design #(parameter N=4)(input [N-1:0] a,output [N-1:0] z);genvar k; generate for(k=0;k<N;k=k+1) begin: g stage u_pipe(.d(a[k]),.q(z[k]));end endgenerate endmodule';
 const {p,data}=open(source);
 assert.equal(p.instances.length,1);
 assert.match(p.instances[0].displayName,/u_pipe ×4/);
 assert.deepEqual(p.connections.map(c=>c.expr),['a','z']);
 assert.equal(data.partial.notes.length,0);
 assert.equal(data.audit.problems.size,0);
 assert.match(open(source.replace('k<N','k<LIMIT')).p.instances[0].displayName,/重複實例/);
});
test('Top-only split bus drivers stay independent across slices and IRQ synchronizers',()=>{
 const {p,data}=open('module design(output [31:0] wave);wire [1:0] done;wire err,err_sync;'+
 'cluster u0(.dout(wave[15:0]),.irq_done(done[0]),.irq_err(err));'+
 'cluster u1(.dout(wave[31:16]),.irq_done(done[1]));'+
 'cdc_sync2 u_sync(.d(err),.q(err_sync));'+
 "irq_ctrl u_irq(.irq_src({1'b0,err_sync,done}));endmodule");
 for(const name of ['u0','u1']){
   assert.equal(pin(p,name,'dout').width,16);
   assert.equal(pin(p,name,'dout').direction,'output');
   assert.equal(pin(p,name,'irq_done').direction,'output');
 }
 assert.equal(pin(p,'u0','irq_err').direction,'output');
 assert.equal(pin(p,'u_sync','d').direction,'input');
 assert.equal(pin(p,'u_sync','q').direction,'output');
 assert.equal(pin(p,'u_irq','irq_src').direction,'input');
 assert.equal(pin(p,'u_irq','irq_src').width,4);
 assert.equal(data.audit.problems.size,0);
});
test('a real Top with two registers and four indexed lanes shows events separately from data',()=>{
 const {p,source,data}=open('module pipe(input [7:0] a,output [7:0] z);endmodule '+
 'module design(input clk,input rst_n,input cpu_req,input cpu_gnt,input [31:0] addr,output [31:0] q);'+
 'wire [31:0] rdata;reg en_q;reg [31:0] addr_q;'+
 "always @(posedge clk or negedge rst_n) begin if(!rst_n) en_q<=1'b0;else en_q<=cpu_req & cpu_gnt;end "+
 'always @(posedge clk) addr_q<=addr;storage u_mem(.en(en_q),.addr(addr_q),.rdata(rdata));'+
 'genvar i;generate for(i=0;i<4;i=i+1) begin: g pipe u_lane(.a(rdata[i*8 +: 8]),.z(q[i*8 +: 8]));end endgenerate endmodule');
 const blocks=p.readOnlyDiagram.issues.filter(x=>x.kind==='behavior');
 assert.deepEqual(blocks.map(x=>x.reads),[['cpu_req','cpu_gnt'],['addr']]);
 assert.deepEqual(blocks.map(x=>x.writes),[['en_q'],['addr_q']]);
 assert.deepEqual(blocks.map(x=>x.control),[['clk','rst_n'],['clk']]);
 assert.ok(blocks.every(x=>x.linked));
 const lane=p.instances.find(i=>i.displayName==='u_lane ×4');
 assert.ok(lane);
 assert.equal(pin(p,lane.name,'a').width,32);
 assert.equal(pin(p,lane.name,'z').width,32);
 assert.equal(pin(p,'u_mem','rdata').direction,'output');
 assert.equal(data.partial.notes.length,0);
 assert.equal(data.audit.problems.size,0);
 const saved=T.projectDiagram(W.read(W.envelope(source)).project);
 const labels=instances=>instances.map(i=>[i.id,i.displayName||i.name,i.module]);
 assert.deepEqual(labels(saved.instances),labels(p.instances));
 assert.equal(pin(saved,lane.name,'a').width,32);
});
test('a combinational read list retains sensitivity inputs and treats RHS <= as comparison',()=>{
 const {p}=open('module design(input [7:0] x,input [7:0] y,output q);reg flag;'+
 'always @(x or y) flag = x <= y;buffer_cell b(.d(flag),.q(q));endmodule');
 const block=p.readOnlyDiagram.issues.find(i=>i.kind==='behavior');
 assert.deepEqual(block.reads,['x','y']);
 assert.deepEqual(block.writes,['flag']);
 assert.equal(block.linked,true);
});

