'use strict';
// node tests/browser/wide-search.cjs offline.html soc_full.v
const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url'),path=require('node:path');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{for(const w of [1440,1280,1024]){
 const p=await b.newPage({offline:true,locale:'zh-TW',viewport:{width:w,height:w===1440?900:w===1280?720:700}});
 const at=s=>p.locator(s+':visible').first(),click=s=>at(s).click(),wait=n=>p.waitForTimeout(n),get=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
 await p.goto(pathToFileURL(path.resolve(process.argv[2])).href);
 await click('.tool-stack [data-action=import-rtl]');
 await p.locator('#r118-intake-files').setInputFiles(process.argv[3]);await click('[data-dialog=apply]');
 await at('#r166-import-mode').waitFor();await click('[data-dialog=apply]');
 await at('[data-arch-node]').waitFor();await wait(300);
 const view=()=>p.locator('.r141-picture svg').first().evaluate(e=>[e.viewBox.baseVal.x,e.viewBox.baseVal.y,e.getScreenCTM().a]);
 const before=await get(),pos=await view();await p.keyboard.press('Control+f');let field=at('.arch-find input');await field.fill('u_crg');await field.press('Enter');await wait(260);
 const state=await p.evaluate(()=>{
 const node=document.querySelector('[data-arch-node][aria-selected=true]'),n=node.querySelector('text'),r=n.getBoundingClientRect(),paper=document.querySelector('.r141-picture').getBoundingClientRect(),bar=document.querySelector('.object-actions')?.getBoundingClientRect();
 return {title:n.textContent,width:node.getBoundingClientRect().width,paper:paper.width,x:r.x,right:r.right,visible:r.left>=paper.left&&r.right<=paper.right&&r.top>=paper.top&&r.bottom<=paper.bottom&&(!bar||r.top>=bar.bottom||r.bottom<=bar.top||r.left>=bar.right||r.right<=bar.left)}
 });console.log(w,state);assert.ok(state.width>state.paper);assert.ok(state.visible&&state.title.includes('u_crg'));
 await field.press('Escape');await wait(200);assert.deepEqual(await view(),pos);assert.deepEqual(await get(),before);assert.deepEqual(errors,[]);await p.context().close();
 }}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
