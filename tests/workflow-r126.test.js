'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
const C=require('../src/assembly-core'),P=require('../src/assembly-parser'),A=require('../src/assembly-actions'),W=require('../src/workbook'),B=require('../src/assembly-bundle'),K=require('../src/assembly-company'),H=require('../src/history'),R=require('../src/workflow-r119'),S=require('../src/connection-review'),T=require('../src/delivery-transfer');
function five(){
 const p=C.newProject();p.top='ChannelTop';p.modules=[];p.instances=[];p.nets=[];p.connections=[];p.assigns=[];p.rtlSources=[];
 const sources=[['ChannelPort',"module ChannelPort #(parameter WIDTH=8)(input [WIDTH-1:0] req, output ready); assign ready=|req; endmodule\n"],['ChannelReg',"module ChannelReg(output [7:0] req_0, req_1, req_2, req_3, input ready_0, ready_1, ready_2, ready_3); assign req_0=8'd1; assign req_1=8'd2; assign req_2=8'd3; assign req_3=8'd4; endmodule\n"]];
 for(const [name,text] of sources){const parsed=P.parseRtl(text,{filename:name+'.v'});p.modules.push(...parsed.modules);p.rtlSources.push(...parsed.sources);}
 for(let n=0;n<4;n++)p.instances.push({id:'port'+n,name:'ChannelPort_inst'+n,module:'ChannelPort',parameters:{}});
 p.instances.push({id:'reg',name:'ChannelReg_inst',module:'ChannelReg',parameters:{}});return W.normalize(p);
}
function wiredFive(){const p=five(),plan=S.suggestions(p),ids=plan.rows.filter(r=>r.pin.direction==='input').map(r=>{assert.equal(r.candidates.filter(c=>c.kind==='internal').length,1,r.pin.instanceName+'.'+r.pin.port);return r.candidates.find(c=>c.kind==='internal').id;});return S.apply(p,ids).project;}
test('channel suggestions pair four instances with the matching distributor channel in both directions',()=>{const p=five(),before=JSON.stringify(p),q=wiredFive();assert.equal(JSON.stringify(p),before);assert.equal(q.instances.length,5);assert.equal(q.nets.length,8);assert.ok(q.nets.every(n=>n.direction==='wire'));assert.deepEqual(C.validate(q).filter(i=>i.severity==='error'),[]);for(let n=0;n<4;n++){const a=q.connections.find(c=>c.instance==='reg'&&c.port==='req_'+n),b=q.connections.find(c=>c.instance==='port'+n&&c.port==='req');assert.equal(a.expr,b.expr);}});
test('ambiguous drivers remain separate candidates and conflicting selections are rejected',()=>{const p=five();p.instances.push({...p.instances[4],id:'reg2',name:'another_reg'});const plan=S.suggestions(p),row=plan.rows.find(r=>r.pin.instance==='port0'&&r.pin.port==='req');assert.equal(row.candidates.length,2);assert.throws(()=>S.apply(p,row.candidates.map(o=>o.id)),/同一接腳/);assert.equal(p.connections.length,0);});
test('incompatible widths are excluded; exposing a Top port is explicitly labelled',()=>{const p=five();p.instances[0].parameters.WIDTH='16';const row=S.suggestions(p).rows.find(r=>r.pin.instance==='port0'&&r.pin.port==='req');assert.equal(row.candidates.some(c=>c.kind==='internal'),false);assert.equal(row.candidates[0].kind,'top');assert.equal(row.candidates[0].direction,'input');});
test('suggested nets retain signedness and do not reuse unsigned Top inputs',()=>{const p=five();p.modules.find(m=>m.name==='ChannelPort').ports.find(x=>x.name==='req').signed=true;for(const port of p.modules.find(m=>m.name==='ChannelReg').ports.filter(x=>x.name.startsWith('req_')))port.signed=true;p.nets.push({id:'top_req',name:'req',range:'[7:0]',direction:'input',signed:false});const row=S.suggestions(p).rows.find(r=>r.pin.instance==='port0'&&r.pin.port==='req');assert.equal(row.candidates.some(c=>c.kind==='existing'),false);const q=S.apply(p,[row.candidates.find(c=>c.kind==='internal').id]);assert.equal(q.nets[0].signed,true);assert.equal(q.options[0].net,q.nets[0].name);});
test('deleting two Top outputs removes 12 referencing assigns and orphanable Empty settings atomically',()=>{const p=wiredFive();for(const name of ['old_ready','old_error','old_ready_extra'])p.nets.push({id:name,name,direction:'output',range:'',signed:false});for(let i=0;i<12;i++)p.assigns.push({id:'a'+i,target:i%2?'old_error':'old_ready',expr:"1'b0"});p.bundleConfig={outputTies:[{port:'old_ready',expr:"1'b0"},{port:'old_error',expr:"1'b1"},{port:'old_ready_extra',expr:"1'b0"}]};const before=A.clone(p),plan=A.planRemoveNets(p,['old_ready','old_error']);assert.equal(plan.assigns.length,12);assert.equal(plan.ties.length,2);assert.deepEqual(p,before);A.removeNets(p,plan.ids);assert.equal(p.assigns.length,0);assert.deepEqual(p.bundleConfig.outputTies,[before.bundleConfig.outputTies[2]]);const patch=H.changes(before,p);assert.deepEqual(H.apply(p,{patch},true),before);assert.deepEqual(H.apply(before,{patch},false),p);assert.equal(B.validate(p).errors.length,0);});
test('deleted connection references become UNSET; identifier boundaries and comments are respected',()=>{const p=wiredFive(),net=p.nets[0];p.assigns=[{id:'extra',target:net.name+'_extra',expr:"1'b0 /* "+net.name+' */'}];const plan=A.planRemoveNets(p,[net.id]);assert.equal(plan.connections.length,2);assert.equal(plan.assigns.length,0);A.removeNets(p,[net.id]);assert.equal(A.pinRows(p).filter(r=>r.status==='unbound').length,2);assert.equal(p.connections.some(c=>c.expr===''),false);});
test('opaque references block a deletion before any mutation',()=>{const p=wiredFive(),before=A.clone(p);p.advanced='// realtek c_code user_expression';const snapshot=JSON.stringify(p);assert.throws(()=>A.removeNets(p,[p.nets[0].id]),/未解析/);assert.equal(JSON.stringify(p),snapshot);});
test('Empty validation retains missing outputs, including when all outputs were deleted',()=>{const p=wiredFive();p.bundleConfig={outputTies:[{port:'lost',expr:"1'b0"},{port:'also_lost',expr:"1'b1"}]};const v=B.validate(p);assert.deepEqual(v.errors.filter(i=>i.code==='STUB_OUTPUT').map(i=>i.port),['lost','also_lost']);assert.throws(()=>K.files(p),/lost/);p.bundleConfig.outputTies=[];assert.equal(B.validate(p).errors.length,0);assert.ok(K.files(p).length);});
test('Empty editor and work package share errors from both ASIC and FPGA profiles',()=>{const p=wiredFive();p.nets.push({id:'y',name:'y',range:'[7:0]',direction:'output'});p.assigns.push({id:'ay',target:'y',expr:"8'd0"});p.defineConfig={rows:[{name:'VALUE',value:"8'd0",enabled:true}]};Object.assign(p,require('../src/assembly-defines').plan(p,p.defineConfig,P).project);p.bundleConfig={outputTies:[{port:'y',expr:'`VALUE'}],profiles:[{name:'fpga',defineConfig:{rows:[{name:'FPGA',value:'',enabled:true},{name:'VALUE',value:'missing_signal',enabled:true}]}}]};assert.equal(B.validate(p).errors.length,0);const shared=K.emptyValidation(p);assert.ok(shared.errors.some(i=>i.port==='y'&&i.modes.includes('fpga')));try{K.files(p);assert.fail('Expected the same shared Empty error');}catch(e){assert.deepEqual(e.issues,shared.errors);}});
test('reassigned Empty settings retain their expression and reject duplicate destinations',()=>{const p=wiredFive();p.nets.push({id:'y',name:'y',range:'',direction:'output'});p.bundleConfig={outputTies:[{port:'y',expr:"1'b1"},{port:'y',expr:"1'b0"}]};assert.ok(B.validate(p).errors.some(i=>i.code==='STUB_DUPLICATE'));p.bundleConfig.outputTies.pop();assert.match(K.stub(p).configText,/assign y = 1'b1/);});
for(const amount of [9,27])test('one model transaction removes '+amount+' Top pins, assignments and ties',()=>{let p=wiredFive();for(let n=0;n<40;n++){p.nets.push({id:'p'+n,name:'flag_'+n,range:'',direction:'output',signed:false});p.assigns.push({id:'a'+n,target:'flag_'+n,expr:"1'b0"});}p.bundleConfig={outputTies:Array.from({length:40},(_,i)=>({port:'flag_'+i,expr:"1'b0"}))};p=W.normalize(p);const d=W.makeDiagram(p,'top'),ids=new Set(p.nets.filter(n=>n.direction==='output').slice(0,amount).map(n=>n.id));d.signals.right=d.signals.right.filter(r=>!ids.has(r.id));const ports=W.moduleOf(p,'top').ports.filter(r=>!ids.has(r.id));const start=performance.now(),result=W.applyDiagram(p,'top',d,{ports,parameters:[],issues:[]});assert.equal(result.removal.nets.length,amount);assert.equal(result.project.assigns.length,40-amount);assert.equal(result.project.bundleConfig.outputTies.length,40-amount);assert.ok(performance.now()-start<2000);assert.deepEqual(C.validate(result.project).filter(i=>i.severity==='error'),[]);});
test('adding 10 pins is one candidate project and preserves existing wiring',()=>{const p=wiredFive(),d=W.makeDiagram(p,'top'),ports=[];for(let n=0;n<10;n++){d.signals.left.push({id:'added'+n,name:'input_'+n,bits:'1',direction:'input'});ports.push({name:'input_'+n,range:'',direction:'input',signed:false});}const r=W.applyDiagram(p,'top',d,{ports,parameters:[],issues:[]});assert.equal(r.project.nets.filter(n=>n.direction==='input').length,10);assert.deepEqual(r.project.connections,p.connections);});
test('paste accepts Tab and unambiguous whitespace, preserves expressions and reports exact editable rows',()=>{const p=five();p.nets.push({id:'bus',name:'bus',range:'[7:0]',direction:'input'});const r=R.pastedConnections(p,"ChannelPort_inst0.req\tbus\nChannelPort_inst1.req  bus\nChannelPort_inst2.req  {bus[3:0], bus[3:0]}\nmissing.req\tbus");assert.equal(r.changes.length,3);assert.equal(r.rows[3].line,4);assert.match(r.rows[3].errors[0],/找不到/);assert.equal(r.errors.length,1);assert.equal(p.connections.length,0);});
test('paste consolidates malformed formats and identifies unknown signal names',()=>{const p=five(),r=R.pastedConnections(p,'bad\nbad2\nChannelPort_inst0.req\tmissing_bus');assert.equal(r.errors.filter(e=>/格式不完整/.test(e)).length,1);assert.match(r.rows[2].errors[0],/^找不到線名 missing_bus$/);});
test('independent instance overrides survive save/reload and both org and RTL exports',()=>{const p=five();p.instances[0].parameters.WIDTH='16';p.instances[1].parameters.WIDTH='32';for(const row of A.pinRows(p))p.connections.push({id:row.key.replace('::','_'),instance:row.instance,port:row.port.name,expr:row.port.direction==='input'?(row.instance==='port0'?"16'd0":row.instance==='port1'?"32'd0":row.instance.startsWith('port')?"8'd0":"1'b0") :''});const q=W.read(W.envelope(p)).project;assert.equal(q.instances[0].parameters.WIDTH,'16');assert.equal(q.instances[1].parameters.WIDTH,'32');assert.equal(C.instanceParameterRows(q,q.instances[2])[0].source,'default');assert.equal(C.instanceParameterRows(q,q.instances[0])[0].source,'override');assert.match(C.exportVerilog(q),/\.WIDTH\(16\)/);assert.match(C.exportVerilog(q),/\.WIDTH\(32\)/);assert.match(C.exportOrg(q),/16/);assert.match(C.exportOrg(q),/32/);assert.deepEqual(K.files(q).filter(f=>/\.v\.org$|\.v$|\.cfg$/.test(f.path)),K.files(p).filter(f=>/\.v\.org$|\.v$|\.cfg$/.test(f.path)));});
// Use the generated receiver on Windows too. Only the Python executable
// and the POSIX output directory need translating to their native paths.
function receiveWindows(transfer,dir,input){
 const python=require('./fixtures/host-python.cjs');
 const run=(args,data)=>execFileSync(python,args,{input:data,encoding:'utf8',windowsHide:true,timeout:15000});
 const args=JSON.parse(run(['-c','import json,shlex,sys; print(json.dumps(shlex.split(sys.stdin.read())))'],transfer.command));
 assert.equal(args.length,7);
 assert.deepEqual(args.slice(0,3),['python3','-u','-c']);
 assert.deepEqual(args.slice(4),[transfer.target,transfer.id,'15']);
 const leaf='wiu-'+transfer.id.slice(0,16);
 assert.equal(transfer.directory,transfer.target+'/'+leaf);
 args[4]=dir;
 return {log:run(args.slice(1),input),local:{...transfer,directory:path.join(dir,leaf)}};
}
const windows=process.platform==='win32';
test('18 files transfer through real '+(windows?'Windows Python':'bash')+' receiver in three batches of 15 total segments with hashes verified',async()=>{
 let seed=123456789;const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0).toString(36);};let files,transfer;
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wiu-transfer-'));
 const target=windows?'/wiu-output':dir;
 try{
  for(let size=1800;size<2700;size+=50){
   seed=123456789;
   files=Array.from({length:18},(_,i)=>({path:'public_'+i+'.txt',text:Array.from({length:size},()=>random()).join('').slice(0,size)}));
   transfer=await T.prepare(files,target);
   if(transfer.chunks.length===15)break;
  }
  assert.equal(transfer.target,target);
  assert.equal(transfer.chunks.length,15);
  const batches=[];
  for(let i=0;i<15;i+=5)batches.push(transfer.chunks.slice(i,i+5).join('\n'));
  assert.equal(batches.length,3);
  const input=batches.join('\n')+'\nCHECK\n';
  const {log,local}=windows?receiveWindows(transfer,dir,input):{
   log:execFileSync('bash',['-c',transfer.command],{input,encoding:'utf8',timeout:15000}),local:transfer
  };
  assert.ok(T.receipt(local,log).verified);
  for(const f of files)assert.equal(fs.readFileSync(path.join(local.directory,f.path),'utf8'),f.text);
  assert.equal(T.receipt(local,log).generation,'unverified');
  assert.equal(T.receipt(local,'COMPLETE: '+local.directory).verified,false);
  assert.equal(T.receipt(local,'COMPLETE: /tmp/wrong').received,false);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
