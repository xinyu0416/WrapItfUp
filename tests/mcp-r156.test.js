'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const os=require('node:os'),fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const {createInterface}=require('node:readline');
const {storage,session,list}=require('../mcp/session'),{protocol,parseError}=require('../mcp/protocol');
const {create}=require('../mcp/http');
const W=require('../src/workbook'),A=require('../src/agent-tools');
function setup(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wiu mcp-'));
 const store=storage(dir);
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const {call}=session(store);
 return {store,dir,call,demo:()=>call('wiu_project',{action:'demo'})};
}
const initialize={jsonrpc:'2.0',id:0,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'review',version:'1'}}};
const ready={jsonrpc:'2.0',method:'notifications/initialized'};
const tools={jsonrpc:'2.0',id:1,method:'tools/list'};
const invoke=(name,args={},id=2)=>({jsonrpc:'2.0',id,method:'tools/call',params:{name,arguments:args}});
const request={path:['p2','u_ctrl','u_slot'],commands:[{op:'connect',instance:'u_select',port:'a',expr:'alternate'}]};
test('real stdio handshake, malformed JSON recovery, tool discovery, read and exit',{timeout:15000},async t=>{
 const {dir}=setup(t);
 const child=spawn(process.execPath,[path.resolve(__dirname,'../mcp/server.js'),'--workspace',dir],{stdio:['pipe','pipe','inherit']});
 t.after(()=>{if(child.exitCode===null)child.kill();});
 const it=createInterface({input:child.stdout})[Symbol.asyncIterator](),exit=once(child,'exit');
 const next=async()=>JSON.parse((await it.next()).value);
 child.stdin.end('{\n'+[initialize,ready,tools,invoke('wiu_project',{action:'demo'}),invoke('wiu_trace',{net:'normal_2'}),invoke('wiu_read',{query:'測試',section:'nets'})].map(x=>JSON.stringify(x)+'\n').join(''));
 assert.deepEqual(await next(),parseError());
 assert.equal((await next()).result.protocolVersion,'2025-11-25');
 assert.equal((await next()).result.tools.length,11);
 assert.equal((await next()).result.structuredContent.design.instances,4);
 const trace=(await next()).result;assert.deepEqual(JSON.parse(trace.content[0].text),trace.structuredContent);
 assert.equal(trace.structuredContent.items[0].instance,'u_select');
 assert.equal((await next()).result.structuredContent.total,0);assert.equal((await exit)[0],0);
});
test('lifecycle, version negotiation, invalid tool and invalid arguments fail without edits',t=>{
 const s=protocol(setup(t).store);
 assert.ok(s.handle(tools).error);
 assert.equal(s.handle({...initialize,params:{...initialize.params,protocolVersion:'future'}}).result.protocolVersion,'2025-11-25');
 assert.equal(s.handle(ready),null);assert.equal(s.handle({jsonrpc:'2.0',id:2,method:'ping'}).id,2);
 assert.equal(s.handle(invoke('unknown')).error.code,-32602);
 assert.ok(s.handle(invoke('wiu_read',{bogus:1})).result.isError);
 assert.ok(s.handle(invoke('wiu_validate',{commands:[{op:'other'}]})).result.isError);
 assert.equal(new Set(list.map(t=>t.name)).size,list.length);
});
test('streamable HTTP checks local host, auth, origin, protocol and per-session editing',{timeout:15000},async t=>{
 const token='1'.repeat(64),server=create(setup(t).store,token);
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port+'/mcp';
 const send=(object,sid,extra={},method='POST')=>fetch(url,{method,headers:{'Content-Type':'application/json',
   Accept:'application/json, text/event-stream',Authorization:'Bearer '+token,...(sid?{'Mcp-Session-Id':sid}:{}),...extra},
   body:object?JSON.stringify(object):undefined});
 try{
   assert.equal((await send(initialize,null,{Authorization:'bad'})).status,401);
   assert.equal((await send(initialize,null,{Origin:'https://example.com'})).status,403);
   assert.equal((await send(initialize,null,{'MCP-Protocol-Version':'future'})).status,400);
   const s1=(await send(initialize)).headers.get('mcp-session-id'),s2=(await send(initialize)).headers.get('mcp-session-id');
   assert.ok(s1&&s2&&s1!==s2);
   for(const id of [s1,s2])assert.equal((await send(ready,id)).status,202);
   assert.equal((await send(null,s1,{},'GET')).status,405);
   assert.equal((await (await send(tools,s1)).json()).result.tools.length,11);
   assert.equal((await (await send(invoke('wiu_project',{action:'demo'}),s1)).json()).result.structuredContent.revision,1);
   assert.equal((await (await send(invoke('wiu_read'),s2)).json()).result.isError,true);
   assert.equal((await send(null,s1,{},'DELETE')).status,204);
   assert.equal((await send(tools,s1)).status,404);
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
test('shared paths require explicit confirmation and one undo restores every occurrence',t=>{
 const {demo,call}=setup(t);demo();
 const pre=call('wiu_validate',request);
 assert.equal(pre.affectedCount,4);assert.equal(pre.newErrors,0);
 const args={previewId:pre.previewId,revision:1};
 assert.throws(()=>call('wiu_apply',args),/confirmShared/);
 assert.equal(call('wiu_apply',{...args,confirmShared:true}).revision,2);
 const pins=i=>call('wiu_trace',{net:'alternate_'+i}).items.filter(x=>x.kind==='pin').map(x=>x.port);
 for(let i=0;i<4;i++)assert.ok(pins(i).includes('a'));
 assert.throws(()=>call('wiu_apply',args),/Stale/);
 call('wiu_history',{revision:2,action:'undo'});
 for(let i=0;i<4;i++)assert.ok(!pins(i).includes('a'));
 call('wiu_history',{revision:3,action:'redo'});assert.ok(pins(2).includes('a'));
});
test('new width errors block commit, expired preview and invalid tail cannot partially apply',t=>{
 const {demo,call}=setup(t);demo();
 const p=call('wiu_validate',A.sample);
 const fail=call('wiu_validate',{...request,commands:[{...request.commands[0],expr:"8'd0"}]});
 assert.equal(fail.newErrors,4);assert.equal(fail.previewId,null);
 assert.throws(()=>call('wiu_apply',{revision:1,previewId:p.previewId}),/preview/);
 assert.throws(()=>call('wiu_validate',{commands:[...A.sample.commands,{op:'renameNet',name:'not_found',to:'x'}]}));
 assert.equal(call('wiu_read',{section:'nets',query:'normal_2'}).total,1);
 assert.equal(call('wiu_read').revision,1);
});
test('pair, trace, nested names, offsets and invalid IDs',t=>{
 const {demo,call}=setup(t);demo();
 const pair=call('wiu_pair',{left:'@top',right:'p2',limit:2});
 assert.deepEqual([pair.links,pair.visiblePins,pair.hiddenPins,pair.nextOffset],[5,10,15,2]);
 assert.equal(call('wiu_pair',{left:'p2',right:'@top',query:'normal'}).total,1);
 assert.equal(call('wiu_read',{path:request.path}).sharedUses,4);
 assert.equal(call('wiu_read',{section:'pins',instance:'p2'}).total,5);
 assert.ok(call('wiu_trace',{path:request.path,net:'normal'}).items.some(x=>x.name==='normal_2'));
 assert.throws(()=>call('wiu_read',{path:['unknown']}));
 assert.throws(()=>call('wiu_read',{limit:200}));
 assert.throws(()=>call('wiu_validate',{commands:[{op:'connect',port:'missing'}]}));
});
test('new interface-only project, atomic add and rewire, explicit open vs unbound, org, SVG and RTL',t=>{
 const {call,store}=setup(t);
 const guide=call('wiu_discover');call('wiu_project',guide.start.create);
 const change=call('wiu_validate',{commands:[{op:'addNet',name:'din_b',direction:'input',range:'[7:0]'},{op:'connect',instance:'u_pipe',port:'a',expr:'din_b'}]});
 assert.ok(change.canApply);call('wiu_apply',{revision:1,previewId:change.previewId});
 for(const format of ['org','rtl','svg']){
   const x=call('wiu_export',{revision:2,format});
   const text=store.read('exports',x.file).toString();assert.ok(text.includes('din_b'));
 }
 for(const expr of ['',null]){
   const result=call('wiu_validate',{commands:[{op:'connect',instance:'u_pipe',port:'y',expr}]});
   assert.equal(result.changes[0].after,expr);
 }
 call('wiu_history',{action:'undo',revision:2});
 assert.equal(call('wiu_read',{section:'nets',query:'din_b'}).total,0);
});
test('CRC checked exports can reopen, workspace survives, no original file overwritten',t=>{
 const {call,store,demo}=setup(t);demo();
 const first=call('wiu_export',{revision:1,format:'project'});
 const data=store.read('exports',first.file),raw=W.read(JSON.parse(data));
 assert.equal(raw.workspace.tab,'system');
 const file='四埠.wiu.json',f=path.join(store.dir('imports'),file);fs.writeFileSync(f,data);
 call('wiu_project',{action:'open',file,revision:1});
 const pre=call('wiu_validate',A.sample);call('wiu_apply',{revision:2,previewId:pre.previewId});
 const second=call('wiu_export',{revision:3,format:'project'});
 assert.notEqual(first.file,second.file);assert.deepEqual(fs.readFileSync(f),data);
 const restored=W.read(JSON.parse(store.read('exports',second.file)));
 assert.deepEqual(restored.workspace,raw.workspace);
 assert.ok(restored.project.nets.some(n=>n.name==='request_2'));
 fs.writeFileSync(f,data.toString().replace('normal_2','bad'));
 assert.throws(()=>call('wiu_project',{action:'open',file,revision:3}),/校驗/);
 assert.equal(call('wiu_read').revision,3);
});
test('renaming a net keeps a same-name formal port and a read-only validation keeps the active preview',t=>{
 const {call,store}=setup(t),req=call('wiu_discover').start.create;
 req.design.modules[0].ports[0].name=req.design.connections[0].port='din';
 call('wiu_project',req);
 const {previewId}=call('wiu_validate',{commands:[{op:'renameNet',name:'din',to:'data_in'}]});
 assert.equal(call('wiu_validate').previewId,null);
 call('wiu_apply',{revision:1,previewId});
 const out=call('wiu_export',{revision:2,format:'rtl'});
 assert.match(store.read('exports',out.file).toString(),/\.din\(data_in\)/);
});
test('stdio configuration runs from an unrelated working directory with paths containing spaces',t=>{
 const {dir}=setup(t),root=path.join(dir,'app folder');
 const config=path.resolve(__dirname,'../tools/mcp-config.js');
 fs.mkdirSync(path.join(root,'tools'),{recursive:true});
 fs.copyFileSync(config,path.join(root,'tools/mcp-config.js'));
 for(const sub of ['mcp','src'])fs.cpSync(path.resolve(__dirname,'..',sub),path.join(root,sub),{recursive:true});
 const {execFileSync}=require('node:child_process');
 execFileSync(process.execPath,[path.join(root,'tools/mcp-config.js')],{cwd:dir,env:{...process.env,WIU_WORKSPACE:dir}});
 const cfg=JSON.parse(fs.readFileSync(path.join(root,'.local-config/WrapItfUp-mcp-config.json'))).mcpServers.wrapitfup;
 fs.copyFileSync(path.resolve(__dirname,'../package.json'),path.join(root,'package.json'));
 const log=execFileSync(cfg.command,cfg.args,{cwd:dir,encoding:'utf8',timeout:10000,input:JSON.stringify(initialize)+'\n'});
 assert.equal(JSON.parse(log).result.serverInfo.name,'wrapitfup');
});
test('VBS and ZIP are real artifacts, chunk integrity and path constraints',t=>{
 const {call,demo,store}=setup(t);demo();
 const v=call('wiu_export',{format:'atlas_vbs',revision:1});
 let offset=0;const chunks=[];
 do{const r=call('wiu_artifact',{artifactId:v.artifactId,offset});chunks.push(Buffer.from(r.base64,'base64'));offset=r.nextOffset;}while(offset!==null);
 const bytes=Buffer.concat(chunks);assert.deepEqual(bytes,store.read('exports',v.file));
 assert.equal(bytes.toString('utf16le').split("' WIU_PAGE ").length-1,13);
 const zip=call('wiu_export',{format:'rtl_zip',revision:1});assert.equal(store.read('exports',zip.file).slice(0,2).toString(),'PK');
 assert.throws(()=>call('wiu_export',{format:'org',revision:1}));
 for(const file of ['../foreign.wiu.json','c:\\other.wiu.json','file.vbs','f:foo.wiu.json'])assert.throws(()=>call('wiu_project',{action:'open',revision:1,file}));
 assert.throws(()=>session(store).call('wiu_artifact',{artifactId:v.artifactId}));
});

test('legacy architecture preview, commit, SVG export and undo use the same layout',t=>{
 const {call,demo}=setup(t);let {revision}=demo();
 const read=()=>call('wiu_read',{section:'architecture'});
 const original=read().items;assert.equal(original.length,4);
 assert(call('wiu_read',{section:'bundles'}).total>0);
 const instance=original[0].instance;
 const proposal=call('wiu_validate',{commands:[{op:'layoutBlock',instance,x:80,y:150,shape:'horizontal',width:480}]});
 assert(proposal.canApply&&proposal.layoutOnly);assert.deepEqual(read().items,original);
 revision=call('wiu_apply',{revision,previewId:proposal.previewId}).revision;
 const row=read().items[0];assert.equal(row.shape,'horizontal');assert.equal(row.width,480);
 const svg=call('wiu_export',{revision,format:'architecture_svg',architectureMode:'legacy'});
 assert.match(fs.readFileSync(svg.location,'utf8'),/<rect x="80" y="150" width="480"/);
 assert.throws(()=>call('wiu_apply',{revision,previewId:proposal.previewId}));
 call('wiu_history',{action:'undo',revision});assert.deepEqual(read().items,original);
});
