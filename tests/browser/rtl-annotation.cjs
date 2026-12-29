'use strict';
const controls=require('./helpers/controls.cjs');
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const C=require('../../src/assembly-core'),X=require('../../src/architecture-actions'),W=require('../../src/workbook');
const D=require('../../src/group-diagram'),F=require('../../src/architecture-flow'),N=require('../../src/net-review-r132');
const file=path.resolve(process.argv[2]||path.join(__dirname,'../../preview/WrapItfUp-r'+require('../../src/release').number+'-offline.html'));
const layer=p=>F.draw(D.model(p,N.index(p)),p,{layer:'all'}).scene;
async function run(b,width,combined){
  const context=await b.newContext({offline:true,locale:'zh-TW',acceptDownloads:true,viewport:{width,height:width===1440?900:720}});
  const p=await context.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  p.on('dialog',d=>d.accept());p.setDefaultTimeout(10000);
  const tick=()=>p.waitForTimeout(180),one=s=>p.locator(s+':visible').first();
  const data=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
  const click=async s=>{await one(s).click();await tick()};
  const shot=async name=>{if(process.env.WIU_SCREENSHOTS)await p.screenshot({path:path.join(process.env.WIU_SCREENSHOTS,name+'-'+width+'.png')})};
  try{
    const a=X.add(W.normalize(C.newProject()),'CPU'),b=X.add(a.project,'RAM');
    const draft=X.sketch(b.project,a.id,b.id,'req 32b');
    const proj=combined?require('../fixtures/dual-fabric.cjs')():X.connect(draft.project,draft.id).project;
    const id=layer(proj).edges[0].key;
    if(!combined)proj.workbook.wireStyles={[id]:{width:64,reverse:true}};
    await p.goto(pathToFileURL(file).href);await one('[data-action=arch-add]').waitFor();
    if(!await one('[data-action=load]').count())await click('.wiu-project summary');
    const [fc]=await Promise.all([p.waitForEvent('filechooser'),click('[data-action=load]')]);
    await fc.setFiles({name:'drawing.wiu.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(W.envelope(proj)))});
    await tick();await click('[data-dialog=apply]');await one('[data-arch-part=width]').waitFor();await tick();
    const before=await data(),bit=one('[data-arch-part=width]');
    const key=await bit.evaluate(t=>t.closest('[data-arch-edge]').dataset.archEdge);
    const edge=layer(before).edges.find(e=>e.key===key);assert.ok(edge);
    assert.equal((await bit.innerText().catch(()=>bit.textContent())).trim(),edge.widthInfo.text);
    await bit.click();await controls.details(p);await tick();await p.waitForTimeout(430);
    const field=one('[data-wire171=width]');
    assert.equal(await field.evaluate(el=>el.readOnly),true);
    const jump=p.getByRole('button',{name:'前往接腳',exact:true});assert.ok(await jump.isVisible());
    if(combined){
      assert.ok(edge.widthInfo.mixed);
      const labels=await p.locator('[data-arch-row] strong').allTextContents();
      assert.deepEqual(labels,edge.members.map(m=>m.net+' · '+m.rtlBits+'b'));
      assert.equal(await field.inputValue(),edge.widthInfo.text);
      assert.deepEqual(await data(),before);
      await shot('member-widths');
    }else{
      assert.equal(edge.widthInfo.text,'標示 64b · RTL 32b');
      assert.equal(await field.inputValue(),'32');await shot('annotation');
      assert.ok((await one('.wire171').textContent()).includes(edge.widthInfo.text));
      const [d]=await Promise.all([p.waitForEvent('download'),p.keyboard.press('Control+s')]);
      assert.deepEqual(JSON.parse(fs.readFileSync(await d.path())).project,before);
      await tick();if(!await jump.isVisible()){await bit.click();await controls.details(p);await p.waitForTimeout(450)}
      await click('[data-use-rtl-width]');
      const wanted=structuredClone(before);delete wanted.workbook.wireStyles[id].width;
      assert.deepEqual(await data(),wanted);assert.equal((await bit.textContent()).trim(),'32b');
      await p.keyboard.press('Control+z');await tick();assert.deepEqual(await data(),before);
      assert.equal((await bit.textContent()).trim(),edge.widthInfo.text);
      if(!await jump.isVisible()){await bit.click();await controls.details(p)}
      await p.waitForTimeout(400);
    }
    await jump.click();await tick();
    assert.ok(!await one('[data-arch-node]').count());
    assert.ok((await p.evaluate(()=>document.body.innerText+' '+[...document.querySelectorAll('input')].map(f=>f.value).join(' '))).includes(edge.members[0].net));
    assert.deepEqual(await data(),before);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,combined?'individual member widths':'legacy save, reset, undo','pin navigation and full project comparison');
  } finally {await context.close()}
}
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
  for(const w of [1440,1280])for(const combined of [false,true])await run(b,w,combined);
}finally{await b.close()}})().catch(e=>{console.error(e.stack.slice(0,900));process.exitCode=1;});
