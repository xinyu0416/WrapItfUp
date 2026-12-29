'use strict';
const {chromium}=require('playwright'), assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const file=path.resolve(process.argv[2]||'preview/WrapItfUp-r'+require('../../src/release').number+'-offline.html');
async function exercise(b,width){
 const p=await b.newPage({offline:true,viewport:{width,height:width===1024?700:900},locale:'zh-TW',acceptDownloads:true});
 const errors=[],at=s=>p.locator(s+':visible').first(),click=s=>at(s).click(),key=s=>p.keyboard.press(s);
 p.setDefaultTimeout(6500);p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 const data=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
 const idle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
 const empty=at('[data-group-picture]'),input=at('.inline168 input');
 async function place(x,y,name){
   const before=await data(),r=await empty.boundingBox(),cx=Math.round(r.x+r.width*x),cy=Math.round(r.y+r.height*y);
   await p.mouse.dblclick(cx,cy);await input.waitFor();assert.ok(await input.evaluate(el=>el===document.activeElement));
   await p.keyboard.insertText(name);await key('Enter');await idle();
   const after=await data();assert.equal(after.instances.length,before.instances.length+1);
   const block=p.locator('[data-arch-node]').filter({hasText:name}).first(),box=await block.boundingBox();
   assert.ok(Math.abs(box.x+box.width/2-cx)<4&&Math.abs(box.y+box.height/2-cy)<4,'block at pointer '+JSON.stringify({box,cx,cy}));
   return block;
 }
 async function output(format){
   await click('.wiu-output-menu>summary');
   const [d]=await Promise.all([p.waitForEvent('download'),click('.wiu-output-menu [data-output='+format+']')]);
   assert.equal(await d.failure(),null);
   const bytes=fs.readFileSync(await d.path());assert.ok(bytes.length);return bytes;
 }
 try{
    await p.goto(pathToFileURL(file).href);await click('[data-action=start-blank]');await empty.waitFor();await idle();
   const a=await place(.24,.31,'CPU'),c=await place(.72,.63,'DMA');
   await key('a');await a.click();await c.click();await input.fill('axi_m 64');await key('Enter');await key('s');await idle();
   const saved=await data();assert.equal(saved.workbook.sketchLinks[0].width,64);
   const ref={};for(const k of ['svg','png','visio'])ref[k]=await output(k);
   await click('[data-action=review-queue]');await idle();assert.ok(await empty.isVisible());
    assert.ok(await at('.wiu-main').evaluate(el=>el.scrollWidth<=el.clientWidth),'review must not crop toolbar');
   const issue=at('.wiu-issue-list .wiu-issue');assert.match(await issue.innerText(),/axi_m/);assert.deepEqual(await data(),saved);
   await issue.click();await at('[data-cell170=label]').waitFor();assert.equal(await at('[data-cell170=label]').inputValue(),'axi_m');
   assert.ok(await at('[data-cell170=label]').evaluate(el=>el===document.activeElement),'review jumps to the specific draft');
   for(const k of ['svg','png','visio']){
     assert.ok((await output(k)).equals(ref[k]),'same '+k+' from table');assert.ok(await at('[data-cell170=label]').isVisible());
   }
   assert.deepEqual(await data(),saved);
   const field=at('[data-cell170=label]');await field.fill('new_label');await key('Enter');await idle();
   assert.match((await output('svg')).toString(),/new_label/);
   assert.deepEqual(errors,[]);console.log('PASS',width,'placement, review then locate, identical SVG / PNG / VSDX and live table export');
 }finally{await p.context().close()}
}
(async()=>{const b=await chromium.launch({channel:'chrome'});try{for(const w of [1440,1024])await exercise(b,w)}finally{await b.close()}})().catch(e=>{console.error(e.stack);process.exitCode=1});
