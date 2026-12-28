'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const C=require('../src/assembly-core'),W=require('../src/workbook'),F=require('../src/architecture-flow');
const D=require('../src/group-diagram'),N=require('../src/net-review-r132'),dense=require('./fixtures/dense-top.cjs');
const build=p=>D.model(p,N.index(p));
function pair(group,signals){
  const p=C.newProject();
  p.top='verify_soc';
  p.instances=['accel','fabric'].map(n=>({name:'u_'+n,module:n,id:n,parameters:{}}));
  p.assigns=[];p.connections=[];p.nets=[];p.rtlSources=[];
  p.modules=p.instances.map(z=>({id:z.id,module:z.id,name:z.id,ports:[],parameters:[],interfaceOnly:true,placeholder:true}));
  for(const [name,w,dir] of signals){
    const range=w>1?'['+(w-1)+':0]':'';
    p.nets.push({name,id:name,range,signed:false,direction:dir==='top'?'input':'wire'});
    p.modules.forEach((m,i)=>{
      if(dir==='top'&&i===1)return;
      const pin=dir==='top'?name:(i?'s_':'m_')+name;
      m.ports.push({id:pin,name:pin,direction:dir==='top'?'input':i===dir?'output':'input',group,range,signed:false});
      p.connections.push({id:m.id+'_'+pin,port:pin,expr:name,instance:m.id});
    });
  }
  const q=W.normalize(p);
  q.workbook.graphPositions={accel:{x:300,y:180},fabric:{x:1200,y:180}};
  return q;
}
const axi=[['awaddr',32,0],['awvalid',1,0],['wdata',256,0],['wvalid',1,0],['awready',1,1],['wready',1,1],['bresp',2,1],['bvalid',1,1],['bready',1,0],['rdata',256,1]];
const apb=[['paddr',16,0],['psel',1,0],['pwdata',32,0],['pready',1,1],['prdata',32,1]];
test('bus views retain request and response even with equal read/write data widths',()=>{
  for(const [name,signals] of [['AXI',axi],['APB',apb]])for(const label of ['',name,'Memory']){
    const p=pair(label,signals),m=build(p),hdl=C.exportVerilog(p);
    for(const layer of ['all','path','bus']){
      const {scene:s,svg}=F.draw(m,p,{layer});
      assert.equal(s.active,layer);assert.equal(s.edges.length,1);
      const [e]=s.edges;
      assert.ok(e.forward&&e.reverse);
      assert.equal(e.master,'["instance","accel"]');
      assert.equal(e.type,'bus');assert.equal(e.label,label||name);
      assert.deepEqual([...e.nets].sort(),signals.map(t=>t[0]).sort());
      assert.equal(e.members.length,signals.length);
      assert.match(svg,/stroke-dasharray="5 4"/);
    }
    assert.equal(C.exportVerilog(p),hdl);
  }
});
test('ungrouped timing, stream handshakes and payloads are not labelled by the first pin',()=>{
  const p=pair('',[['clk_axi',1,'top'],['in_data',64,'top'],['st_valid',1,0],['st_data',64,0],['st_ready',1,1]]);
  const m=build(p),{scene:s}=F.draw(m,p);
  const clk=s.edges.find(e=>e.type==='clock'),stream=s.edges.find(e=>!e.io);
  assert.equal(clk.width,1);assert.equal(clk.members.length,1);
  assert.ok(s.edges.some(e=>e.label==='in_data*'&&e.width===64));
  assert.equal(stream.label,'st');assert.equal(stream.width,64);
  assert.equal(stream.members.length,3);assert.ok(stream.forward&&stream.reverse);
  assert.equal(s.count,m.edges.length);assert.equal(s.total,m.edges.length);
});
test('six banks of parallel channels retain all 42 interfaces with 30 routed inter-block contacts',()=>{
  const p=dense(6,6);
  for(const pin of p.modules[0].ports)pin.group='Port '+pin.name.slice(-1)+' ctrl';
  for(const n of p.nets)if(n.direction!=='wire')n.group='Pins';
  const m=build(p),{scene:s}=F.draw(m,p);
  assert.equal(s.count,42);assert.equal(s.routes.length,30);
  assert.deepEqual(s.warnings,[]);assert.deepEqual(s.references,[]);
  for(const {parts} of s.routes)for(const line of parts)assert.equal(line.width*line.height,0);
});
test('a narrow manual channel yields two inspectable direction labels, while overlapping blocks remain flagged',()=>{
  const p=pair('Memory',axi),m=build(p);
  const layout=Object.fromEntries(m.nodes.map((n,i)=>[n.key,{x:150,y:140+i*316,height:300}]));
  const before=JSON.stringify(layout),{svg,scene:s}=F.draw(m,p,{layout,interactive:true});
  assert.equal(s.references.length,1);assert.equal(s.routes.length,0);
  assert.deepEqual(s.warnings,[]);assert.equal(JSON.stringify(layout),before);
  assert.equal(svg.match(/>L01 ↔ Memory  256b</g).length,2);
  assert.equal(svg.match(/data-arch-edge=/g).length,2);
  layout[m.nodes[0].key].y=layout[m.nodes[1].key].y;
  const failed=F.draw(m,p,{layout}).scene;
  assert.ok(failed.warnings.some(w=>w.code==='BLOCK_OVERLAP'));
  assert.ok(failed.warnings.some(w=>w.key===s.references[0].edge.key));
});

