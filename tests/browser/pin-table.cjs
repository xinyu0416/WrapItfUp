'use strict';
// node tests/browser/pin-table.cjs [offline.html] [soc_full.v]
// The user-provided SoC stays local. Sorting is injected into the projection
// because the sheet intentionally has no sort UI. No project is mutated by QA.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {isDeepStrictEqual:same}=require('node:util'),{chromium}=require('playwright');
const file=path.resolve(process.argv[2]||path.join(__dirname,'../../preview/WrapItfUp-r'+require('../../src/release').number+'-offline.html'));
const fixture=path.resolve(process.argv[3]||path.join(__dirname,'../../../review175/cases/soc_full.v'));
assert.ok(fs.existsSync(fixture),'Pass the soc_full.v fixture as the second argument');
const keyOf=c=>c.instance+'::'+c.port;
async function check(browser,width){
 const context=await browser.newContext({offline:true,locale:'zh-TW',viewport:{width,height:width===1440?900:720}});
 const page=await context.newPage(),errors=[];
 page.setDefaultTimeout(17000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 const one=s=>page.locator(s+':visible').first(),wait=(n=125)=>page.waitForTimeout(n);
 const click=async s=>{await one(s).click();await wait()};
 const key=async k=>{await page.keyboard.press(k);await wait()};
 const data=()=>page.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
 const rerender=async()=>{await page.evaluate(()=>window.__WIU_ASSEMBLY__.render());await wait(240)};
 const row=id=>page.locator('tr[data-row-key="'+id+'"]');
 const box=one('.r146-table-box'),table=one('.r132-review-table');
 const field=id=>row(id).locator('input[data-connection]');
 const dialog=one('dialog[open]');
 const apply=()=>click('dialog[open] [data-dialog=apply]');
 const pass=(...args)=>console.log('PASS',width,...args);
 const screenshot=async name=>{if(process.env.WIU_SCREENSHOTS)await page.screenshot({path:path.join(process.env.WIU_SCREENSHOTS,'sheet-'+name+'-'+width+'.png')})};
 let original;
 const clean=async msg=>assert.ok(same(await data(),original),msg+' changed the project');
 const fieldText=async(id,expr)=>{await field(id).click();await field(id).fill(expr);await wait();await clean('typing '+id)};
 const assertDraft=async(id,expr)=>{
  const actual=await page.evaluate(()=>[document.activeElement?.dataset.connection,document.activeElement?.value]);
  assert.deepEqual(actual,[id,expr],'lost pin or draft after changing the projection');
  await clean('draft for '+id);
 };
 const undo=async(id,expr,newNet=false)=>{
  await wait(240);
  const updated=await data(),expected=structuredClone(original.connections),selected=expected.find(c=>keyOf(c)===id);
  assert.ok(selected&&selected.expr!==expr,'fixture must actually change '+id);
  selected.expr=expr;
  const diff=updated.connections.filter((c,i)=>!same(c,expected[i])).map(keyOf);
  assert.deepEqual(diff,[],'wrong connection changed or draft not applied');
  assert.equal(updated.connections.length,expected.length);
  if(newNet){
   assert.deepEqual(updated.nets.filter(n=>n.name!==expr),original.nets);
   assert.equal(updated.nets.filter(n=>n.name===expr).length,1);
  }else assert.deepEqual(updated.nets,original.nets,'unrelated declaration changed');
  assert.deepEqual(updated.instances,original.instances);assert.deepEqual(updated.modules,original.modules);
  await page.mouse.click(5,5);
  await key('Control+z');await wait(250);await clean('undo '+id);
 };
 const filter=async s=>{await one('#a-filter').fill(s);await wait(350)};
 const edit=async(id,expr,changeView)=>{
   await fieldText(id,expr);await changeView();await assertDraft(id,expr);
   await key('Enter');
   if(await dialog.count())await apply();
   await undo(id,expr);
 };
 try{
  await page.goto(pathToFileURL(file).href);
  await click('[data-action=import-rtl]');
  await page.locator('#r118-intake-files').setInputFiles(fixture);await wait(250);
  await apply();assert.equal(await one('#r166-import-mode').inputValue(),'npu_soc_top');await apply();
  await click('.wiu-rail-primary[data-action=graph-table]');await table.waitFor();
  original=await data();
  const npus=Array.from({length:4},(_,i)=>original.instances.find(v=>v.name==='u_npu'+i).id);
  const target=npus[0]+'::axim_awready';
  assert.equal(original.connections.length,480);assert.equal(await table.getAttribute('aria-rowcount'),'481');
  assert.ok(await table.locator('tbody tr[data-row-key]').count()<480,'virtualized fixture');
  await row(target).waitFor();await screenshot('pins');pass('loaded 480 connected pins');
  for(const [label,cell] of Object.entries({
   owner:row(target).locator('td:nth-child(2) .r132-instance').first(),
   pin:row(target).locator('td:nth-child(2) strong').first(),
   direction:row(target).locator('[data-port-direction] span').first(),
   width:row(target).locator('td:nth-child(4) .a-mono').first(),
   status:row(target).locator('[data-row-status] span').first(),
   header:table.locator('thead th').nth(5)
  })){
   await cell.dblclick();await page.keyboard.type('16');await key('Enter');await clean(label);
   assert.equal(await page.locator('input[data-connection]:focus,#pt-inline-value,dialog[open]').count(),0,label+' captured input');
  }
  pass('noneditable row names, direction, width, status and column header');
  await filter('axim_awready');
  const filtered=npus[2]+'::axim_awready';
  await row(filtered).waitFor();assert.ok(await table.locator('tbody tr[data-row-key]').count()<20);
  await edit(filtered,'npu3_axi_awready',async()=>{});
  pass('filtered sheet',filtered);
  const index=()=>row(target).evaluate(el=>el.rowIndex);
  const firstIndex=await index();
  // Reorder only the visible list, retaining the same project and object IDs.
  await edit(target,'npu1_axi_awready',async()=>{
    await page.evaluate(()=>{
     const model=window.WIUNetReview,project=model.tableProjection;
     model.tableProjection=(...args)=>{
       const out=project(...args);
       return {...out,visible:[...out.visible].sort((a,b)=>b.key.localeCompare(a.key))};
     };
     try{window.__WIU_ASSEMBLY__.render()}finally{model.tableProjection=project}
    });
    await wait(250);assert.notEqual(await index(),firstIndex,'row order must actually change');
  });
  pass('edited pin moved to another sorted row during redraw',target);
  await filter('');await rerender();
  const jump=async y=>{await box.evaluate((e,y)=>{e.scrollTop=e.scrollHeight*y},y);await wait(320)};
  await jump(.72);
  const scrolled=await table.locator('tbody tr[data-row-key]').evaluateAll(ns=>{
    const box=ns[0].closest('.r146-table-box').getBoundingClientRect();
    return ns.find(n=>{const r=n.getBoundingClientRect();return r.y>box.y+55&&r.bottom<box.bottom&&n.querySelector('[data-port-direction="input"]')&&n.children[3].innerText.trim()==='1 bit'&&n.querySelector('[data-connection]').value!=='clk_sys'})?.dataset.rowKey;
  });
  assert.ok(scrolled,'a single-bit input in the scrolled window');
  assert.ok(Number(await row(scrolled).getAttribute('data-n'))>240,'must edit below the midpoint');
  await edit(scrolled,'clk_sys',async()=>{await jump(0);assert.equal(await box.evaluate(el=>el.scrollTop),0)});
  pass('scrolled virtual sheet during editing',scrolled);
  await jump(0);await filter('axim_awready');
  await edit(target,'npu2_axi_awready',rerender);
  pass('draft persisted across redraw');
  const confirm=async(mode,expr,open)=>{
    for(const accept of [false,true]){
      await open();await clean(mode+' preview');await dialog.waitFor();
      assert.ok((await dialog.innerText()).includes('u_npu0.axim_awready'),mode+' preview lost the selected pin');
      if(!accept){await key('Escape');await clean(mode+' cancel');if(await page.locator('[data-session-input]:focus').count())await key('Escape')}
      else {await apply();await undo(target,expr,mode==='new')}
    }
    pass(mode,'confirmation, cancel, accept, complete undo');
  };
  await confirm('new','test_input_qa',async()=>{await fieldText(target,'test_input_qa');await key('Enter')});
  await confirm('constant',"1'b1",async()=>{
    await row(target).locator('[data-binding-mode]').selectOption('constant');
    await one('#a-constant').fill("1'b1");await apply();
  });
  await confirm('NC','',async()=>{await row(target).locator('[data-binding-mode]').selectOption('open')});
  await filter('');
  await one('[data-table169]').selectOption('cards');
  await one('#a-instance-filter').selectOption(npus[0]);await wait(180);
  await click('[data-action=ux-pin][data-id="'+target+'"]');
  await confirm('one-at-a-time NC','',async()=>click('[data-action=connection-choice][data-kind=open][data-id="'+target+'"]'));
  await click('[data-action=ux-connection-view][data-kind=table]');
  await one('[data-table169]').selectOption('multi');await one('#pt-module').selectOption('npu_cluster_wrapper');
  await one('#pt-search').fill('axim_awready');
  const multi=page.locator('.pt-grid tbody tr').filter({hasText:'axim_awready'});
  assert.equal(await multi.count(),1);
  for(const [value,expr] of [['npu3_axi_awready','npu3_axi_awready'],["1'b1","1'b1"],['NC','']]){
   for(const accept of [false,true]){
    await multi.locator('td[data-c="2"]').dblclick();
    const input=one('#pt-inline-value');
    assert.equal(await input.getAttribute('aria-label'),'u_npu2.axim_awready');
    await input.fill(value);await clean('multi typing');
    if(value==='npu3_axi_awready'){
     await rerender();
     assert.deepEqual(await page.evaluate(()=>[document.activeElement.getAttribute('aria-label'),document.activeElement.value]),['u_npu2.axim_awready',value]);
     await clean('multi redraw');if(!accept)await screenshot('multi');
    }
    if(value==='npu3_axi_awready'){
     if(!accept){await key('Escape');await clean('multi cancel after redraw')}
     else{
      await key('Tab');assert.equal(await dialog.count(),0,'existing line must apply without confirmation');
      await undo(filtered,expr);
     }
     continue;
    }
    await key('Tab');await clean('multi must not commit before confirmation');
    await dialog.waitFor();
    assert.ok((await dialog.innerText()).includes('u_npu2.axim_awready'),'wrong multi confirmation target');
    if(!accept){await key('Escape');await clean('multi cancel');if(await page.locator('#pt-inline-value').count())await key('Escape')}
    else {await apply();await undo(filtered,expr)}
   }
   pass('multi filtered column, cancel, complete undo',value,value==='npu3_axi_awready'?'direct':'confirmed');
  }
  assert.deepEqual(errors,[]);pass('no console errors');
 }catch(e){console.error('At failure:',width,await page.evaluate(()=>({focus:document.activeElement?.outerHTML.slice(0,220),dialog:document.querySelector('dialog[open]')?.innerText?.slice(0,250)})),errors);throw e}
 finally{await context.close()}
}
(async()=>{const b=await chromium.launch({channel:'chrome'});try{for(const width of (process.env.WIU_WIDTH?[Number(process.env.WIU_WIDTH)]:[1440,1280]))await check(b,width)}finally{await b.close()}})()
 .catch(e=>{console.error(e.stack?.slice(0,1100));process.exitCode=1});

