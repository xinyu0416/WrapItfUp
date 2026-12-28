'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const D=require('../src/group-diagram'),N=require('../src/net-review-r132'),F=require('../src/architecture-flow');
const C=require('../src/assembly-core'),fixture=require('./fixtures/dense-top.cjs');
const draw=p=>F.draw(D.model(p,N.index(p)),p,{interactive:true});
test('Top names override generic child labels, pin counts and directions survive coalescing',()=>{
 const p=fixture(3,3);
 for(const n of p.nets)if(n.direction!=='wire')n.group='X'+n.name.split('_').at(-1);
 for(const port of p.modules[0].ports)port.group='Data';
 const before=C.exportVerilog(p),{scene,svg}=draw(p);
 assert.equal(scene.active,'all');assert.equal(scene.ports.length,6);
 for(const dir of ['IN','OUT']){
   const a=scene.ports.filter(t=>t.direction===dir);
   assert.equal(a.length,3);assert.equal(a[0].total,3);assert.equal(a[0].members.length,1);
 }
 assert.match(svg,/data-arch-port/);assert.match(svg,/Xp1/);
 assert.equal(before,C.exportVerilog(p));
});
test('branch width and actual slice indices preserve descending and ascending declarations',()=>{
 for(const [range,segment] of [['[15:0]','[6:4]'],['[0:15]','[4:6]'],['[5:0]','[2]']]){
   const p=fixture(1,1);p.nets[0].range=range;p.nets[0].group='Payload';
   p.modules[0].ports[0].range=segment==='[2]'?'':'[2:0]';
   p.connections[0].expr+=segment;
   const edge=draw(p).scene.edges.find(e=>e.label.startsWith('Payload'));
   assert.equal(edge.members[0].span,segment);assert.equal(edge.width,segment==='[2]'?1:3);
 }
});
test('an output driven only by assign is flagged without adding a phantom block input',()=>{
 const p=fixture(1,1);p.nets.push({id:'flag',name:'flag',direction:'output',group:'Flags',range:''});
 p.assigns.push({target:'flag',expr:"1'b0"});
 const {svg,scene}=draw(p);assert.match(svg,/flag .assign./);assert.ok(!scene.edges.some(e=>e.nets.has('flag')));
});
