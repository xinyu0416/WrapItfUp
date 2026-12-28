'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {session,storage,list}=require('../mcp/session');
const {protocol}=require('../mcp/protocol');
const W=require('../src/workbook'),Pages=require('../src/drawing-pages170'),V=require('../src/visio-vsdx170');
function setup(t){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wiu-batch-'));
 t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 const db=storage(tmp);return {db,call:session(db).call};
}
test('fresh session can draw, read and undo as one change, then round trip the native workbook',t=>{
 const {db,call}=setup(t);
 assert.equal(list.length,11);
 const e=call('wiu_discover').drawing;
 const x=call(e.tool,e.arguments);
 assert.equal(x.applied,4);assert.equal(x.revision,1);
 const r=call('wiu_read');assert.equal(r.sketchCount,1);
 assert.equal(r.title,'CPU subsystem');assert.equal(r.physicalConnections,0);
 assert.equal(call('wiu_read',{section:'sketches'}).items[0].width,128);
 assert.throws(()=>call('wiu_export',{revision:1,format:'rtl'}),/pins/);
 const file=call('wiu_export',{revision:1,format:'project'}).file;
 const p=W.read(JSON.parse(db.read('exports',file))).project;
 const exported=call('wiu_export',{revision:1,format:'architecture_svg'});
 assert.equal(exported.svg,db.read('exports',exported.file).toString());
 assert.equal(exported.svg,Pages.checked(p).svg);
 const vsdx=call('wiu_export',{revision:1,format:'vsdx'});
 assert.deepEqual(db.read('exports',vsdx.file),Buffer.from(V.export([{name:r.title,svg:exported.svg}])));
 assert.equal(call('wiu_history',{revision:1,action:'undo'}).design.sketchCount,0);
 assert.equal(call('wiu_history',{revision:2,action:'redo'}).design.sketchCount,1);
 assert.equal(call('wiu_project',{revision:3,action:'open',folder:'exports',file}).design.title,r.title);
 assert.equal(call('wiu_read',{section:'sketches'}).items[0].width,128);
});
test('a direct drawing batch returns all bad indices over JSON-RPC, without applying valid rows',t=>{
 const {db}=setup(t),client=protocol(db);
 const run=(id,method,params)=>client.handle({id,method,params,jsonrpc:'2.0'}).result;
 run(1,'initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'test',version:'1'}});
 client.handle({method:'notifications/initialized',jsonrpc:'2.0'});
 const call=(name,args)=>run(2,'tools/call',{name,arguments:args});
 const result=call('wiu_apply',{revision:0,commands:[
  {op:'addBlock',name:'valid'},
  {op:'sketch',from:'valid',to:'missing'},
  {op:'deleteBlock',block:'other'},
  {op:'editWire',wire:'missing',width:-1},
  {op:'invalid'},{op:'addBlock',name:10}
 ]});
 assert.equal(result.isError,true);
 const v=result.structuredContent;assert.equal(v.applied,0);
 assert.deepEqual(v.errors.map(x=>x.index).sort(),[1,2,3,4,5]);
 assert.equal(call('wiu_discover',{}).structuredContent.design,null);
 assert.equal(call('wiu_apply',{revision:0,commands:[{op:'addBlock',name:'CPU'}]}).structuredContent.revision,1);
 assert.equal(call('wiu_apply',{revision:0,commands:[{op:'addBlock',name:'RAM'}]}).isError,true);
 assert.equal(call('wiu_read',{section:'instances'}).structuredContent.total,1);
});
