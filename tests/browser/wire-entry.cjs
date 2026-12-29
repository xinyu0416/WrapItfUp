'use strict';
const controls=require('./helpers/controls.cjs');
// node tests/browser/wire-entry.cjs [offline.html]
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const file=path.resolve(process.argv[2]||path.join(__dirname,'../../preview','WrapItfUp-r'+require('../../src/release').number+'-offline.html'));
async function check(browser,locale){
  const context=await browser.newContext({locale,offline:true,viewport:{width:1280,height:720}});
  try{
    const p=await context.newPage(),errors=[];
    p.setDefaultTimeout(8000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
    const data=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
    const one=s=>p.locator(s+':visible').first(),inline=one('.inline168 input');
    const tick=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    const key=async k=>{await p.keyboard.press(k);await tick()};
    const act=async name=>{await one('[data-action="'+name+'"]').click();await tick()};
    const block=name=>p.locator('[data-arch-node]').filter({hasText:name}).first();
    const wire=async()=>{const s=(await data()).workbook.sketchLinks[0];return [s.label??s.name,s.width]};
    await p.goto(pathToFileURL(file).href);
    await p.locator('body:not([data-wiu-boot])').waitFor({state:'attached'});await tick();
    const en=locale==='en-US',english=()=>p.evaluate(()=>document.documentElement.lang==='en');
    if(await english()!==en){
      await controls.project(p,'.studio-lang');await tick();
    }
    assert.equal(await english(),en);
    for(const name of ['CPU','RAM']){
      await act('arch-add');await inline.fill(name);await key('Enter');
    }
    const before=await data();
    await key('a');await block('CPU').click();await tick();await block('RAM').click();
    for(const raw of ['axi_m 64b','axi_m [63:0]','axi_m 64','axi_m[63:0]']){
      await inline.fill(raw);
      assert.equal(await p.locator('.inline168 output').allTextContents().then(v=>v.join('')),'axi_m · 64b');
      assert.deepEqual(await data(),before,'preview must not modify the project');
    }
    await key('Enter');await key('s');await key('Escape');
    assert.deepEqual(await wire(),['axi_m',64]);
    const wired=await data();
    const label=one('[data-arch-edge] [data-arch-part=label]');
    await label.dblclick();await inline.fill('data[7:0]');await key('Enter');
    assert.deepEqual(await wire(),['data',8]);
    await key('Control+z');assert.deepEqual(await data(),wired);await key('Escape');
    await label.dblclick();await inline.fill('AXI Stream 16');await key('Enter');
    assert.deepEqual(await wire(),['AXI Stream',16]);
    await key('Control+z');assert.deepEqual(await data(),wired);await key('Escape');
    await label.click();await tick();await controls.details(p);await one('[data-wire171=label]').fill('AXI 4');await key('Enter');
    assert.deepEqual(await wire(),['AXI 4',64],'panel edits labels literally');
    await key('Escape');await act('graph-table');
    const cell=one('[data-cell170=label]'),bits=one('[data-cell170=width]');
    for(const raw of ['Bus [15:0]','Bus 32b','Bus 64','Bus[7:0]','Bus[63:0]']){
      const expected=raw.includes('[15:0]')?16:raw.includes('[7:0]')?8:raw.endsWith('b')?32:64;
      const previous=await data();
      await cell.fill(raw);await key('Enter');
      assert.deepEqual(await wire(),['Bus',expected]);
      assert.equal(await cell.inputValue(),'Bus');
      assert.equal(await bits.inputValue(),String(expected));
      await key('Control+z');assert.deepEqual(await data(),previous);
    }
    const old=await data();
    await cell.fill('Invalid 0');await key('Enter');
    assert.equal(await cell.getAttribute('aria-invalid'),'true');
    assert.deepEqual(await data(),old);await key('Escape');
    await act('group-view');await controls.quickLink(p);
    for(const raw of ['64','64b','[63:0]']){
      await one('#wiu-link-expr').fill('tx stream rx '+raw);
      assert.equal(await one('.quick-link output').innerText(),'tx → rx · stream · 64b');
    }
    await one('#wiu-link-expr').fill('tx stream[7:0] rx');
    assert.equal(await one('.quick-link output').innerText(),'tx → rx · stream · 8b');
    await one('#wiu-link-expr').fill('tx stream[63:0] rx');
    assert.equal(await one('.quick-link output').innerText(),'tx → rx · stream · 64b');
    await key('Enter');
    // The shared dialog applies asynchronously. Wait for its successful close,
    // not a fixed number of animation frames, before reading the committed net.
    await p.locator('#wiu-link-expr').waitFor({state:'hidden'});
    assert.equal((await data()).nets.find(n=>n.name==='stream').range,'[63:0]');
    assert.deepEqual(errors,[]);
    console.log('PASS',locale,'inline preview, rename, literal label, table, undo, invalid entry, quick wiring');
  }finally{await context.close()}
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'});
  try{for(const locale of ['zh-TW','en-US'])await check(browser,locale)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
