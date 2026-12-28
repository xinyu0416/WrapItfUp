'use strict';
const { chromium } = require('playwright');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const site=path.resolve(process.argv[2]||'preview/WrapItfUp-r'+require('../../src/release').number+'-offline.html');
(async()=>{
 const b=await chromium.launch({channel:'chrome'});let failed=false;
 try{
 for(const [which,dx,dy] of [[0,21,45],[1,68,-19],[0,54,13],[1,35,27]]){
 const ctx=await b.newContext({offline:true,viewport:{width:1440,height:900},locale:'zh-TW'}),p=await ctx.newPage(),errors=[];
 p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('dialog',d=>d.accept());
 const data=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject()),click=async s=>{await p.locator(s+':visible').first().click();await p.waitForTimeout(160)};
 const save=async()=>{const [d]=await Promise.all([p.waitForEvent('download'),p.keyboard.press('Control+s')]);return JSON.parse(fs.readFileSync(await d.path(),'utf8')).project};
 const boxes=()=>p.locator('.wb-block[data-instance]:visible').evaluateAll(ns=>Object.fromEntries(ns.map(n=>[n.dataset.instance,[parseFloat(n.style.left),parseFloat(n.style.top)]])));
 try{
 await p.goto(pathToFileURL(site).href);await p.locator('body:not([data-wiu-boot])').waitFor({state:'attached'});
 await click('.wiu-project>summary');await click('.wiu-project .more-menu169>summary');await click('[data-action=demo]');
 if(!await p.locator('[data-graph-drag]:visible').count()){await p.locator('details').filter({has:p.locator('[data-action=wb-graph]')}).locator('summary:visible').first().click();await click('[data-action=wb-graph]')}
 await p.locator('[data-graph-drag]:visible').first().waitFor();await p.waitForTimeout(400);
 const before=await data(),orig=await boxes();assert.ok(!before.workbook.graphAutoR99);
 const id=Object.keys(orig)[which],h=p.locator('[data-graph-drag="'+id+'"]:visible').first();
 await h.scrollIntoViewIfNeeded();const rect=await h.boundingBox(),x=rect.x+rect.width/2,y=rect.y+Math.min(rect.height/2,9);
 await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+dx,y+dy,{steps:9});
 const drop=(await boxes())[id].map(Math.round);await p.mouse.up();await p.waitForTimeout(450);
 const now=await boxes(),saved=await save(),pos=saved.workbook.graphPositions[id];
 console.log(JSON.stringify({which,name:before.instances.find(i=>i.id===id).name,dx,dy,orig:orig[id],drop,rendered:now[id],pos,errors}));
 assert.notDeepEqual(drop,orig[id]);assert.deepEqual([pos.x,pos.y],drop);assert.deepEqual(now,{...orig,[id]:drop});
 await p.keyboard.press('Control+z');await p.waitForTimeout(240);assert.deepEqual(await data(),before);assert.deepEqual(await boxes(),orig);
 await p.keyboard.press('Control+y');await p.waitForTimeout(240);assert.deepEqual(await boxes(),now);assert.deepEqual(await save(),saved);assert.deepEqual(errors,[]);
 }catch(e){failed=true;console.error(e.stack.slice(0,580))}finally{await ctx.close()}
 }
 }finally{await b.close()}
 if(failed)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1})
