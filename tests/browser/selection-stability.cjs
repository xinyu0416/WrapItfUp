'use strict';
// node tests/browser/selection-stability.cjs <offline.html>
// Actual pointer presses, no injected project updates.
const {chromium}=require('playwright'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const site=pathToFileURL(path.resolve(process.argv[2]||'index.html')).href;
async function run(browser,width,height){
 const p=await browser.newPage({viewport:{width,height},offline:true,locale:'zh-TW'});
 const errors=[],at=s=>p.locator(s+':visible').first();
 p.setDefaultTimeout(11000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
 const key=async k=>{await p.keyboard.press(k);await settle()};
 const get=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
 const camera=()=>p.evaluate(()=>{
   const view=document.querySelector('[data-group-picture]'),svg=view.querySelector('svg');
   const m=svg.getScreenCTM(),rect=el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
   const targets=['.wiu-main button','.wiu-main summary','[data-tool168]','[data-action=arch-add]','[data-action=arch-top]','[data-action=import-rtl]','[data-action=reset-layout]','[data-action=rail-toggle]','[data-action=help-menu]','[data-arch-action=in]','[data-arch-action=out]','[data-arch-action=fit]','.drawing-layers > summary'];
   const controls=[...document.querySelectorAll(targets.join(','))].filter(x=>x.checkVisibility()&&x.clientWidth&&x.clientHeight)
     .map(x=>[x.dataset.action||x.dataset.tool168||x.dataset.archAction||x.innerText,...rect(x)]);
   return {scale:m.a,x:m.e,y:m.f,box:svg.getAttribute('viewBox'),controls,blocks:[...svg.querySelectorAll('[data-arch-node]')].map(el=>[el.dataset.archNode,...rect(el)])};
 });
 try{
   await p.goto(site);await at('[data-action=arch-add]').waitFor();
   const input=at('.inline168 input');
   for(let i=0;i<10;i++){
     await at('[data-action=arch-add]').click();
     await input.fill('Unit_'+i);await key('Enter');
   }
   await key('Escape');await at('[data-arch-action=fit]').click();await settle();
   const before=await get(),start=await camera();
   assert.equal(start.blocks.length,10);
   assert.ok(start.controls.length>=17,'Missing toolbar controls ('+JSON.stringify(start.controls)+')');
   const boxes=p.locator('[data-arch-node]:visible');
   for(let i=0;i<10;i++){
     const node=boxes.nth(i);
     await node.click();await settle();
     assert.equal(await node.getAttribute('aria-selected'),'true','Incorrect block '+i);
     assert.ok(await at('.object-actions [data-arch-action=details]').isVisible());
     assert.equal(await at('.r141-details').count(),0);
     assert.deepEqual(await camera(),start,'Camera, block or toolbar moved at block '+i);
     assert.deepEqual(await get(),before);
   }
   console.log('PASS',width,height,'10 distinct blocks, toolbar rectangles',start.controls.length,'zoom',start.scale,'translation',start.x,start.y,'all deltas = 0');
   await key('Escape');
   const box=boxes.first();
   await box.dblclick();assert.equal(await input.inputValue(),'Unit_0');
   await input.fill('Renamed block');await key('Enter');
   const renamed=structuredClone(before),id=before.instances.find(item=>before.workbook.displayNames.blocks[item.id]==='Unit_0').id;
   renamed.workbook.displayNames.blocks[id]='Renamed block';
   assert.deepEqual(await get(),renamed);
   await key('Control+z');assert.deepEqual(await get(),before);await key('Escape');
   const original=await camera(),r=await box.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
   assert.notEqual(await box.getAttribute('aria-selected'),'true','Drag starts on an unselected block');
   await p.mouse.move(x,y);await p.mouse.down();
   await p.mouse.move(x+12,y+9,{steps:5});await p.mouse.up();await settle();
   const moved=await camera(),now=moved.blocks[0],prev=original.blocks[0];
   assert.ok(Math.abs(now[1]-prev[1]-12)<2&&Math.abs(now[2]-prev[2]-9)<2,'Drag endpoint changed '+JSON.stringify({prev,now}));
   assert.deepEqual(moved.blocks.slice(1),original.blocks.slice(1),'Drag changed another block');
   assert.notDeepEqual(await get(),before);
   await key('Control+z');assert.deepEqual(await get(),before);
   assert.deepEqual(errors,[]);console.log('PASS',width,'double click, direct drag, exact undo, no console errors');
 }finally{await p.context().close()}
}
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 try{for(const size of [[1440,900],[1280,720],[1024,700]])await run(b,...size)}finally{await b.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
