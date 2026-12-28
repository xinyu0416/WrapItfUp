'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const os=require('node:os'),path=require('node:path'),fs=require('node:fs');
const W=require('../src/workbook'),D=require('../src/group-diagram'),F=require('../src/architecture-flow');
const {storage,session}=require('../mcp/session'),N=require('../src/net-review-r132');
const dense=require('./fixtures/dense-top.cjs'),demo=require('../src/hierarchy-demo');
const main=JSON.stringify(['flow','','path',false,false]);
function layout(p,coords){
  const architecture=Object.fromEntries(p.instances.map((i,k)=>[JSON.stringify(['instance',i.id]),coords(k)]));
  p.workbook.groupDiagram={bundleLayouts:{[main]:{architecture}}};
  return architecture;
}
function open(t,p){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wiu-flow-'));
  const store=storage(dir),{call}=session(store);
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file='view.wiu.json',raw=W.envelope(p);
  fs.writeFileSync(path.join(store.dir('imports'),file),JSON.stringify(raw));
  const {revision}=call('wiu_project',{action:'open',file});
  const write=options=>call('wiu_export',{revision,format:'architecture_svg',...options});
  return {write,files:()=>fs.readdirSync(store.dir('exports')),project:W.read(raw).project};
}
test('default MCP export matches browser Top interfaces with saved geometry and group visibility',t=>{
  const p=dense(3,2);
  for(const pin of p.modules[0].ports)pin.group=pin.name.endsWith('1')?'Timing':'Payload';
  const group=D.model(p,N.index(p)).groups.find(g=>g.name==='Timing');
  layout(p,k=>({x:180+660*k,y:170,width:357}));
  p.workbook.groupDiagram.hiddenGroups=[group.key];
  const {write,project:q}=open(t,p),m=D.model(q,N.index(q));
  const expected=F.draw(m,q,{layer:'path',hide:new Set([group.key]),layout:q.workbook.groupDiagram.bundleLayouts[main].architecture});
  const result=write();
  assert.match(result.notes.join(' '),/hidden groups/);
  const svg=fs.readFileSync(result.location,'utf8');
  assert.equal(svg,expected.svg);assert.match(svg,/<rect x="180" y="170" width="357"/);
  assert.equal(fs.readFileSync(write({architectureMode:'flow'}).location,'utf8'),svg);
  assert.equal(fs.readFileSync(write({architectureMode:'legacy'}).location,'utf8'),D.architecture(q).svg);
  assert.throws(()=>write({format:'project',architectureMode:'flow'}),/only valid/);
});
test('no partial SVG is written on missing routes or overlapping boxes in either mode',t=>{
  const p=dense(3,2),overlap=layout(p,()=>({x:180,y:170}));
  p.workbook.groupDiagram.architecture=overlap;
  const {write,files}=open(t,p);
  assert.throws(()=>write(),/Block overlaps: [1-9].+Unrouted links: [1-9]/);
  assert.throws(()=>write({architectureMode:'legacy'}),/Block overlaps: [1-9]/);
  assert.deepEqual(files(),[]);
});
test('automatic Top row adjustments remain exportable and explicitly reported',t=>{
  const p=demo.create();layout(p,()=>({x:330,y:180}));
  const {write,files}=open(t,p);
  assert.match(write().notes.join(' '),/Top I\/O rows adjusted/);
  assert.equal(files().length,1);
});
test('fully filtered drawings produce an error and no output',t=>{
  const p=dense(3,2);
  p.workbook.groupDiagram={hiddenGroups:D.model(p,N.index(p)).groups.map(g=>g.key)};
  const {write,files}=open(t,p);
  assert.throws(()=>write(),/No visible architecture/);
  assert.deepEqual(files(),[]);
});
