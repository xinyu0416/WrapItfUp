'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/assembly-core'),W=require('../src/workbook'),X=require('../src/architecture-actions');
const D=require('../src/group-diagram'),N=require('../src/net-review-r132'),F=require('../src/architecture-flow');
const V=require('../src/visio-scene170'),P=require('../src/drawing-pages170');
const blocks=v=>v.shapes.filter(s=>s.type==='block');
const shape=(v,id)=>v.shapes.find(s=>s.id===id);
function parse(svg){
  const v=V.parse(svg);
  const ids=[...v.shapes,...v.connectors].map(s=>s.id);
  assert.equal(ids.length,new Set(ids).size);
  for(const link of v.connectors){
    assert.ok(link.points.length>=2);
    for(const endpoint of [link.from,link.to]){
      const s=shape(v,endpoint);
      assert.ok(s.type==='block'||['frame','pin'].includes(s.role));
    }
  }
  for(const item of v.shapes)if(item.owner)assert.equal(shape(v,item.owner).type,'block');
  return v;
}
test('Visio scene preserves Unicode labels, editable widths and block positions in page coordinates',()=>{
  const p=X.title(W.normalize(C.newProject()),'AI 加速器 v2').project;
  const a=X.add(p,'CPU <A&B>'),b=X.add(a.project,'系統匯流排'),c=X.add(b.project,'DDR Controller');
  const s=X.sketch(c.project,a.id,b.id,'irq'),q=X.sketch(s.project,b.id,c.id,'DDR 128b');
  const out=P.checked(q.project),v=parse(out.svg);
  assert.deepEqual([v.width,v.height],[out.width,out.height]);
  assert.equal(blocks(v).length,3);assert.equal(v.connectors.length,2);
  assert.ok(v.shapes.some(t=>t.text==='AI 加速器 v2'));
  assert.ok(!v.shapes.some(t=>t.text==='草圖'));
  for(const b of out.scene.nodes){
    const t=blocks(v).find(t=>t.text===b.title);
    assert.deepEqual([t.x,t.y],[b.x-out.scene.viewBox.x,b.y-out.scene.viewBox.y]);
  }
  const link=v.connectors.find(l=>l.text==='irq');
  assert.equal(shape(v,link.from).text,'CPU <A&B>');
  assert.equal(shape(v,link.to).text,'系統匯流排');
  assert.equal(link.dash,'');
  assert.equal(link.stroke,'#28599C');
  assert.equal(link.endArrow,true);
  assert.equal(link.startArrow,false);
  assert.ok(v.connectors.some(l=>l.text==='DDR\n128b'));
  assert.ok(!v.shapes.some(t=>['irq','DDR','128b'].includes(t.text)));
});
test('Visio scene pairs request and return paths with identical target IDs and opposite arrows',()=>{
  const p=require('./fixtures/dual-fabric.cjs')(),model=D.model(p,N.index(p));
  for(const layer of ['path','all']){
    const out=F.draw(model,p,{layer}),v=parse(out.svg);
    assert.equal(blocks(v).length,layer==='path'?9:14);
    assert.equal(v.connectors.length,2*out.scene.routes.length);
    for(let i=0;i<v.connectors.length;i+=2){
      const main=v.connectors[i],reply=v.connectors[i+1];
      assert.equal(reply.isReturn,true);assert.equal(reply.dash,'5 4');
      assert.deepEqual([reply.from,reply.to],[main.from,main.to]);
      assert.deepEqual([reply.startArrow,reply.endArrow],[main.endArrow,main.startArrow]);
      assert.notEqual(main.startArrow,main.endArrow);
      const widths=out.scene.routes[i/2].edge.widthInfo;
      assert.ok(widths.mixed&&widths.rows.some(row=>row.width===1));
      assert.equal(main.text.split('\n').at(-1),widths.text);
      assert.equal(reply.text,'');
    }
    if(layer==='all')assert.ok(v.shapes.some(t=>t.type==='text'&&t.owner));
  }
});
test('Visio scene keeps boundary pins and hierarchy Top wires glued to actual objects',()=>{
  const pin=X.top(W.normalize(C.newProject()),'clk'),node=X.add(pin.project,'core');
  const v=parse(P.checked(X.sketch(node.project,pin.id,node.id,'').project).svg);
  assert.equal(shape(v,v.connectors[0].from).role,'pin');
  assert.equal(shape(v,v.connectors[0].to).type,'block');
  const tree=require('../src/hierarchy-demo').create();
  const result=P.hierarchy(tree).map(page=>{
    const s=parse(page.svg);
    const boundary=s.connectors.filter(c=>shape(s,c.from).role==='frame');
    if(page.name==='port_path'){
      const internal=s.connectors.filter(c=>shape(s,c.from).type==='block');
      assert.equal(internal.length,1);
      assert.equal(internal[0].text,'Select\n2b');
      assert.equal(boundary.length,4);
      assert.equal(boundary.filter(c=>c.startArrow&&!c.endArrow).length,1);
      assert.equal(boundary.filter(c=>!c.startArrow&&c.endArrow).length,3);
    }else assert.equal(boundary.length,s.connectors.length);
    assert.ok(boundary.every(c=>shape(s,c.to).type==='block'));
    return [page.name,blocks(s).length,s.connectors.length];
  });
  assert.deepEqual(result,[['quad_bytes',4,12],['port_path',2,5],['read_ctrl',1,3],['command_slot',1,3]]);
});
test('Visio scene refuses external content, unsupported transforms and a path with missing anchors',()=>{
  const parse=part=>V.parse('<svg viewBox="0 0 80 50">'+part+'</svg>');
  for(const part of ['<image href="https://invalid.example"/>','<rect width="2" height="4" onload="x"/>',
    '<g transform="rotate(9)"></g>','<g><path data-group-wire="" d="M0 0L80 80" stroke="#000"/></g>']){
    assert.throws(()=>parse(part));
  }
});
