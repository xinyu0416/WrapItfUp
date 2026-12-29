'use strict';
const controls=require('./helpers/controls.cjs');
// node tests/browser/architecture-find.cjs <offline.html>
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const W=require('../../src/workbook'),A=require('../../src/architecture-actions');
const source=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../examples/ExampleTop.wiu.json'),'utf8'));
const original=W.read(source).project;
const [a,b]=original.instances;
const custom=A.sketch(original,a.id,b.id,'測試訊號 32b').project;
(custom.workbook.displayNames||={}).blocks={[a.id]:'來源 A'};
async function run(browser,width,language){
  const p=await browser.newPage({offline:true,locale:'zh-TW',viewport:{width,height:width===1440?900:700}});
  p.setDefaultTimeout(30000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const at=s=>p.locator(s+':visible').first(),project=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
  const find=at('.arch-find input'),status=at('.arch-find output');
  async function search(value){
    await p.keyboard.press('Control+f');
    await find.waitFor();assert.ok(await find.evaluate(x=>x===document.activeElement));
    await find.fill(value);await find.press('Enter');
    assert.ok(await find.evaluate(x=>x===document.activeElement));
  }
  try{
    await p.goto(pathToFileURL(path.resolve(process.argv[2])).href);
    await at('[data-action=group-view]').waitFor();
    if(language==='en')await controls.project(p,'.studio-lang');
    await search('nothing');assert.match(await status.innerText(),language==='en'?/No match/:/找不到/);
    await find.press('Escape');await find.waitFor({state:'hidden'});
    if(!await at('[data-action=load]').count())await at('.wiu-project summary').click();
    const [fc]=await Promise.all([p.waitForEvent('filechooser'),at('[data-action=load]').click()]);
    await fc.setFiles({name:'find.wiu.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(W.envelope(custom)))});
    await at('dialog[open] [data-dialog=apply]').click();await at('[data-arch-node]').waitFor();
    const camera=()=>p.evaluate(()=>{
      const svg=document.querySelector('[data-group-picture] svg'),m=svg.getScreenCTM();
      return {layer:document.querySelector('[data-arch-action=layer][aria-pressed=true]')?.dataset.layer,
        zoom:m.a,x:m.e,y:m.f,box:svg.getAttribute('viewBox')};
    });
    const centered=async id=>{
      const node=at('[data-arch-node][aria-selected=true]');
      assert.equal(await node.getAttribute('data-arch-node'),JSON.stringify(['instance',id]));
      const box=await node.boundingBox(),canvas=await at('[data-group-picture]').boundingBox();
      assert.ok((await camera()).zoom>=.9999,'Search should reveal the target at 100% or larger');
      for(const [a,b] of [['x','width'],['y','height']])assert.ok(Math.abs(box[a]+box[b]/2-canvas[a]-canvas[b]/2)<3,JSON.stringify({box,canvas}));
    };
    const before=await project(),start=await camera();
    await search('來源 A');
    assert.match(await status.innerText(),/^1 \/ 1 · 來源 A$/);
    const block=at('.r141-details [data-block169]');
    await centered(a.id);
    await search('LEARN_SINK_INST');await centered(b.id);
    await search('data_link');
    const member=at('[data-arch-member][aria-pressed=true]');
    assert.match(await member.innerText(),/data_link/);
    await search('learn_sink_inst.data');assert.match(await member.innerText(),/data_link/);
    await search('測試訊號');await at('.r141-details [data-complete168]').waitFor();
    await search('debug');
    assert.equal(await block.getAttribute('data-block169'),a.id);
    assert.equal(await at('[data-pin169-row][aria-current=true] [data-pin169-field=name]').inputValue(),'debug');
    await search('clk');assert.match(await member.innerText(),/clk/);
    const first=await member.innerText();await find.press('Enter');
    assert.notEqual(await member.innerText(),first);
    await find.press('Shift+Enter');assert.equal(await member.innerText(),first);
    assert.ok(await status.evaluate(el=>el.parentElement.scrollWidth<=el.parentElement.clientWidth));
    await find.press('Escape');await find.waitFor({state:'hidden'});
    assert.deepEqual(await camera(),start,'Search must restore layer and zoom when closed without editing');
    assert.deepEqual(await project(),before,'Search changed the engineering project');
    await search('來源 A');await centered(a.id);
    const located=await camera();
    await at('[data-arch-node][aria-selected=true] text').dblclick();
    const inline=at('.inline168 input');await inline.fill('來源 Z');await inline.press('Enter');
    await inline.waitFor({state:'hidden'});
    if(await find.isVisible())await at('[data-find-step="0"]').click();
    await find.waitFor({state:'hidden'});
    const kept=await camera();
    for(const k of ['x','y','zoom'])assert.ok(Math.abs(kept[k]-located[k])<.01,'Editing a result must keep camera '+k);
    assert.equal(kept.layer,located.layer);
    const expected=structuredClone(before);expected.workbook.displayNames.blocks[a.id]='來源 Z';
    assert.deepEqual(await project(),expected,'Search result rename may only change its display name');
    await p.keyboard.press('Control+z');assert.deepEqual(await project(),before);
    assert.deepEqual(errors,[]);console.log('PASS architecture find',language,width);
  }finally{await p.close()}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{
  await run(browser,1440,'zh');await run(browser,1024,'en');
}finally{await browser.close()}})().catch(e=>{console.error(e.stack);process.exitCode=1});
