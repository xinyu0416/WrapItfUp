'use strict';
// Real browser, fresh storage for each route. Never seed a draft through a test API.
const {chromium}=require('playwright'), path=require('node:path'), fs=require('node:fs'), assert=require('node:assert/strict');
const url=require('node:url').pathToFileURL(path.resolve(process.argv[2]||'preview/WrapItfUp-r'+require('../../src/release').number+'-offline.html')).href;
const rtl='module sender(output wire [7:0] data);endmodule\nmodule receiver(input wire [7:0] data);endmodule\nmodule fresh_top;wire [7:0] payload; sender tx(.data(payload));receiver rx(.data(payload));endmodule';
async function run(b,route){
 const p=await b.newPage({offline:true,viewport:{width:1280,height:720},locale:'zh-TW',acceptDownloads:true});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('dialog',d=>d.accept());p.setDefaultTimeout(10000);
 const one=s=>p.locator(s+':visible').first(), click=s=>one(s).click(), project=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
 const menu=async a=>{await click('.wiu-project summary');await click('.wiu-project [data-action='+a+']')};
 const name=one('.inline168 input'), wait=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
 async function add(n){await click('.tool-stack [data-action=arch-add]');await name.fill(n);await name.press('Enter');await name.waitFor({state:'hidden'});await wait()}
 async function saved(){await p.waitForFunction(()=>document.querySelector('.r118-save-status')?.dataset.state==='saved'&&!document.querySelector('.example-strip:not([hidden])'),null,{timeout:6000});}
 async function rename(n){await wait();await one('[data-arch-node]').click();await p.keyboard.press('F2');await name.fill(n);await name.press('Enter');await name.waitFor({state:'hidden'});await wait()}
 const contains=(q,text)=>Object.values(q.workbook.displayNames?.blocks||{}).includes(text);
 try{
  await p.goto(url);await one('.welcome').waitFor();
  const keep=['recent','exit','adopt','keep'].includes(route);
  if(keep){await add('Before example');await menu('demo')}
  else await click('.welcome [data-action=example-drawing]');
  await wait();
  const seed=await project();
  if(route==='open'||route==='keep'){
   const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.keyboard.press('Control+o')]);
   await fc.setFiles(path.join(__dirname,'../../examples/ExampleTop.wiu.json'));await click('[data-dialog=apply]');
  }else if(route==='import'){
   await click('.tool-stack [data-action=import-rtl]');
   await p.locator('#r118-intake-files').setInputFiles({name:'fresh_top.v',mimeType:'text/plain',buffer:Buffer.from(rtl)});
   await click('[data-dialog=apply]');await one('#r166-import-mode').waitFor();await click('[data-dialog=apply]');
   await p.waitForFunction(()=>window.__WIU_ASSEMBLY__.getProject().top==='fresh_top',null,{timeout:4500});
   assert.deepEqual((await project()).instances.map(i=>i.name).sort(),['rx','tx']);
  }else if(route==='new'){await menu('ux-new');await add('First')}
  else if(route==='recent'){await menu('recent-drafts');await p.locator('[data-draft-index]').filter({hasText:'Before example'}).first().click({timeout:3200})}
  else{
   assert.ok(seed.instances.length>=6&&seed.instances.length<=8,'example should have 6–8 blocks');
   assert.equal(await one('.view-switch [aria-current]').getAttribute('data-action'),'group-view');
   const strip=one('.example-strip');assert.match(await strip.innerText(),/這是範例，不會存檔/);
   const drawing=await one('.r141-picture svg').textContent();
   for(const s of ['AXI','APB','DDR'])assert.match(drawing,new RegExp(s,'i'));
   assert.ok(seed.nets.some(n=>n.direction==='input')&&seed.nets.some(n=>n.direction==='output'));
   assert.doesNotMatch(await p.locator('body').innerText(),/練習中/);
   if(route==='exit'){await rename('Not saved');await click('.example-strip [data-action=wb-practice-exit]');assert(contains(await project(),'Before example'));await p.reload();await one('[data-arch-node]').waitFor();assert(contains(await project(),'Before example'));await menu('recent-drafts');assert.doesNotMatch(await one('.draft-list169').innerText(),/Not saved/);console.log('PASS exit and restore original');return}
   await rename('Sample edit');await click('[data-action=use-example]');await saved();
   assert(contains(await project(),'Sample edit'));assert.notEqual((await project()).workbook.projectId,seed.workbook.projectId);
  }
  await one('[data-arch-node]').waitFor();
  const label='Saved '+route;await rename(label);const state=await project();assert(contains(state,label));
  await saved();
  await p.reload();await one('.wiu-main').waitFor();await wait();await p.waitForTimeout(300);
  const [dl]=await Promise.all([p.waitForEvent('download'),p.keyboard.press('Control+s')]);
  const file=dl.suggestedFilename(),data=JSON.parse(fs.readFileSync(await dl.path()));
  const saveText=(await one('.wiu-save').innerText()).trim();await p.waitForTimeout(650);
  const after=await project();console.log(route,'download',file,'scope',data.origin,'button',saveText,'refresh',contains(after,label));
  assert(contains(after,label),'edited block disappeared on reload');assert.equal(data.origin,'user');assert(!file.startsWith('practice-'));assert.equal(saveText,'儲存');assert.equal(after.workbook.projectId,state.workbook.projectId);
  await menu('recent-drafts');const list=await one('.draft-list169').innerText();assert.ok(list.includes(label),list);
  if(keep)assert.ok(list.includes('Before example'),'previous drawing was overwritten: '+list);
  assert.deepEqual(errors,[]);console.log('PASS '+route+' reload and drafts');
 }finally{await p.context().close()}
}
(async()=>{const b=await chromium.launch({channel:'chrome'});try{for(const r of ['open','import','new','recent','exit','adopt','home','keep'])try{await run(b,r)}catch(e){console.error('FAIL',r,e.stack.slice(0,450));process.exitCode=1}}finally{await b.close()}})();
