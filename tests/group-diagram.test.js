'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fixture=require('./fixtures/dense-top.cjs'), review=require('../src/net-review-r132'), diagram=require('../src/group-diagram');
const build=p=>diagram.model(p,review.index(p));
function grouped(){
  const p=fixture(3,4);
  for(const pin of p.modules[0].ports)pin.group=pin.name.endsWith('3')?'':'Bus';
  for(const net of p.nets)if(net.direction!=='wire')net.group='Pins';
  return p;
}
test('group view keeps opposite sides distinct, while the instance map merges reverse traffic and ungrouped nets',()=>{
  const p=grouped();
  p.connections.find(c=>c.instance==='u0'&&c.port==='in_p1').expr='link_2_p1';
  p.connections.find(c=>c.instance==='u2'&&c.port==='in_p0').expr='link_1_p0';
  const original=JSON.stringify(p),m=build(p);
  const pair=(edges,one,two)=>edges.filter(e=>[e.a.instance,e.b.instance].sort().join('|')===[one,two].sort().join('|'));
  const paths=pair(m.edges,'u_cell_p0','u_cell_p1');
  assert.equal(paths.length,3);
  const e=paths.find(e=>e.nets.has('link_1_p0'));
  const back=paths.find(e=>e.nets.has('link_2_p1'));
  const extra=paths.find(e=>e.nets.has('link_1_p3'));
  assert.deepEqual(e.nets,new Set(['link_1_p0','link_1_p1','link_1_p2']));
  assert.ok(e.forward&&!e.reverse);
  assert.equal(e.a.name,back.b.name);assert.notEqual(e.a.side,back.b.side);assert.notEqual(e.a.key,back.b.key);
  assert.ok(extra.a.unnamed&&extra.b.unnamed);
  assert.deepEqual(pair(m.edges,'u_cell_p0','u_cell_p2')[0].nets,new Set(['link_1_p0']));
  const map=diagram.blockMap(m,new Set());
  const merged=pair(map.scene.edges,'u_cell_p0','u_cell_p1');
  assert.equal(merged.length,1);
  assert.ok(merged[0].forward&&merged[0].reverse);
  assert.deepEqual(merged[0].nets,new Set(['link_1_p0','link_1_p1','link_1_p2','link_1_p3','link_2_p1']));
  assert.equal(merged[0].groups.size,3);
  const reverse=merged[0].members.find(m=>m.net==='link_2_p1');
  assert.deepEqual([reverse.from.key,reverse.to.key],['u1::out_p1','u0::in_p1']);
  assert.match(map.svg,/個方塊<\/text>/);
  assert.match(map.svg,/u_cell_p0 ↔ u_cell_p1 · 5 條線/);
  const hide=new Set(m.groups.filter(g=>g.key!==e.a.key&&g.key!==e.b.key).map(g=>g.key));
  const selected=diagram.draw(m,hide);
  assert.equal(selected.count,1);assert.match(selected.svg,/u_cell_p0 \/ Bus → u_cell_p1 \/ Bus · 3 條線/);
  assert.doesNotMatch(selected.svg,/<title>[^<]*u_cell_p2/);
  assert.deepEqual(diagram.blockMap(m,hide).scene.edges[0].nets,e.nets);
  hide.add(e.a.key);assert.equal(diagram.draw(m,hide).count,0);assert.equal(JSON.stringify(p),original);
});
test('focused map retains the direct neighbor and Top pins without pulling in the next stage',()=>{
  const m=build(grouped()),focus=m.nodes.find(n=>n.instanceId==='u0').key;
  const local=diagram.blockMap(m,new Set(),focus);
  assert.deepEqual(local.scene.nodes.map(n=>n.instanceId),['u0','u1']);
  assert.equal(local.count,2);
  assert.ok(local.scene.edges.every(e=>[e.a.owner,e.b.owner].includes(focus)));
  assert.ok(local.scene.edges.some(e=>e.nets.has('link_0_p3')));
  assert.doesNotMatch(local.svg,/u_cell_p2/);
  assert.equal(diagram.blockMap(m,new Set()).scene.nodes.length,3);
});
test('two inout pins have both endpoint directions and one distinct net, without self edges',()=>{
  const p=fixture(2,1);
  for(const pin of p.modules[0].ports)pin.direction='inout';
  const m=build(p);
  for(const view of [m,diagram.blockMap(m,new Set()).scene]){
    const edges=view.edges.filter(e=>e.nets.has('link_1_p0'));
    assert.equal(edges.length,1);
    const [edge]=edges;
    assert.ok(edge.forward&&edge.reverse);assert.equal(edge.nets.size,1);
    assert.deepEqual(edge.members.map(m=>[m.from.key,m.to.key]).sort(),
      [['u0::out_p0','u1::in_p0'],['u1::in_p0','u0::out_p0']]);
  }
});
test('slice overlap, straight aliases, logic assigns, and constants are distinguished',()=>{
  const p=grouped();const conn=(i,name)=>p.connections.find(c=>c.instance===i&&c.port===name);
  conn('u0','out_p0').expr='link_1_p0[3:0]';conn('u1','in_p0').expr='link_1_p0[7:4]';
  const net=(a,b)=>build(p).edges.some(e=>[e.a.instance,e.b.instance].includes('u_cell_p1')&&e.nets.has(a)&&(!b||[e.a.instance,e.b.instance].includes(b)));
  assert.equal(net('link_1_p0','u_cell_p0'),false);
  p.nets.push({id:'alias',name:'alias',direction:'wire',range:'[7:0]'});p.assigns.push({id:'a',target:'alias',expr:'link_1_p1'});conn('u1','in_p1').expr='alias';assert.ok(net('alias','u_cell_p0'));
  p.assigns[0].expr='~link_1_p1';assert.equal(net('alias','u_cell_p0'),false);conn('u1','in_p1').expr="8'h0";assert.equal(net('alias','u_cell_p0'),false);
});
test('ungrouped contacts stay connected by side and markup in labels is escaped',()=>{
  const p=fixture(1,1);p.nets[0].group='Source';
  const m=build(p),pin=m.edges.find(e=>e.nets.has('link_0_p0'));
  assert.equal(m.edges.length,2);
  assert.equal(pin.a.name,'Source');assert.equal(pin.b.name,'未分組');
  assert.deepEqual(m.groups.filter(g=>g.instance==='u_cell_p0'&&g.unnamed).map(g=>g.side).sort(),['left','right']);
  p.modules[0].ports[0].group='A<&B';const svg=diagram.draw(build(p)).svg;assert.match(svg,/A&lt;&amp;B/);assert.doesNotMatch(svg,/A<&B/);
});

test('an internal group loop uses distinct pins, and disjoint selections remain independent',()=>{
  const p=grouped();
  const bind=(instance,port,expr)=>{p.connections.find(c=>c.instance===instance&&c.port===port).expr=expr;};
  bind('u0','in_p0','link_1_p0');
  const across=build(p).edges.find(e=>e.a.owner===e.b.owner);
  assert.ok(across.nets.has('link_1_p0'));assert.notEqual(across.a.key,across.b.key);
  // A shared label alone no longer makes a loop. Put both contacts in the same physical group.
  const d=require('../src/workbook').makeDiagram(p,'cell');
  const input=d.signals.left.shift();input.groupId=d.signals.right[0].groupId;d.signals.right.push(input);
  p.workbook.diagrams.cell=d;
  const loop=build(p).edges.find(e=>e.a===e.b);
  assert.ok(loop?.nets.has('link_1_p0'));assert.ok(loop.forward&&!loop.reverse);
  assert.deepEqual(loop.members.map(m=>[m.from.key,m.to.key]),[['u0::out_p0','u0::in_p0']]);
  bind('u0','out_p1','{link_1_p1[7:6],link_1_p1[1:0]}');
  const included=()=>build(p).edges.some(e=>e.a!==e.b&&e.nets.has('link_1_p1'));
  bind('u1','in_p1','link_1_p1[6]');assert.ok(included());
  bind('u1','in_p1','link_1_p1[0]');assert.ok(included());
  for (const expr of ['link_1_p1[4]', 'link_1_p1[10]']) {
    bind('u1','in_p1',expr);assert.equal(included(),false);
  }
  bind('u1','in_p1','~link_1_p1');
  const links=build(p).edges.filter(e=>e.a!==e.b&&e.nets.has('link_1_p1'));
  assert.ok(links.length&&links.every(e=>e.logic&&e.expression==='~link_1_p1'));
});

test('group panel exports only selected interfaces and keeps all edits in display state',async()=>{
  const panel=require('../src/group-diagram-ui');
  const p=grouped(), before=JSON.stringify(p), listeners={}, downloads=[];
  let view=p;
  const ui=panel.create({querySelector:()=>null,addEventListener:(type,fn)=>{listeners[type]=fn;}},{
    getProject:()=>view,getIndex:()=>review.index(view),filename:()=>p.top,
    commit:groupDiagram=>{view={...p,workbook:{...p.workbook,groupDiagram}};},
    download:(...args)=>downloads.push(args)
  });
  assert.match(ui.render(),/顯示的分組/);
  assert.match(ui.render(),/展開全部介面/);
  listeners.click({preventDefault(){},target:{closest:()=>({dataset:{archAction:'toggle-map'}})}});
  ui.selectAll(false);
  const empty=ui.render();
  assert.match(empty,/0 組介面/);
  // All formats live in the common export menu. It must still reflect
  // whether the current drawing can actually be copied.
  const workspace=require('../src/workspace-ui');
  function copyControl(){
    const menu=workspace.header({working:true,design:true,tab:'groupGraph',empty:!ui.canCopy()});
    const controls=menu.match(/<button\b[^>]*data-output="copy"[^>]*>/g);
    assert.equal(controls?.length,1);
    assert.match(controls[0],/data-action="view-output"/);
    return controls[0];
  }
  assert.doesNotMatch(empty,/data-arch-action="(?:svg|png|copy)"/);
  assert.equal(ui.canCopy(),false);
  assert.match(copyControl(),/\bdisabled\b/);
  for(const format of ['svg','png'])await ui.exportPicture(format);
  assert.equal(downloads.length,0);
  const e=build(p).edges.find(e=>e.a.instance==='u_cell_p0'&&e.b.instance==='u_cell_p1');
  const choose=key=>listeners.change({target:{hasAttribute:name=>name==='data-arch-visible',dataset:{archVisible:key},checked:true}});
  choose(e.a.key);assert.match(ui.render(),/0 組介面/);
  choose(e.b.key);
  const preview=ui.render();assert.match(preview,/1 組介面/);
  assert.doesNotMatch(preview,/data-arch-action="(?:svg|png|copy)"/);
  assert.equal(ui.canCopy(),true);
  assert.doesNotMatch(copyControl(),/\bdisabled\b/);
  await ui.exportPicture('svg');
  assert.equal(downloads.length,1);assert.equal(downloads[0][0],p.top+'-groups.svg');
  const svg=downloads[0][1];
  assert.equal(svg,diagram.draw(build(p),new Set(ui.getHidden())).svg);
  assert.match(svg,/u_cell_p0 \/ Bus → u_cell_p1 \/ Bus · 3 條線/);
  assert.doesNotMatch(svg,/data-arch-edge|<title>[^<]*u_cell_p2/);
  assert.equal(JSON.stringify(p),before);
});

test('removing a group on a saved sheet takes precedence over an old import label',()=>{
  const p=fixture(1,1);
  p.modules[0].ports[0].group='Imported';p.nets[0].group='Source';
  const W=require('../src/workbook'),d=W.makeDiagram(p,'cell');
  p.workbook.diagrams.cell=d;
  const input=()=>build(p).edges.find(e=>e.nets.has('link_0_p0')).b;
  assert.equal(input().name,'Imported');
  d.signals.left[0].groupId=null;
  assert.equal(input().name,'未分組');assert.ok(input().unnamed);
  assert.equal(p.modules[0].ports[0].group,'Imported');
  assert.doesNotMatch(diagram.draw(build(p)).svg,/Imported/);
});
