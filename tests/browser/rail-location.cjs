'use strict';
// node tests/browser/rail-location.cjs <offline.html> [optional local project.wiu.json]
const {chromium}=require('playwright'), path=require('node:path'), assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const demo=require('../../src/hierarchy-demo'), workbook=require('../../src/workbook');
const [site,file]=process.argv.slice(2), shots=process.env.WIU_SCREENSHOTS;
async function run(browser,width){
  const ctx=await browser.newContext({offline:true,locale:'zh-TW',viewport:{width,height:width===1440?900:720}});
  const p=await ctx.newPage(),errors=[];
  p.setDefaultTimeout(12000);
  const at=s=>p.locator(s+':visible').first();
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  p.on('pageerror',e=>errors.push(e.message));
  const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  const get=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
  const picture=()=>at('[data-group-picture] svg');
  const action=key=>(key==='ascend'?p.locator('[data-arch-action=ascend]:visible').last():at('[data-arch-action='+key+']')).click();
  const rows='.wiu-rail-content [data-action=graph-locate-instance]';
  const screenshot=async k=>{if(shots)await p.screenshot({path:path.join(shots,'locate-'+k+'-'+width+'.png')})};
  async function openList(){
    const toggle=at('[data-action=rail-toggle]');
    if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
    await at('.modules169[open]').waitFor();
    if(!await at(rows).count())await at('.wb-instance-list>summary').click();
    await at(rows).waitFor();await settle();
  }
  async function pick(which,key=false){
    const before=await get(),target=p.locator(rows+':visible').nth(which);
    const id=await target.getAttribute('data-id'),item=before.instances.find(i=>i.id===id);
    assert.ok(item,'the button identifies an instance in the current scope');
    const state=await p.evaluate(id=>({
      exists:[...document.querySelectorAll('[data-arch-node]')].some(e=>e.dataset.archNode===JSON.stringify(['instance',id])),
      zoom:document.querySelector('[data-arch-zoom]')?.textContent,
      layer:document.querySelector('[data-layer][aria-pressed=true]')?.dataset.layer
    }),id);
    if(key)await target.press('Enter');else await target.click();
    await settle();
    const result=await p.evaluate(id=>{
      const box=[...document.querySelectorAll('[data-arch-node]')].find(e=>e.dataset.archNode===JSON.stringify(['instance',id]));
      const a=box?.getBoundingClientRect(),b=document.querySelector('[data-group-picture]')?.getBoundingClientRect();
      const right=document.querySelector('.r141-details')?.getBoundingClientRect()?.left;
      return {calls:window.probe.count,arch:!!b,pins:!!document.querySelector('.wb-canvas-scroll'),
        shown:!!(a&&b&&a.right>b.left&&a.left<Math.min(b.right,right??b.right)&&a.bottom>b.top&&a.top<b.bottom),
        name:document.querySelector('.r141-details header strong')?.textContent,
        zoom:document.querySelector('[data-arch-zoom]')?.textContent,
        layer:document.querySelector('[data-layer][aria-pressed=true]')?.dataset.layer};
    },id);
    assert.equal(result.calls,0,'Architecture navigation started the pin-level router');
    assert.ok(result.arch&&!result.pins&&result.shown,JSON.stringify(result));
    assert.ok([item.name,item.module,before.workbook.displayNames?.blocks?.[id]].filter(Boolean).includes(result.name),JSON.stringify([result.name,item.name,item.module]));
    if(state.exists){assert.equal(result.zoom,state.zoom);assert.equal(result.layer,state.layer)}
    assert.deepEqual(await get(),before,'Locating a block modified project data');
    console.log('PASS',width,key?'Enter':'click',item.name,result.layer,result.zoom);
  }
  try{
    await p.goto(pathToFileURL(path.resolve(site)).href);await at('.wiu-main').waitFor();
    if(!await at('[data-action=load]').count())await at('.wiu-project summary').click();
    const [fc]=await Promise.all([p.waitForEvent('filechooser'),at('[data-action=load]').click()]);
    await fc.setFiles(file||{name:'demo.wiu.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(workbook.envelope(demo.create())))});
    await at('dialog[open] [data-dialog=apply]').click();await picture().waitFor();await settle();
    if(!file){
      await p.locator('[data-arch-node]:visible').filter({hasText:'p0'}).first().click();
      await action('descend');await at('.drawing-path strong[aria-current=page]').waitFor();
    }
    await openList();
    // Tripwire before entering synchronous full routing, even if a future fixture takes minutes.
    await p.evaluate(()=>{
      const probe=window.probe={count:0},S=window.WIUTopScene,create=S.create;
      S.create=function(...args){
        if(args[1]?.layoutOnly)return create.apply(this,args);
        probe.count++;throw Error('Unexpected pin routing');
      };
      probe.restore=()=>{S.create=create};
    });
    await pick(0);await screenshot('child');
    const n=await p.locator(rows+':visible').count();
    if(n>1)await pick(n-1,true);
    if(!file){
      for(let i=0;i<5;i++)await action('in');
      await settle();await pick(0);await pick(1);await action('fit');await settle();
      await pick(0);
      assert.ok(await at('[data-arch-action=descend]').isEnabled());
      await at('.h-inst [data-action=h-in]').click();await settle();
      assert.equal(await at('.drawing-path strong[aria-current=page]').innerText(),'u_ctrl');
      await action('ascend');await settle();assert.equal(await at('.drawing-path strong[aria-current=page]').innerText(),'p0');
      await action('ascend');await settle();await openList();await pick(0,true);await pick(1);await screenshot('root');
    }
    await p.evaluate(()=>window.probe.restore());assert.deepEqual(errors,[]);
    if(!file){
      const before=await get();
      await at('[data-action=wb-graph]').click();
      await at('.wb-canvas-scroll').waitFor();await openList();
      const target=p.locator(rows+':visible').nth(2),id=await target.getAttribute('data-id');
      await target.click();await settle();
      await p.waitForFunction(id=>document.activeElement?.dataset.graphDrag===id,id);
      assert.deepEqual(await get(),before);assert.deepEqual(errors,[]);
      console.log('PASS',width,'explicit pin view locates the requested block');
    }
  }finally{await ctx.close()}
}
(async()=>{const b=await chromium.launch({channel:'chrome'});try{for(const w of [1440,1280])await run(b,w)}finally{await b.close()}})().catch(e=>{console.error(e.stack);process.exitCode=1});

