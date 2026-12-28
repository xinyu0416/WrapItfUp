'use strict';
// node tests/browser/rtl-exports.cjs [offline.html] [optional-copy-of-downloaded.png]
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os');
const path=require('node:path'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const C=require('../../src/assembly-core'),W=require('../../src/workbook'),X=require('../../src/architecture-actions');
const {storage}=require('../../mcp/session'),{protocol}=require('../../mcp/protocol');
const html=path.resolve(process.argv[2]||path.join(__dirname,'../../preview/WrapItfUp-r'+require('../../src/release').number+'-offline.html'));

function resizeThroughMCP(dir){
  const a=X.add(W.normalize(C.newProject()),'CPU'),b=X.add(a.project,'RAM');
  const sketch=X.sketch(b.project,a.id,b.id,'payload 128b');
  const real=X.connect(sketch.project,sketch.id).project;
  assert.match(C.exportVerilog(real),/\[127:0\] payload/);
  const db=storage(dir),client=protocol(db),file='real.wiu.json';
  fs.writeFileSync(path.join(db.dir('imports'),file),JSON.stringify(W.envelope(real)));
  let id=0;
  function rpc(method,params){
    const response=client.handle({id:++id,jsonrpc:'2.0',method,params});
    assert.equal(response.error,undefined,JSON.stringify(response.error));
    return response.result;
  }
  rpc('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'width-export-test',version:'1'}});
  client.handle({method:'notifications/initialized',jsonrpc:'2.0'});
  function call(name,args){
    const r=rpc('tools/call',{name,arguments:args});
    assert.ok(!r.isError,r.content[0].text);
    return r.structuredContent;
  }
  const initial=call('wiu_project',{action:'open',file});
  const read=()=>call('wiu_read',{section:'nets'}).items.find(n=>n.name==='payload').width;
  assert.equal(read(),128);
  const command={op:'editWire',wire:'payload',width:64};
  const {revision,applied}=call('wiu_apply',{revision:initial.revision,commands:[command]});
  assert.equal(applied,1);
  assert.equal(read(),64);
  console.log('PASS MCP JSON-RPC wiu_apply',JSON.stringify(command),'wiu_read 128 → 64, revision',revision);
  function write(format){
    const r=call('wiu_export',{revision,format});
    const bytes=db.read('exports',r.file);
    if(format==='architecture_svg')assert.equal(r.svg,bytes.toString());
    return bytes;
  }
  const project=write('project'),rtl=write('rtl').toString(),svg=write('architecture_svg').toString(),vsdx=write('vsdx');
  const saved=W.read(JSON.parse(project)).project;
  assert.equal(saved.nets[0].range,'[63:0]');
  assert.deepEqual(saved.modules.map(m=>m.ports[0].range),['[63:0]','[63:0]']);
  assert.match(rtl,/\[63:0\] payload/);
  assert.doesNotMatch(rtl,/\[127:0\]/);
  assert.equal(C.exportVerilog(saved),rtl);
  console.log('PASS MCP wiu_export project, source and sink pins, RTL [63:0] payload');
  return {project,rtl,svg,vsdx};
}

// The project emits stored ZIP entries. Read the actual connector XML rather
// than checking whether some unknown ZIP part contains a matching substring.
function visioXML(zip){
  for(let pos=0;zip.readUInt32LE(pos)===0x04034b50;){
    assert.equal(zip.readUInt16LE(pos+8),0);
    const bytes=zip.readUInt32LE(pos+18),len=zip.readUInt16LE(pos+26),extra=zip.readUInt16LE(pos+28);
    const key=zip.toString('utf8',pos+30,pos+30+len);
    pos+=30+len+extra;
    if(key==='visio/pages/page1.xml')return zip.toString('utf8',pos,pos+bytes);
    pos+=bytes;
  }
  assert.fail('VSDX missing first page');
}
function verifyText(s){
  assert.match(s,/\b64b\b/);
  assert.doesNotMatch(s,/\b128b\b/);
}
async function checkVectors(p,svg,vsdx,origin){
  const captions=await p.evaluate(([vector,page])=>{
    const parse=xml=>{
      const doc=new DOMParser().parseFromString(xml,'application/xml');
      if(doc.querySelector('parsererror'))throw Error('Could not parse exported XML');
      return doc;
    };
    const text=(doc,selector)=>Array.from(doc.querySelectorAll(selector),n=>n.textContent).join(' ');
    const visio=parse(page);
    return [text(parse(vector),'text'),text(visio,'Shape[NameU^="Connector."] Text'),text(visio,'Text')];
  },[svg,visioXML(vsdx)]);
  captions.forEach(verifyText);
  console.log('PASS',origin,'SVG text, VSDX page XML / editable connector',JSON.stringify(captions[1]));
}
async function checkPNG(p,svg,bytes){
  const result=await p.evaluate(async ([svg,src])=>{
    const img=new Image(),ref=new Image();
    img.src='data:image/png;base64,'+src;
    const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
    try{
      ref.src=url;
      await Promise.all([img.decode(),ref.decode()]);
      const w=img.naturalWidth,h=img.naturalHeight;
      const pixels=image=>{
        const canvas=document.createElement('canvas');
        canvas.width=w;canvas.height=h;
        const ctx=canvas.getContext('2d');
        ctx.drawImage(image,0,0,w,h);
        return ctx.getImageData(0,0,w,h).data;
      };
      const actual=pixels(img),expected=pixels(ref);
      let different=0;
      for(let i=0;i<actual.length;i+=4){
        if(actual[i]!==expected[i]||actual[i+1]!==expected[i+1]||actual[i+2]!==expected[i+2]||actual[i+3]!==expected[i+3])different++;
      }
      return {w,h,different};
    }finally{URL.revokeObjectURL(url);}
  },[svg,bytes.toString('base64')]);
  console.log('PNG versus re-rendered SVG',result);
  assert.ok(result.w>0&&result.h>0);
  assert.equal(result.different,0);
}
async function verifyBrowser(browser,width,files){
  const p=await browser.newPage({offline:true,acceptDownloads:true,locale:'zh-TW',viewport:{width,height:width===1440?900:720}});
  const errors=[],remote=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  p.on('request',r=>{if(/^https?:/.test(r.url()))remote.push(r.url());});
  p.setDefaultTimeout(12000);
  const one=s=>p.locator(s+':visible').first();
  try{
    await p.goto(pathToFileURL(html).href);
    await p.locator('body:not([data-wiu-boot])').waitFor({state:'attached'});
    if(width===1440)await checkVectors(p,files.svg,files.vsdx,'MCP');
    const open=one('[data-action=load]');
    if(!await open.count())await one('.wiu-project summary').click();
    const [chooser]=await Promise.all([p.waitForEvent('filechooser'),open.click()]);
    await chooser.setFiles({name:'resized.wiu.json',mimeType:'application/json',buffer:files.project});
    await one('[data-dialog=apply]').click();
    const label=one('.r141-picture svg [data-arch-part=width]');
    await label.waitFor();
    verifyText(await label.textContent());
    const opened=await p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
    assert.equal(C.exportVerilog(opened),files.rtl);
    console.log('PASS Chrome',width,'opened exported .wiu.json and displayed 64b, RTL matches MCP');
    async function download(kind){
      await one('.wiu-output-menu summary').click();
      const [d]=await Promise.all([p.waitForEvent('download'),one('[data-output='+kind+']').click()]);
      assert.equal(await d.failure(),null);
      assert.ok(d.suggestedFilename().endsWith('.'+(kind==='visio'?'vsdx':kind)));
      return fs.readFileSync(await d.path());
    }
    const svg=(await download('svg')).toString(),vsdx=await download('visio'),png=await download('png');
    if(width===1440&&process.argv[3])fs.writeFileSync(process.argv[3],png);
    await checkVectors(p,svg,vsdx,'Chrome '+width);
    await checkPNG(p,svg,png);
    assert.deepEqual(errors,[]);
    assert.deepEqual(remote,[]);
    console.log('PASS',width,'no page errors, console errors or HTTP requests');
  }finally{await p.close();}
}
(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wiu-exports-'));
  try{
    const files=resizeThroughMCP(dir);
    const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'});
    try{
      console.log(html,browser.version());
      for(const width of [1440,1280])await verifyBrowser(browser,width,files);
    }finally{await browser.close();}
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e.stack?.slice(0,1800)||e);process.exitCode=1;});
