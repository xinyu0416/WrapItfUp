'use strict';
// node tests/browser/practice-transition.cjs <offline.html>
// Every route starts in a fresh profile. Inspect only the normal UI and project snapshot.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const controls=require('./helpers/controls.cjs');
const site=pathToFileURL(path.resolve(process.argv[2])).href;
const rtl=['module emitter(output wire [15:0] data); endmodule',
 'module sink(input wire [15:0] data); endmodule',
 'module owned_top;wire [15:0] payload;emitter tx(.data(payload));sink rx(.data(payload));endmodule'].join('\n');
const types=['draw','import','copy','template'],routes=['open','rtl','new','recent'];
async function exercise(b,kind,route){
 const c=await b.newContext({viewport:{width:1280,height:720},locale:'zh-TW',offline:true,acceptDownloads:true});
 const p=await c.newPage(),errors=[];
 p.setDefaultTimeout(12000);p.on('dialog',d=>d.accept());
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 const one=s=>p.locator(s+':visible').first(),click=s=>one(s).click(),key=s=>p.keyboard.press(s);
 const menu=id=>controls.project(p,'[data-action='+id+']');
 const get=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
 const tick=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
 const waitSave=()=>p.waitForFunction(()=>document.querySelector('.r118-save-status')?.dataset.state==='saved',null,{timeout:9000});
 const has=(q,n)=>Object.values(q.workbook.displayNames?.blocks||{}).includes(n);
 const editor=one('.inline168 input');
 async function type(n){await editor.fill(n);await editor.press('Enter');await editor.waitFor({state:'hidden'});await tick()}
 async function add(n){await click('.tool-stack [data-action=arch-add]');await type(n)}
 const apply=()=>click('[data-dialog=apply]');
 const step=async s=>{const bar=one('.lesson169[data-step="'+s+'"]');await bar.waitFor();assert((await bar.locator('[role=status]').innerText()).length);assert.equal(await bar.locator('[data-next169]').isDisabled(),s!=='done')};
 const normal=async()=>{
   assert.equal((await one('.wiu-save').innerText()).trim(),'儲存','still in practice');
   assert.equal(await one('.lesson169').count(),0);
   assert.doesNotMatch(await one('.r118-save-status').innerText(),/練習中/);
 };
 const prior='Original drawing',label='Owned '+kind+' '+route;
 try{
  if(route==='exit'&&kind==='copy')await p.addInitScript(()=>{
   // Capture the PNG without replacing the user's system clipboard.
   Object.defineProperty(navigator,'clipboard',{value:{async write(items){
    const png=await items[0].getType('image/png');window.__practicePNG=png.type==='image/png'&&png.size>0;
   }}});
  });
  await p.goto(site);await one('.welcome').waitFor();
  await add(prior);await waitSave();const previous=await get();
  if(kind==='template')await controls.template(p);
  else{await click('.tool-stack [data-action=help-menu]');await click('.help169 [data-lesson169='+kind+']');await step(kind==='draw'?'first':kind)}
  await tick();assert.match(await one('.r118-save-status').innerText(),/練習中/);
  if(kind==='template')assert.equal((await get()).instances.length,2);
  if(route==='exit'){
   if(kind==='draw'){
    await add('Alpha');await step('second');await add('Beta');await step('connect');await key('a');
    for(const n of ['Alpha','Beta'])await p.locator('[data-arch-node]').filter({hasText:n}).first().click();
    await type('data 32b');await step('done');
   }
   if(kind==='import'){
    await click('.tool-stack [data-action=import-rtl]');await click('button.intake169');await apply();
    assert.equal(await one('#r166-import-mode').inputValue(),'demo_top');await apply();await step('done');
    assert.equal((await get()).top,'demo_top');
   }
   if(kind==='copy'){
    await click('.wiu-output-menu>summary');await click('.wiu-output-menu [data-output=copy]');await step('done');assert.equal(await p.evaluate(()=>window.__practicePNG),true);
   }
   if(await one('.lesson169 [data-end169]').count())await click('.lesson169 [data-end169]');
   else await menu('wb-practice-exit');
   await tick();await normal();assert.deepEqual(await get(),previous);
   await p.reload();await one('[data-arch-node]').waitFor();assert.deepEqual(await get(),previous);
   assert.deepEqual(errors,[]);console.log('PASS',kind,route,'step and original drawing restored');return;
  }
  if(route==='open'){
   const [picker]=await Promise.all([p.waitForEvent('filechooser'),key('Control+o')]);
   await picker.setFiles(path.join(__dirname,'../../examples/ExampleTop.wiu.json'));await apply();
   await p.waitForFunction(()=>window.__WIU_ASSEMBLY__.getProject().top==='example_top',null,{timeout:5000});
  }else if(route==='rtl'||route==='paste'){
   await click('.tool-stack [data-action=import-rtl]');
   if(route==='paste'){await click('#r149-paste summary');await p.locator('#a-import-text').fill(rtl)}
   else await p.locator('#r118-intake-files').setInputFiles({name:'owned_top.v',mimeType:'text/plain',buffer:Buffer.from(rtl)});
   await apply();const mode=one('#r166-import-mode');await mode.waitFor();
   assert.equal(await mode.inputValue(),'owned_top','own Top restoration unavailable');await apply();await tick();
   const imported=await get();assert.equal(imported.top,'owned_top');assert.deepEqual(imported.instances.map(i=>i.name).sort(),['rx','tx']);
  }else if(route==='new'){await menu('ux-new');await add('Just created')}
  else{
   await menu('recent-drafts');
   await p.locator('[data-draft-index]').filter({hasText:prior}).first().click({timeout:4500});
   assert.deepEqual(await get(),previous);
  }
  await tick();await one('[data-arch-node]').click();await key('F2');await type(label);
  const edited=await get();assert(has(edited,label));
  const button=(await one('.wiu-save').innerText()).trim();
  if(button==='儲存')await waitSave();else await p.waitForTimeout(750);
  // No manual save until after a real reload.
  await p.reload();await one('[data-arch-node]').waitFor();await tick();
  const restored=await get();
  assert(has(restored,label),'edit missing after reload, previous button '+button);
  assert.equal(button,'儲存');await normal();assert.deepEqual(restored,edited);
  const [dl]=await Promise.all([p.waitForEvent('download'),key('Control+s')]);
  const file=dl.suggestedFilename(),data=JSON.parse(fs.readFileSync(await dl.path()));
  assert(!file.startsWith('practice-'));assert.equal(data.origin,'user');
  assert(has(data.project,label));await menu('recent-drafts');
  const list=await one('.draft-list169').innerText();assert(list.includes(label));
  if(route!=='recent')assert(list.includes(prior),'prior drawing missing');
  assert.deepEqual(errors,[]);console.log('PASS',kind,route,file,'reload, exact project, user, drafts');
 }finally{await c.close()}
}
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 try{
  const jobs=types.flatMap(t=>routes.map(r=>[t,r])).concat(types.map(t=>[t,'exit']),[['import','paste']]);
  for(const [kind,route] of jobs){
   if(process.argv[3]&&!process.argv[3].split(',').includes(kind+'-'+route))continue;
   try{await exercise(b,kind,route)}
   catch(e){console.error('FAIL',kind,route,e.message.slice(0,165).replace(/\s+/g,' '),e.stack.match(/practice-transition.cjs:\d+:\d+/)?.[0]);process.exitCode=1}
  }
 }finally{await b.close()}
})()

