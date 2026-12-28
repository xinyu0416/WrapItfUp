const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../src/workflow-r119'),S=require('../src/connection-review'),fixture=require('./fixtures/dense-top.cjs');
function empty(){
 const p=fixture(2,3);p.connections=[];p.nets=[];return p;
}
const paste=(p,s,directions)=>R.pastedConnections(p,s,{create:true,directions});
test('new wire is opt-in, preserves ranges, excludes Top and expression names',()=>{
 const p=empty(),pin={instance:'u0',port:p.modules[0].ports[0]};
 p.parameters=[{name:'WIDTH',value:'8'}];pin.port.range='[0:7]';
 assert.equal(R.newWire(p,'stream_data',pin).range,'[0:7]');
 for(const name of ['WIDTH','u_cell_p0','wire','bad name','foo[1]',"8'hFF"])assert.equal(R.newWire(p,name,pin),null);
 assert.equal(R.similarName([{name:'stream_data'}],'stream_dtaa'),'stream_data');
 assert.equal(p.nets.length,0);
 assert.ok(R.pastedConnections(p,'u_cell_p0.in_p0\tstream_data').errors.length);
 pin.port.range='[UNRESOLVED:0]';assert.throws(()=>R.newWire(p,'stream_data',pin));
});
test('paste prepares an atomic candidate, one net per name, before state stays untouched',()=>{
 const p=empty(),original=JSON.stringify(p);
 const text='u_cell_p0.out_p0\tbus\nu_cell_p1.in_p0\tbus\nu_cell_p0.in_p1\tdata_in\nu_cell_p1.out_p2\tdata_out';
 const plan=paste(p,text);
 assert.deepEqual(plan.errors,[]);assert.equal(plan.changes.length,4);
 assert.deepEqual(plan.nets.map(n=>[n.name,n.range,n.direction]),[['bus','[7:0]','wire'],['data_in','[7:0]','input'],['data_out','[7:0]','output']]);
 assert.equal(original,JSON.stringify(p));
 assert.ok(paste(p,text,new Map([['data_in','wire']])).errors.length);
 assert.equal(paste(p,text,new Map([['data_out','wire']])).nets.at(-1).direction,'wire');
 const repeat=paste(plan.project,text);assert.deepEqual(repeat.nets,[]);assert.deepEqual(repeat.errors,[]);
});
test('paste rejects incompatible ranges, signs, duplicate drivers, guessed expressions and malformed rows',()=>{
 const p=empty(),pair='u_cell_p0.out_p0\tbus\nu_cell_p1.in_p0\tbus';
 for(const txt of ['u_cell_p0.in_p0\tdata[7:0]',pair+'\nu_cell_p1.out_p0\tbus',pair+'\nu_cell_p0.out_p0\tdata',pair+'\ninvalid',pair+'\nu_cell_p0.in_p1\tbus[2:0]']){
  assert.ok(paste(p,txt).errors.length,txt);
 }
 const port=p.modules[0].ports[0];port.range='[0:7]';assert.ok(paste(p,pair).errors.length);
 port.range='[7:0]';port.signed=true;assert.ok(paste(p,pair).errors.length);
 port.signed=false;port.range='[NO_PARAM:0]';assert.ok(paste(p,pair).errors.length);
 assert.deepEqual(p.nets,[]);assert.deepEqual(p.connections,[]);
});
function exactFixture(){
 const p=fixture(2,1);p.nets=[];p.connections=[];
 p.modules=['Source','Sink'].map((name,j)=>({...p.modules[0],id:name,name,ports:['payload','valid','rst_n','status','data_p0'].map((s,i)=>({id:name+i,name:j&&i===4?'data_0':s,direction:j?'input':'output',range:i===0?'[7:0]':'',signed:false})).filter(q=>j||q.name!=='status')}));
 p.instances.forEach((v,i)=>{v.name='u_'+p.modules[i].name;v.module=p.modules[i].name});
 p.nets.push({name:'status',direction:'input',id:'status',range:'',signed:false,group:'',comment:''});
 return p;
}
test('same-name bulk choice keeps manually reviewed candidates separate',()=>{
 const p=exactFixture(),plan=S.suggestions(p),quick=S.exactMatches(p,plan);
 assert.deepEqual(quick.map(r=>r.pin.port),['payload','valid','status']);
 const result=S.apply(p,quick.map(r=>r.candidates[0].id));
 assert.equal(result.nets.length,2);assert.equal(result.changes.length,5);assert.equal(p.connections.length,0);
 p.instances.push({...p.instances[0],id:'duplicate',name:'u_also_drives'});
 assert.deepEqual(S.exactMatches(p,S.suggestions(p)).map(r=>r.pin.port),['status']);
});
