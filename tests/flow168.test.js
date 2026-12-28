'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/assembly-core'),W=require('../src/workbook');
const I=require('../src/import-review-r118'),T=require('../src/rtl-top-import');
const N=require('../src/net-review-r132'),D=require('../src/group-diagram'),F=require('../src/architecture-flow');
const fabric=require('./fixtures/dual-fabric.cjs');
const model=p=>D.model(p,N.index(p));
const render=(p,layer='path')=>F.draw(model(p),p,{layer});
function restore(text,name='soc_top'){
  const plan=I.intake(W.normalize(C.newProject()),[{name:'soc.v',text,role:'rtl'}]);
  return T.restore(plan,name);
}
function declarations(source){
  return source.modules.map(m=>'module '+m.name+'('+m.ports.map(({direction,range,name})=>[direction,'wire',range,name].filter(Boolean).join(' ')).join(', ')+'); endmodule\n').join('');
}
function ungrouped(){
  const source=fabric();
  return restore(declarations(source)+C.exportVerilog(source),source.top);
}
test('restoring ungrouped Verilog keeps all 16 AXI and APB paths routable with no references',()=>{
  const p=ungrouped(),rtl=C.exportVerilog(p);
  const path=render(p),grouped=render(fabric()),all=render(p,'all');
  const wires=s=>s.scene.routes.map(r=>[r.edge.protocol,r.edge.width,r.edge.a.instance,r.edge.b.instance].join('/')).sort();
  assert.deepEqual(wires(path),wires(grouped));
  assert.equal(path.scene.nodes.length,9);
  assert.equal(path.scene.routes.length,16);
  assert.ok(path.scene.routes.every(r=>r.edge.type==='bus'&&r.edge.master&&r.edge.forward&&r.edge.reverse));
  assert.ok(Math.min(1180/path.width,746/path.height)>=.65);
  assert.equal(path.scene.references.length,0);assert.deepEqual(path.scene.warnings,[]);
  assert.match(path.svg,/未顯示：Clock \/ Reset \d+ 組、控制與狀態 \d+ 組/);
  assert.doesNotMatch(path.svg,/Interfaces \d+\/\d+/);
  const crg=all.scene.services.find(n=>n.name==='u_crg');
  assert.equal(crg.coords.length,13);
  assert.equal(new Set(crg.coords.map(t=>t.label)).size,13);
  assert.ok(crg.coords.every(t=>t.edge.members.length===2));
  assert.equal(all.scene.references.length,0);
  assert.deepEqual(D.coverage(model(p),all.scene),{total:434,shown:434,problems:[]});
  assert.equal(C.exportVerilog(p),rtl);
});
function example(names){
  const wires=names.map(([name,w,rev])=>({name,range:w>1?'['+(w-1)+':0]':'',rev:!!rev}));
  const definitions=['tx','rx'].map((name,i)=>'module '+name+'('+wires.map(w=>(w.rev===!!i?'output':'input')+' wire '+w.range+' '+w.name).join(', ')+'); endmodule');
  const pins=wires.map(w=>'.'+w.name+'('+w.name+')').join(', ');
  return restore(definitions.join('\n')+'\nmodule soc_top();\n'+wires.map(w=>'wire '+w.range+' '+w.name+';').join('\n')+'\ntx u_tx('+pins+'); rx u_rx('+pins+'); endmodule');
}
test('scalar status hints, unlabelled controls, bare valid/ready and AHB have independent roles',()=>{
  const p=example([['haddr',32],['htrans',2],['hreadyout',1,true],['hrdata',32,true],['valid',1],['ready',1,true],['data',64],['clear',1],['irq_npu_done',1],['npu0_err_async',1],['debug_status',4]]);
  const main=render(p),all=render(p,'all');
  const members=(scene,kind)=>scene.edges.filter(e=>e.type===kind).flatMap(e=>[...e.nets]).sort();
  assert.deepEqual(members(main.scene,'bus'),['haddr','hrdata','hreadyout','htrans']);
  assert.deepEqual(members(main.scene,'path'),['data','ready','valid']);
  assert.deepEqual(members(all.scene,'aux'),['clear','debug_status','irq_npu_done','npu0_err_async']);
  assert.equal(main.scene.edges.find(e=>e.protocol==='AHB').master,JSON.stringify(['instance',p.instances[0].id]));
  const simple=render(example([['busy',1],['test',1],['status',2]]));
  assert.equal(simple.scene.active,'all');assert.equal(simple.scene.edges.length,1);
  assert.equal(render(example([['interface_enable',1],['busy',1]])).scene.edges[0].label,'interface_enable');
});
test('logic dependencies remain in the primary view and timing group counts identify omitted signals',()=>{
  const p=restore('module src(input clk, output q); endmodule\nmodule dst(input clk,input rst_n); endmodule\n'+
    'module soc_top(input clk,input rst_n); wire irq; src u_sync(.clk(clk),.q(irq)); dst u_mid(.clk(clk),.rst_n(rst_n & irq)); endmodule');
  const out=render(p);
  assert.match(out.svg,/未顯示：Clock \/ Reset 2 組/);
  assert.ok(out.scene.edges.every(e=>e.logic));assert.deepEqual(out.scene.edges.map(e=>e.members[0].net).sort(),['irq','rst_n']);
});
function preview(text){
  const R=require('../src/partial-drawing');
  const plan=T.previewIntake(W.normalize(C.newProject()),[{name:'soc.v',text,role:'rtl'}]);
  const p=W.read(W.envelope(T.diagram(plan,'demo_cluster'))).project;
  const d=R.model(p);
  return R.decorate(d,F.draw(d,p,{layer:'path'}));
}
test('unknown definitions add one caption per block and never list individual bus pins',()=>{
  const view=preview(C.exportVerilog(fabric()));
  assert.equal((view.svg.match(/缺少定義/g)||[]).length,9);
  assert.match(view.svg,/推測/);assert.doesNotMatch(view.svg,/awaddr/);
  assert.equal(view.scene.routes.length,16);
  assert.ok(Math.min(1180/view.width,746/view.height)>=.65);
});
test('an always statement in a 14-instance fabric leaves primary block coordinates and routes unchanged',()=>{
  const source=fabric(),top=C.exportVerilog(source);
  const rtl=declarations(source)+top.replace(/endmodule\s*$/, 'reg en_q;\nalways @(posedge clk_npu0) en_q<=done0 & busy0;\nendmodule');
  const before=render(ungrouped()),after=preview(rtl);
  const coords=view=>view.scene.nodes.filter(n=>!n.behavior).map(n=>[n.name,n.x,n.y,n.width,n.height]);
  assert.deepEqual(coords(after),coords(before));
  assert.equal(after.scene.references.length,0);
  assert.equal(after.scene.routes.length,16);
  assert.match(after.svg,/en_q/);
});

function sketchBook(names=['uart_tx','width_conv','cpu']){
  const p=W.normalize(C.newProject());
  for(const name of names){
    p.modules.push({id:'m_'+name,name,parameters:[],ports:[],interfaceOnly:true,placeholder:true});
    p.instances.push({id:name,name,module:name,parameters:{}});
  }
  p.workbook.sketchLinks=[];
  return p;
}
test('sketch links are interactive SVG paths but never count as electrical connections',()=>{
  const p=sketchBook();
  p.workbook.sketchLinks=[
    {id:'first',from:'cpu',to:'width_conv',name:'AXI',width:256},
    {id:'second',from:'width_conv',to:'uart_tx',name:'tx<&>',width:1}
  ];
  const original=JSON.stringify(p),d=model(p);
  for(const layer of ['all','path']){
    const {scene,svg}=F.draw(d,p,{layer,interactive:true});
    assert.equal(scene.hasSketch,true);assert.equal(scene.sketchCount,2);
    assert.equal(scene.count,0);assert.equal(scene.total,0);
    assert.equal(scene.routes.length,2);assert.equal(scene.references.length,0);
    assert.deepEqual(scene.warnings,[]);
    assert.deepEqual(D.coverage(d,scene),{total:0,shown:0,problems:[]});
    for(const r of scene.routes){
      const e=r.edge;
      assert.equal(e.key,JSON.stringify(['sketch',e.sketch]));
      assert.equal(e.members.length,0);
      assert.ok(scene.by.get(e.a.owner).x<scene.by.get(e.b.owner).x);
      assert.ok(r.points[0].x<r.points.at(-1).x);
    }
    assert.match(svg,/data-arch-edge="\[&quot;sketch&quot;,&quot;first&quot;\]"/);
    assert.match(svg,/tx&lt;&amp;&gt;/);assert.match(svg,/256b/);
    assert.doesNotMatch(svg,/stroke-dasharray="16 7"/);
    assert.doesNotMatch(svg,/>草圖<\/text>/);
    assert.doesNotMatch(svg,/stroke-dasharray="(?:9 4 2 4|5 4)"|>(?:邏輯|回傳)<\/text>/);
    const exp=F.draw(d,p,{layer});
    assert.doesNotMatch(exp.svg,/data-arch-edge/);
    assert.deepEqual(exp.scene.viewBox,scene.viewBox);
    assert.deepEqual(exp.scene.routes,scene.routes);
  }
  assert.equal(JSON.stringify(p),original);
});
test('unattached Top pins and newly added blocks remain visible throughout sketch creation',()=>{
  const p=sketchBook([]);
  p.nets.push({id:'clk',direction:'input',range:'',name:'clk'});
  const initial=render(p);
  assert.match(initial.svg,/TOP IN/);assert.match(initial.svg,/clk/);
  assert.equal(initial.scene.nodes.length,0);assert.equal(initial.scene.ports.length,1);
  const book=sketchBook();
  book.nets.push(...p.nets);
  assert.equal(render(book).scene.nodes.length,3);
  assert.equal(render(book).scene.active,'path');
  book.workbook.sketchLinks.push({id:'link',from:'cpu',to:'width_conv',name:'control',width:1});
  const layer=render(book);
  assert.equal(layer.scene.nodes.length,3);
  assert.ok(layer.scene.nodes.some(n=>n.name==='uart_tx'));
  assert.equal(layer.scene.ports.length,1);
  assert.match(layer.svg,/clk/);
});
test('orphan Top pins retain range direction and fit their frame with or without other connections',()=>{
  const long='parameter_configuration_'.repeat(5)+'value';
  for(const p of [sketchBook([]),example([['sample',8]])]){
    for(const [name,range] of [['cfg_ASD','[15:0]'],[long,'[8:39]']]){
      p.nets.push({id:name,name,direction:'input',range});
    }
    for(const layer of ['path','all']){
      const out=render(p,layer);
      assert.match(out.svg,/cfg_ASD \[15:0\]/);
      assert.ok(out.svg.includes(long+' [8:39]'));
      assert.ok(out.scene.ports.every(t=>t.x+t.width<=out.width-36));
      assert.equal(out.scene.routes.length,p.instances.length?1:0);
      assert.deepEqual(out.scene.warnings,[]);
    }
  }
});
test('a collapsed project keeps sketch endpoints individually addressable without losing real path coverage',()=>{
  const p=require('./fixtures/dense-top.cjs')(36,1);
  p.workbook.sketchLinks=[{id:'link',from:'u32',to:'u34',name:'DMA',width:64}];
  const d=model(p),out=F.draw(d,p,{layer:'all'});
  assert.ok(out.scene.collapse);
  assert.ok(out.scene.hasSketch);
  const draft=out.scene.edges.find(e=>e.sketch==='link');
  for(const end of [draft.a,draft.b])assert.equal(out.scene.by.get(end.owner).group,false);
  assert.notEqual(draft.a.owner,draft.b.owner);
  const cover=D.coverage(d,out.scene);
  assert.deepEqual(cover.problems,[]);assert.equal(cover.total,cover.shown);
  const expanded=F.draw(d,p,{layer:'path',expand:true});
  assert.equal(expanded.scene.nodes.length,36);
  assert.equal(expanded.scene.sketchCount,1);
  assert.equal(expanded.scene.edges.length,d.edges.length+1);
});
test('automatic placement respects data direction in reverse file order and preserves saved coordinates',()=>{
  const p=restore('module src(output [31:0] q); endmodule\n'+
    'module cv(input [31:0] d, output [7:0] q); endmodule\n'+
    'module sink(input [7:0] d); endmodule\n'+
    'module soc_top(); wire [31:0] data; wire [7:0] byte_out;\n'+
    'sink uart_tx(.d(byte_out)); cv width_conv(.d(data),.q(byte_out)); src cpu(.q(data)); endmodule');
  const d=model(p);
  const scene=F.draw(d,p,{layer:'path'}).scene;
  const find=name=>scene.nodes.find(n=>n.name===name);
  assert.ok(find('cpu').x<find('width_conv').x&&find('width_conv').x<find('uart_tx').x);
  const saved={[find('cpu').key]:{x:100,y:350}};
  const manual=F.draw(d,p,{layer:'path',layout:saved}).scene;
  assert.equal(manual.by.get(find('cpu').key).x,100);
  assert.equal(manual.by.get(find('cpu').key).y,350);
  assert.deepEqual(manual.warnings,[]);
});
test('moving a block uses the height of paired contacts on the completed dual-bus view',()=>{
  const p=fabric();
  for(let i=0;i<4;i++){
    const name='irq_npu_done'+i;
    p.nets.push({name,id:name,range:'',signed:false,direction:'wire'});
    for(const [instance,direction] of [['npu'+i,'output'],['irq','input']]){
      const ip=p.modules.find(m=>m.name===instance);
      ip.ports.push({id:name,name,range:'',direction,group:'IRQ',signed:false});
      p.connections.push({id:'c'+p.connections.length,instance,port:name,expr:name});
    }
  }
  const d=model(p),initial=F.draw(d,p,{layer:'all'}).scene;
  const block=initial.nodes.find(n=>n.name==='u_npu1');
  assert.equal(initial.references.length,4);
  const layout={[block.key]:{x:block.x+23,y:block.y}};
  const moved=F.draw(d,p,{layer:'all',layout}).scene;
  assert.equal(moved.by.get(block.key).x,block.x+23);
  assert.equal(moved.by.get(block.key).y,block.y);
  assert.equal(moved.references.length,4);
  assert.equal(moved.routes.length,16);
  assert.deepEqual(moved.warnings,[]);
  assert.deepEqual(D.coverage(d,moved),{total:442,shown:442,problems:[]});
});

test('adding one empty block to fourteen instances preserves every existing primary bus',()=>{
  const p=W.normalize(ungrouped()),A=require('../src/architecture-actions');
  const before=render(p),after=render(A.add(p).project);
  assert.equal(after.scene.nodes.length,before.scene.nodes.length+1);
  assert.equal(after.scene.routes.length,before.scene.routes.length);
  assert.equal(after.scene.references.length,0);
  assert.deepEqual(after.scene.warnings,[]);
});
