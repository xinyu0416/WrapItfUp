'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../src/port-table'),C=require('../src/assembly-core'),W=require('../src/workbook');
const A=require('../src/assembly-actions');
const full={left:0,right:3,top:0,bottom:1};
function example(){
  const p=C.newProject();
  p.top='collector';
  p.modules=[{id:'rx',name:'lane',parameters:[],ports:[
    {id:'v',name:'rd_qv',direction:'input',range:'',group:'Response'},
    {id:'data',name:'rd_q',direction:'input',range:'[7:0]',group:'Response'},
    {id:'cmd',name:'rd_vld',direction:'input',range:'',group:'Command'}
  ]}];
  p.nets=[];p.instances=[];p.connections=[];
  for(let i=0;i<4;i++){
    const id='unit'+i;
    p.instances.push({id,name:id,module:'lane',parameters:{}});
    for(const port of p.modules[0].ports){
      const name='lane0'+i+'_s0_'+port.name;
      p.nets.push({name,id:name,direction:'input',range:port.range});
      if(i===0)p.connections.push({id:'src_'+port.id,instance:id,port:port.name,expr:name});
    }
  }
  const project=W.normalize(p);
  return {project,rows:P.rows(project,P.modules(project)[0])};
}
test('column order follows instances, response pins follow explicit group, singletons are hidden',()=>{
  const {rows,project}=example();
  assert.deepEqual(rows.map(r=>[r.name,r.group]),[['rd_qv','Response'],['rd_q','Response'],['rd_vld','Command']]);
  project.instances.reverse();
  assert.deepEqual(P.modules(project)[0].instances.map(i=>i.name),['unit3','unit2','unit1','unit0']);
  project.instances.length=1;assert.deepEqual(P.modules(project),[]);
});
test('explicit field preserves padding, later stage and existing connections, planning is read only',()=>{
  const {rows,project}=example(),before=JSON.stringify(project);
  const entries=P.fill(rows,full,0),plan=P.plan(project,entries);
  assert.equal(entries.length,6);assert.deepEqual(plan.errors,[]);
  assert.equal(plan.diff[5].after,'lane03_s0_rd_q');
  assert.equal(JSON.stringify(project),before);
  A.applyConnections(project,plan.changes);
  const next=P.rows(project,P.modules(project)[0]);
  assert.equal(P.plan(project,P.fill(next,full,0)).diff.length,0);
  assert.equal(P.copy(next,{...full,left:2}),'lane02_s0_rd_qv\tlane03_s0_rd_qv\nlane02_s0_rd_q\tlane03_s0_rd_q');
  assert.equal(project.connections.length,9);
});
test('only the chosen number changes and complex or mixed sources are rejected',()=>{
  const {rows}=example();
  assert.equal(P.fill(rows,full,1)[5].raw,'lane00_s3_rd_q');
  rows[1].cells[0].expr='other00_s0_rd_q';assert.throws(()=>P.fill(rows,full,0));
  for(const value of ['bus[15:8]',"8'd12",'a0 + b1','',null]){
    rows[0].cells[0].expr=value;assert.throws(()=>P.fill(rows,full,0));
  }
});
test('TSV accepts CRLF, ignores blanks and handles NC separately from UNSET',()=>{
  const {rows,project}=example();
  const entries=P.paste(rows,full,'UNSET\t\t\t\r\nNC\t\tlane02_s0_rd_q\t\r\n');
  assert.equal(entries.length,3);
  const plan=P.plan(project,entries);
  assert.deepEqual(plan.errors,[]);
  assert.deepEqual(plan.changes.map(c=>c.expr),[null,'','lane02_s0_rd_q']);
  A.applyConnections(project,plan.changes);
  const actual=P.rows(project,P.modules(project)[0]);
  assert.equal(P.copy(actual,{...full,right:0}),'UNSET\nNC');
  assert.equal(P.fill(actual,{...full,top:1}).every(e=>e.raw==='NC'),true);
});
test('paste cannot spill into hidden or unselected pins',()=>{
  const {rows}=example();
  assert.throws(()=>P.paste(rows,full,'a\tb'));
  assert.throws(()=>P.paste(rows,full,'a\tb\nc'));
  assert.throws(()=>P.paste(rows,{left:3,right:3,top:0,bottom:0},'a\tb'));
  assert.throws(()=>P.paste(rows.slice(0,1),{...full,bottom:0},'a\nb'));
});
test('failed validation blocks all writes even when adjacent cells are valid',()=>{
  const {rows,project}=example(),snapshot=JSON.stringify(project);
  for(const bad of ['missing_wire','lane02_s0_rd_q']){
    const plan=P.plan(project,P.paste(rows,{top:0,bottom:0,left:1,right:1},'lane01_s0_rd_qv\t'+bad));
    assert(plan.errors.length);assert.deepEqual(plan.changes,[]);
    assert.equal(JSON.stringify(project),snapshot);
  }
});
test('the 16-instance interface returns exactly the four deliberate swaps for approval',()=>{
  const project=require('../src/system-demo').create(),gold=C.exportVerilog(project);
  for(const [i,j,sig] of [[2,3,'awready'],[3,2,'awready'],[8,9,'arready'],[9,8,'arready']]){
    project.connections.find(c=>c.instance==='core'+i&&c.port==='m_axi_'+sig).expr='core'+j+'_'+sig;
  }
  assert.deepEqual(C.validate(project),[]);
  const mod=P.modules(project).find(m=>m.name==='core'),rows=P.rows(project,mod).filter(r=>r.group==='m_axi');
  const plan=P.plan(project,P.fill(rows,{left:0,right:15,top:0,bottom:rows.length-1},0));
  assert.equal(rows.length,39);assert.equal(plan.changes.length,4);
  A.applyConnections(project,plan.changes);
  assert.equal(C.exportVerilog(project),gold);
});
