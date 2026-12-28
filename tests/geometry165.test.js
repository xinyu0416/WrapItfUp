'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const D=require('../src/group-diagram'),I=require('../src/net-review-r132'),F=require('../src/architecture-flow');
const fixture=require('./fixtures/dense-top.cjs');
const build=p=>D.model(p,I.index(p));
function isolated(count=4){
  const p=fixture(count,4);
  // Each block has independent Top input/output nets and no internal links.
  p.nets=[];
  for(const c of p.connections){
    c.expr='net_'+c.id;
    p.nets.push({id:c.expr,name:c.expr,range:'[7:0]',direction:c.port.startsWith('in')?'input':'output',signed:false});
  }
  for(const pin of p.modules[0].ports)pin.group=pin.name;
  return p;
}
function assertSeparate(nodes,rowsOnly=false){
  for(const [i,a] of nodes.entries())for(const b of nodes.slice(i+1)){
    const sameRow=a.y<b.y+b.height&&b.y<a.y+a.height;
    const sameColumn=a.x<b.x+b.width&&b.x<a.x+a.width;
    assert.ok(!sameRow||(!rowsOnly&&!sameColumn),a.name+' overlaps '+b.name);
  }
}
test('unequal automatic columns have distinct rows and retain pipeline routes through 32 blocks',()=>{
  for(let count=6;count<=32;count++){
    const p=fixture(count,8),m=build(p),s=F.draw(m,p,{system:true,expand:true}).scene;
    assert.equal(s.nodes.length,count);
    assertSeparate(s.nodes);
    assert.deepEqual(s.warnings,[],'unexpected routing issues for '+count+' blocks');
    assert.equal(s.routes.length,count-1);
  }
});
test('a Top-only drag across another row keeps the requested layout and uses a safe preview and export',()=>{
  const p=isolated(),m=build(p),original=JSON.stringify(p);
  const initial=F.draw(m,p,{system:true}).scene;
  assert.ok(initial.free);
  const [a,b]=initial.nodes;
  const x=b.x+b.width+80,y=b.y;
  const layout=Object.freeze({[a.key]:Object.freeze({x,y})});
  for(const interactive of [true,false]){
    const s=F.draw(m,p,{system:true,layout,interactive}).scene;
    assertSeparate(s.nodes,true);
    assert.equal(s.routes.length,0);
    assert.equal(s.count,m.edges.length);
    assert.equal(s.by.get(a.key).x,x);
    assert.equal(s.by.get(b.key).y,b.y);
    assert.notEqual(s.by.get(a.key).y,y);
    assert.ok(s.warnings.some(w=>w.code==='TOP_IO_ROW'&&w.requestedY===y&&w.node===a.key));
  }
  assert.equal(JSON.stringify(p),original);
  const freeY=Math.max(...initial.nodes.map(n=>n.y+n.height))+75;
  const moved=F.draw(m,p,{system:true,layout:{[a.key]:{x,y:freeY}}}).scene;
  assert.equal(moved.by.get(a.key).y,freeY);
  assert.deepEqual(moved.warnings,[]);
});
test('multiple saved Top placements and resized blocks receive deterministic separate lanes',()=>{
  const p=isolated(8),m=build(p),layout=Object.fromEntries(m.nodes.map((n,i)=>[n.key,{x:80+i*400,y:100,height:180+i*10}]));
  const view=()=>F.draw(m,p,{system:true,layout}).scene;
  const s=view();
  assertSeparate(s.nodes,true);
  assert.equal(s.warnings.filter(w=>w.code==='TOP_IO_ROW').length,7);
  assert.deepEqual(s.nodes.map(n=>n.y),view().nodes.map(n=>n.y));
  assert.ok(Object.values(layout).every(l=>l.y===100));
});
