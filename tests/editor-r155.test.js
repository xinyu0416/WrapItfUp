'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const Demo=require('../src/hierarchy-demo'), T=require('../src/trace-path');
const C=require('../src/assembly-core'), M=require('../src/pair-wiring');
const W=require('../src/workbook'), A=require('../src/page-atlas');

test('trace follows one occurrence down and up the shared hierarchy',()=>{
 const p=Demo.create(),initial=JSON.stringify(p);
 for(let i=0;i<4;i++){
  const path=['p'+i,'u_ctrl','u_slot'],name='normal_'+i;
  const down=T.trace(p,[],name),up=T.trace(p,path,'normal');
  for(const r of [up,down]){
   assert.deepEqual(r.rows.map(x=>x.path),[[],path.slice(0,1),path.slice(0,2),path]);
   assert.deepEqual(r.rows[0].nets.map(n=>n.name),[name]);
   assert.deepEqual(r.terminals.map(t=>[t.path,t.label,t.pin]),[[path,'u_select','a']]);
   assert.deepEqual(r.warnings,[]);
  }
 }
 assert.equal(JSON.stringify(p),initial);
});

test('an internal index reaches one driver and one receiver, without crossing a leaf',()=>{
 const r=T.trace(Demo.create(),['p2'],'index');
 assert.deepEqual(r.terminals.map(t=>[t.label,t.pin,t.direction]).sort(),
   [['u_pick','index','input'],['u_select','y','output']]);
 assert.ok(r.rows.every(x=>x.path[0]==='p2'));
 const panel=T.panel(r,['p2']);
 assert.ok(panel.buttons.some(x=>x.path.join('/')==='p2/u_ctrl/u_slot'&&x.pin==='y'));
});

function sliceFixture(){
 const p=C.newProject();
 p.nets=['a','b','bus','alt'].map(name=>({id:name,name,direction:'wire',range:name==='bus'?'[7:0]':'[3:0]'}));
 p.assigns=[{id:'a1',target:'bus',expr:'{a,b}'},{id:'a2',target:'alt',expr:'~a'}];
 p.modules=[{id:'leaf',name:'leaf',parameters:[],ports:[{id:'x',name:'x',direction:'input',range:'[3:0]'}]}];
 for(const [name,expr] of [['hi','bus[7:4]'],['lo','bus[3:0]'],['logic','alt']]){
  p.instances.push({id:name,name,module:'leaf',parameters:{}});
  p.connections.push({id:name+'_x',instance:name,port:'x',expr});
 }
 return p;
}

test('part select, concat and operators do not produce spurious peers',()=>{
 const p=sliceFixture(),a=T.trace(p,[],'a'),b=T.trace(p,[],'b');
 assert.deepEqual(a.terminals.map(t=>t.label),['hi']);
 assert.deepEqual(b.terminals.map(t=>t.label),['lo']);
 assert.equal(a.rows[0].nets.find(n=>n.name==='bus').bits,'[7:4]');
 assert.ok(a.warnings.some(x=>x.includes('~a')));
 assert.equal(b.warnings.length,0);
 assert.deepEqual(T.trace(p,[],'bus').terminals.map(t=>t.label).sort(),['hi','lo']);
});

test('sized constants, repeated concatenation and ascending slices',()=>{
 const p=sliceFixture();
 p.assigns=[{target:'bus',expr:"{4'd0,a}"}];
 assert.deepEqual(T.trace(p,[],'a').terminals.map(t=>t.label),['lo']);
 p.assigns[0].expr='{2{a}}';
 assert.deepEqual(T.trace(p,[],'a').terminals.map(t=>t.label).sort(),['hi','lo']);
 p.nets[2].range='[0:7]'; p.assigns[0].expr='{a,b}';
 p.connections[0].expr='bus[0:3]';p.connections[1].expr='bus[4:7]';
 assert.deepEqual(T.trace(p,[],'a').terminals.map(t=>t.label),['hi']);
 assert.deepEqual(T.trace(p,[],'b').terminals.map(t=>t.label),['lo']);
});

test('local pin projection retains all shared nets, supports swap and shows all for a new pair',()=>{
 const p=Demo.create(),before=JSON.stringify(p),pair=M.create(p);
 for(const [a,b] of [[M.TOP,'p0'],['p0',M.TOP]]){
  const both=pair.between(a,b),view=M.localPins(both);
  assert.deepEqual([both.links.length,view.left.length,view.right.length,view.hidden],[5,5,5,15]);
  const keys=new Set([...view.left,...view.right].map(x=>x.key));
  for(const link of both.links)assert.ok(keys.has(link.from.key)&&keys.has(link.to.key));
 }
 const idle=M.localPins(pair.between('p1','p3'));
 assert.deepEqual([idle.left.length,idle.right.length,idle.hidden],[5,5,0]);
 assert.equal(JSON.stringify(p),before);
});

test('Visio book resolves each child link and up-link per occurrence and preserves the original workbook',()=>{
 const p=Demo.create(),before=JSON.stringify(p),pages=A.plan(p),out=A.build(p);
 assert.deepEqual([out.pages,out.drawings],[13,4]);
 assert.equal(new Set(pages.map(x=>x.caption)).size,13);
 const parts=out.vbs.split("' WIU_PAGE ").slice(1);
 assert.equal(parts.length,pages.length);
 for(const r of pages){
  const s=parts[r.index].split('Sub Jump(')[0];
  assert.ok(s.startsWith(r.index+' '+r.caption+'\r\nSet page = book('+r.index+')'));
  const targets=[...s.matchAll(/Call Jump\(page\.Shapes\.ItemU\("WIU_\d+"\), (\d+)\)/g)].map(m=>Number(m[1]));
  assert.deepEqual([...new Set(targets)],r.children);
  if(r.parent!==null){
   assert.ok(s.includes('"↑ 上一層", '+r.parent+')'));
   assert.deepEqual(pages[r.parent].path,r.path.slice(0,-1));
   if(r.parent!==0)assert.ok(s.includes('"Top", 0)'));
  }
 }
 const data=[...out.vbs.matchAll(/WRAPPINUP_STATE_CHUNK:([a-zA-Z0-9+/=]+)/g)].map(x=>x[1]).join('');
 const restored=W.read(JSON.parse(Buffer.from(data,'base64').toString('utf8')));
 assert.deepEqual(A.plan(restored.project).map(x=>x.names),pages.map(x=>x.names));
 assert.equal(JSON.stringify(p),before);
});

test('Visio body geometry stays below the navigation strip, including repeated definitions',()=>{
 const p=Demo.create(),v=A.build(p).vbs,parts=v.split("' WIU_PAGE ").slice(1);
 for(const r of A.plan(p)){
  const block=parts[r.index],strip=Number(block.match(/Call Banner\(0.3, ([.\d]+),/)[1]);
  const body=v.split('Sub Sheet'+r.drawing+'Part0()')[1].split('End Sub')[0];
  const height=Number(body.match(/PageHeight"\).FormulaU = "([.\d]+) in/)[1]);
  const top=Number(body.match(/phase = "Draw top-boundary [^\n]+\nSet shp = page.DrawRectangle\([^)]*, ([.\d]+)\)/)[1]);
  assert.ok(strip>top&&strip+1.52<height);
 }
});
