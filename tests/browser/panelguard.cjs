'use strict';
const controls=require('./helpers/controls.cjs');
// Requires Playwright in the test environment and Chrome. From project root:
// node tests/browser/panelguard.cjs [optional-path-to-offline-html]
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const version=require('../../package.json').version.split('.')[1];
const file=process.argv[2]||path.join(__dirname,'../../preview/WrapItfUp-r'+version+'-offline.html');
const site=pathToFileURL(path.resolve(file)).href;

async function test(browser,width,kind,delay){
  const context=await browser.newContext({offline:true,locale:'zh-TW',viewport:{width,height:width===1280?720:900}});
  try{
    const page=await context.newPage(),errors=[];
    page.setDefaultTimeout(45000);
    page.on('pageerror',err=>errors.push(err.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    const get=()=>page.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
    const rects=()=>page.locator('[data-arch-node] rect').evaluateAll(ns=>ns.map(n=>['x','y','width','height'].map(k=>n.getAttribute(k))));
    const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    const first=s=>page.locator(s+':visible').first();
    const sketch=kind.startsWith('six');
    await page.goto(site);
    await page.locator('body:not([data-wiu-boot])').waitFor({state:'attached'});
    if(sketch){
      for(const text of ['CPU','NPU','DMA','BUS','DDR','SRAM']){
        await first('[data-action=arch-add]').click();
        await first('.inline168 input').fill(text);
        await page.keyboard.press('Enter');await settle();
      }
      await page.keyboard.press('s');await page.keyboard.press('Escape');
    }else{
      await controls.template(page);await first('[data-action=group-view]').click();
    }
    const block=page.locator('[data-arch-node]').filter({hasText:sketch?'DMA':'learn_sink'}).first();
    const title=block.locator('text').first(),grip=block.locator('[data-arch-resize]');
    const target=kind==='caption'?page.locator('[data-group-picture] svg text').filter({hasText:/^Top\s+\//}).first():
      kind.includes('grip')?grip:title;
    await target.waitFor();await settle();
    const control={
      'six-grip-add':'[data-pin169-do=add]',
      'six-grip-rtl':'[data-rtl169=block]',
      'six-grip-later':'[data-rtl169=block]',
      'six-grip-child':'button:has-text("建立子圖")'
    }[kind];
    if(control){
      // Keep the historical collision coordinates. Single-click now leaves the
      // panel closed so the same point must still belong to the resize grip.

      await block.click();await controls.details(page);await settle();
      const c=await first('.r141-details '+control).boundingBox();
      await controls.closeDetails(page);await settle();
      const h=await grip.boundingBox();
      await page.keyboard.down('Space');
      await page.mouse.move(width/2,500);await page.mouse.down();
      await page.mouse.move(width/2+c.x+c.width/2-h.x-h.width/2,500+c.y+c.height/2-h.y-h.height/2,{steps:5});
      await page.mouse.up();await page.keyboard.up('Space');await settle();
    }
    const before=await get(),oldRects=await rects();
    const r=await target.boundingBox(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);
    await page.mouse.move(x,y);
    await page.evaluate(()=>{
      const presses=[];
      window._testPresses=presses;
      document.addEventListener('pointerdown',event=>presses.push(event.timeStamp),true);
    });
    const start=Date.now();
    await page.mouse.down();await page.mouse.up();
    if(kind==='six-explicit-panel'){
      // A new position is a deliberate click, even immediately after opening.
      await controls.details(page,'Enter');
      const field=first('.r141-details [data-rtl169=block]');
      await field.click();
      assert.ok(await field.evaluate(n=>document.activeElement===n));
      assert.deepEqual(await get(),before);assert.deepEqual(errors,[]);return;
    }
    // The later press intentionally targets an explicitly opened inspector.
    const later=kind==='six-grip-later';
    if(later)await page.keyboard.press('Enter');
    const rest=delay-(Date.now()-start);
    if(rest>0)await page.waitForTimeout(rest);
    if(control&&!later){
      assert.equal(await first('.r141-details').count(),0);
      assert.ok(await page.evaluate(({x,y})=>!!document.elementFromPoint(x,y)?.closest('[data-arch-resize]'),{x,y}),
        'A second press must still land on the handle, not on a newly opened control');
    }
    if(later)assert.ok(await page.evaluate(({x,y,what})=>{
      const el=document.elementFromPoint(x,y);
      return what==='six-grip-child'?el.closest('button')?.innerText.includes('建立子圖'):
        !!el.closest(what==='six-grip-add'?'[data-pin169-do=add]':'[data-rtl169=block]');
    },{x,y,what:kind}),'The control must be below the second press');
    // Use two separate down/up pairs. Re-resolving the moving locator here
    // would hide the original failure.

    const count=later?1:2;
    await page.mouse.down({clickCount:count});await page.mouse.up({clickCount:count});await settle();
    const times=await page.evaluate(()=>window._testPresses);
    assert.equal(times.length,2);
    const gap=Math.round(times[1]-times[0]);
    console.log('Actual interval',gap,'ms');
    assert.ok(gap>=delay-50 && gap<=delay+100,
      'Invalid timing sample. Expected '+delay+' ms, observed '+gap+' ms. Repeat on an idle machine.');
    assert.deepEqual(await get(),before);
    if(later){
      assert.ok(await first('.r141-details [data-rtl169=block]').evaluate(n=>document.activeElement===n));
      assert.deepEqual(errors,[]);return;
    }
    // The Top frame has its own port sheet. Only node and wire selection
    // defer the inspector until Details or Enter.
    if(kind!=='caption')assert.equal(await first('.r141-details').count(),0);
    assert.equal(await page.locator('dialog[open]').count(),0);
    const rename=kind==='body'||kind==='six-body';
    assert.equal(await page.locator('.inline168 input:visible').count(),rename?1:0);
    assert.equal(await page.evaluate(()=>!!document.activeElement.closest('.r141-details')),false);
    await page.keyboard.insertText('Z9');await page.keyboard.press('Enter');await settle();
    const expected=structuredClone(before),after=await get();
    if(rename){
      const id=sketch?before.instances[2].id:before.instances.find(i=>i.module==='learn_sink').id;
      ((expected.workbook.displayNames??={}).blocks??={})[id]='Z9';
      if(!before.workbook.groupDiagram&&after.workbook.groupDiagram){
        assert.deepEqual(await rects(),oldRects);
        expected.workbook.groupDiagram=after.workbook.groupDiagram;
      }
    }
    assert.deepEqual(after,expected);
    assert.deepEqual(errors,[]);
  }finally{await context.close()}
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const cases=[['caption',150],['body',150],['body',300],['body',450],['grip',150],
      ['six-grip',150],['six-body',450],['six-grip-add',150],['six-grip-child',150],['six-grip-rtl',150],
      ['six-explicit-panel',0],['six-grip-later',750]];
    for(const width of [1280,1440])for(const [kind,delay] of cases){
      console.log(width,kind,delay);
      for(let attempt=1;attempt<=4;attempt++){
        try{await test(browser,width,kind,delay);break}
        catch(err){
          if(attempt===4||!err.message.startsWith('Invalid timing sample.'))throw err;
          console.log('RETRY',attempt,err.message);
        }
      }
    }
    console.log('Inspector targeting passed',cases.length*2,'cases on Chrome',browser.version());
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
