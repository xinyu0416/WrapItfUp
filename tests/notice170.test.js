'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const file='src/usage-notice170.js';
async function inputs(){
  const {releaseMetadata,checkNotices}=await import('../tools/check-notice.mjs');
  const meta=await releaseMetadata(),index=read('index.html');
  const sources=new Map([file,'src/architecture-editor.js','src/learn169.js'].map(name=>[name,read(name)]));
  const at=index.indexOf('src="./'+file+'"');
  assert.ok(at>=0&&at<index.indexOf('src="./src/architecture-editor.js"'),'Load the notice before consumers');
  // A small HTML fixture exercises the assertion, never writing build output.
  const html=index.slice(0,index.indexOf('<html'))+'<html><script>'+sources.get(file)+'</script></html>';
  return {meta,html,sources,check:(overrides={})=>checkNotices(overrides.html??html,overrides.sources??sources,{...meta,...overrides})};
}
test('release notice checks the opening comment and both UI consumers, not just a fingerprint somewhere in the source',async()=>{
  const {check,html,sources,meta}=await inputs();
  check();
  const moved=html.replace(meta.notice.fingerprint,'')+'<!-- '+meta.notice.fingerprint+' -->';
  assert.throws(()=>check({html:moved}),/opening fingerprint/);
  assert.throws(()=>check({html:html.replace(sources.get(file),'')}),/embedded/);
  for(const name of sources.keys()){
    const removed=new Map(sources);removed.delete(name);
    assert.throws(()=>check({sources:removed}),/notice/);
  }
});
test('both short and full translations and author metadata must match the release',async()=>{
  const {check,meta}=await inputs();
  for(const key of ['shortZH','shortEN','fullZH','fullEN','fingerprint']){
    assert.throws(()=>check({notice:{...meta.notice,[key]:'...'}}),new RegExp(key));
  }
  for(const text of ['2026','XINYU0416',meta.notice.fullZH,meta.notice.fullEN,meta.notice.fingerprint]){
    assert.throws(()=>check({license:meta.license.replace(text,'')}),/LICENSE/);
  }
});
test('actual MCP initialize metadata must carry the fingerprint and correct release version',async()=>{
  const {check,meta}=await inputs();
  assert.equal(meta.serverInfo.version,meta.pkg.version);
  assert.equal(meta.serverInfo.fingerprint,meta.notice.fingerprint);
  for(const key of ['version','fingerprint']){
    assert.throws(()=>check({serverInfo:{...meta.serverInfo,[key]:''}}),new RegExp('serverInfo.'+key));
  }
});
