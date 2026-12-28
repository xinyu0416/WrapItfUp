'use strict';
// Save in the same event loop turn as the second click, before the pointer
// release queue drains. Do not depend on the machine's scheduler.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'../..'), {number}=require('../../src/release');
const site=process.env.SOURCE?path.join(root,'index.html'):path.join(root,'preview','WrapItfUp-r'+number+'-offline.html');
const eq=(a,b,label)=>assert.deepStrictEqual(a,b,label);
async function run(browser,width){
  const context=await browser.newContext({viewport:{width,height:width===1280?720:900},offline:true,locale:'zh-TW',acceptDownloads:true});
  const p=await context.newPage(), errors=[];
  p.setDefaultTimeout(45000);

  p.on('pageerror',e=>errors.push(e.stack||e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  try{
    await p.goto(pathToFileURL(site).href);
    await p.locator('body:not([data-wiu-boot])').waitFor({state:'attached'});
    await p.locator('[data-action="arch-add"]:visible').first().click();
    const field=p.locator('.inline168 input');
    await field.fill('CPU Core');
    await field.press('Enter');
    const box=p.locator('[data-arch-node]').filter({hasText:'CPU Core'}).first();
    await box.waitFor();
    await p.evaluate(()=>{
      window.addEventListener('click',e=>{
        if(e.detail!==2)return;
        const el=document.querySelector('.inline168 input');
        if(!el)throw Error('expected inline edit');
        el.value='CPU Stored';
        el.dispatchEvent(new InputEvent('input',{bubbles:true,data:el.value}));
        el.dispatchEvent(new KeyboardEvent('keydown',{key:'s',code:'KeyS',ctrlKey:true,bubbles:true,cancelable:true}));
      },true);
    });
    const [file]=await Promise.all([p.waitForEvent('download'),box.dblclick()]);
    const project=JSON.parse(fs.readFileSync(await file.path(),'utf8')).project;
    eq(Object.values(project.workbook.displayNames.blocks),['CPU Stored'],'saved file');
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    eq(errors,[],'paint after in-place save');
    eq(await p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject()),project,'no later change');
    await p.locator('[data-arch-node]').filter({hasText:'CPU Stored'}).first().waitFor();
    console.log('PASS',width,'double-click, edit, Ctrl+S before pending paint, file and view exact');
  }finally{await context.close()}
}
(async()=>{const b=await chromium.launch({channel:'chrome'});try{for(const w of [1280,1440])await run(b,w)}finally{await b.close()}})().catch(e=>{console.error(e.stack?.slice(0,1600)||e);process.exitCode=1});
