'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const D=require('../src/group-diagram'),I=require('../src/net-review-r132'),F=require('../src/architecture-flow');
const fixture=require('./fixtures/dense-top.cjs'),demo=require('../src/system-demo'),core=require('../src/assembly-core');
const build=p=>D.model(p,I.index(p));
function setup(){
 const p=fixture(3,4);
 for(const pin of p.modules[0].ports)pin.group=pin.name.endsWith('3')?'Clock':'Stream';
 for(const n of p.nets)if(n.direction!=='wire')n.group='Pins';
 return p;
}
test('interface projection keeps the electrical members of every original edge exactly once',()=>{
 const p=setup(),m=build(p),s=F.draw(m,p,{layer:'all'}).scene;
 const keys=es=>es.flatMap(e=>e.members.map(t=>[t.from.key,t.net,t.to.key].join('/'))).sort();
 assert.deepEqual(keys(s.edges),keys(m.edges));assert.equal(s.count,m.edges.length);
 for(const e of s.edges)for(const t of e.members)assert.ok(e.groups.has(t.interfaceKey));
});
test('system overview retains all cross-group pairs and internal links in the 128 instance demo',()=>{
 const p=demo.create(),m=build(p),{scene,svg}=F.draw(m,p,{system:true});
 assert.equal(scene.nodes.length,5);assert.equal(scene.nodes.reduce((a,n)=>a+n.children.length,0),128);
 assert.equal(scene.count,m.edges.length);assert.equal(scene.warnings.length,0);
 assert.match(svg,/Fabric/);assert.match(svg,/Streaming/);assert.match(svg,/Interrupt/);
 assert.equal(scene.active,'all');assert.ok(scene.nodes.some(n=>n.inside.length));assert.ok(scene.routes.length>3);
});
test('a layer, focus and hidden groups never edit HDL or pin identity',()=>{
 const p=setup(),m=build(p),hdl=core.exportVerilog(p),before=JSON.stringify(p);
 const ignore=m.groups[0],x=F.draw(m,p,{hide:new Set([ignore.key]),layer:'all'});
 assert.ok(x.scene.edges.every(e=>e.members.every(t=>!m.edges.find(b=>b.key===t.interfaceKey&&[b.a.key,b.b.key].includes(ignore.key)))));
 const n=m.nodes[1];const y=F.draw(m,p,{focus:n.key,layer:'all'});
 assert.ok(y.scene.edges.every(e=>e.a.owner===n.key||e.b.owner===n.key));
 const clock=F.draw(m,p,{layer:'clock'});assert.ok(clock.count&&clock.count<m.edges.length);
 assert.equal(JSON.stringify(p),before);assert.equal(core.exportVerilog(p),hdl);
});
test('interactive and clean SVG share placement, routing and text, and escape user labels',()=>{
 const p=setup(),m=build(p);m.title='A<&"B'; const layout={[m.nodes[0].key]:{x:73,y:142}};
 const a=F.draw(m,p,{layout,interactive:true}),b=F.draw(m,p,{layout});
 assert.deepEqual(a.scene.viewBox,b.scene.viewBox);assert.deepEqual(a.scene.routes,b.scene.routes);
 assert.equal(b.scene.nodes[0].x,73);assert.match(b.svg,/A&lt;&amp;&quot;B/);assert.doesNotMatch(b.svg,/data-arch-(node|edge|resize)/);
 assert.match(a.svg,/data-arch-resize/);assert.deepEqual(a.svg.match(/<text[^>]*>[^<]*/g),b.svg.match(/<text[^>]*>[^<]*/g));
});
test('independent Top-only instances never get synthetic interconnects',()=>{
 const p=setup(),m=build(p);m.edges=m.edges.filter(e=>[e.a.owner,e.b.owner].includes('["top"]'));
 const s=F.draw(m,p,{system:true});assert.equal(s.scene.routes.length,0);assert.ok(s.scene.free);assert.ok(s.count>0);
});
test('unrouted geometry is reported and original groups remain inspectable',()=>{
 const p=setup(),m=build(p),layout=Object.fromEntries(m.nodes.map(n=>[n.key,{x:150,y:140}]));
 const a=F.draw(m,p,{layout,layer:'all'});assert.ok(a.scene.warnings.length);assert.match(a.svg,/unrouted/);assert.equal(a.count,m.edges.length);
});
