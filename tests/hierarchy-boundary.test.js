'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const H=require('../src/hierarchy'),P=require('../src/drawing-pages170'),V=require('../src/visio-scene170');
const D=require('../src/group-diagram'),N=require('../src/net-review-r132');
const demo=require('../src/hierarchy-demo');

// The real child interface contains both Data input and Data output on u_pick.
// The Select input joins two bits-wide ports at u_ctrl, beside a separate
// internal Select connection. Pin names and directions supply the oracle.
const ends=[
  ['word_in','input','u_pick','Data',32],
  ['mode','input','u_ctrl','Data',1],
  ['alternate,normal','input','u_ctrl','Select',2],
  ['byte_out','output','u_pick','Data',8]
];
const pinNames=edge=>edge.members.map(m=>(m.from.top?m.from:m.to).pin).sort().join(',');
const geometry=r=>[r.edge.key,r.points.map(q=>[q.x,q.y])];
const close=(a,b)=>assert.ok(Math.abs(a-b)<0.1,a+' versus '+b);

for(const layer of ['path','all'])test('child '+layer+' routes every Top pin to its actual block and side in SVG and Visio',()=>{
  const tree=demo.create(),child=H.view(tree,['p0']),before=JSON.stringify(child);
  const options={layer,scope:'quad_bytes / p0'};
  const model=D.model(child,N.index(child));
  const live=P.render(child,model,{...options,interactive:true}).out;
  const {svg,scene:s}=P.checked(child,options);
  assert.doesNotMatch(live.svg+svg,/TOP (?:IN|OUT)\b/);
  assert.match(live.svg,/data-arch-port=/);
  assert.doesNotMatch(svg,/data-arch-/);
  assert.equal(s.free,false);
  assert.equal(s.routes.length,1);
  assert.equal(s.routes[0].edge.members[0].net,'index');
  assert.deepEqual(s.warnings,[]);
  assert.deepEqual(D.coverage(model,s).problems,[]);
  assert.equal(s.boundaryRoutes.length,ends.length);
  assert.deepEqual(live.scene.boundaryRoutes.map(geometry),s.boundaryRoutes.map(geometry));
  assert.deepEqual(s.boundaryRoutes.map(r=>r.edge.key).sort(),s.edges.filter(e=>e.io&&!e.pinKey).map(e=>e.key).sort());
  const page=V.parse(svg),frame=page.shapes.find(t=>t.role==='frame');
  const external=page.connectors.filter(w=>w.from===frame.id);
  assert.equal(external.length,ends.length);
  const {x,y}=s.viewBox;
  for(const [pins,direction,instance,group,width] of ends){
    const route=s.boundaryRoutes.find(r=>pinNames(r.edge)===pins);
    assert.ok(route,pins);
    const {edge,points}=route;
    assert.equal(edge.label,group);
    assert.equal(edge.width,width);
    const node=s.nodes.find(n=>n.instanceId===instance);
    assert.ok(node,instance);
    const input=direction==='input';
    assert.ok(edge.members.every(m=>(m.from.top?m.from:m.to).direction===direction));
    assert.ok(s.ports.some(t=>t.direction===(input?'IN':'OUT')&&t.bundleKeys.includes(edge.key)));
    const start=points[0],end=points.at(-1);
    close(start.x-x,frame.x+(input?0:frame.width));
    assert.ok(end.x===node.x||end.x===node.x+node.width||end.y===node.y||end.y===node.y+node.height);
    assert.ok(end.x>=node.x&&end.x<=node.x+node.width&&end.y>=node.y&&end.y<=node.y+node.height);
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i];
      assert.ok(a.x===b.x||a.y===b.y,pins+' must follow a rectilinear route');
      for(const t of s.nodes){
        const crosses=Math.min(a.x,b.x)<t.x+t.width&&Math.max(a.x,b.x)>t.x&&
          Math.min(a.y,b.y)<t.y+t.height&&Math.max(a.y,b.y)>t.y;
        assert.ok(!crosses,pins+' runs through '+t.name);
      }
    }
    const link=external.find(w=>Math.abs(w.points[0].x-start.x+x)<0.1&&Math.abs(w.points[0].y-start.y+y)<0.1);
    assert.ok(link,pins);
    assert.deepEqual([link.startArrow,link.endArrow],[!input,input]);
    const target=page.shapes.find(shape=>shape.id===link.to);
    assert.equal(target.type,'block');close(target.x,node.x-x);close(target.y,node.y-y);
    assert.equal(link.text.trim().replace(/\s+/g,' '),group+' '+width+'b');
    assert.equal(link.points.length,points.length);
    points.forEach((pt,i)=>{close(link.points[i].x,pt.x-x);close(link.points[i].y,pt.y-y)});
  }
  assert.equal(JSON.stringify(child),before);
});
