'use strict';
const controls=require('./helpers/controls.cjs');
// node tests/browser/sketch-width.cjs [offline.html] [matching-project-root]
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[3]||path.join(__dirname,'../..'));
const {batch}=require(path.join(root,'mcp/drawing170'));
const file=path.resolve(process.argv[2]||path.join(root,'preview','WrapItfUp-r'+require('../../src/release').number+'-offline.html'));
async function run(browser,width){
  const context=await browser.newContext({offline:true,locale:'zh-TW',viewport:{width,height:width===1440?900:720}});
  try{
    const p=await context.newPage(),errors=[],downloads=[];
    p.setDefaultTimeout(14000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
    p.on('download',d=>downloads.push(d.suggestedFilename()));
    const tick=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    const data=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
    const one=s=>p.locator(s+':visible').first(),inline=one('.inline168 input'),panel=one('[data-wire171=width]');
    const act=async name=>{await one('[data-action="'+name+'"]').click();await tick()};
    const key=async name=>{await p.keyboard.press(name);await tick()};
    const redraw=async()=>{await p.evaluate(()=>window.__WIU_ASSEMBLY__.render());await tick()};
    const block=name=>p.locator('[data-arch-node]').filter({hasText:name}).first();
    await p.goto(pathToFileURL(file).href);
    await p.locator('body:not([data-wiu-boot])').waitFor({state:'attached'});await tick();
    for(const name of ['CPU','RAM','DMA']){
      await act('arch-add');await inline.fill(name);await key('Enter');
    }
    await key('a');
    for(const [name,text] of [['RAM','irq'],['DMA','DATA 32b']]){
      await block('CPU').click();await tick();await block(name).click();
      await inline.fill(text);await key('Enter');
    }
    await key('s');await key('Escape');
    const before=await data(),links=before.workbook.sketchLinks,id=links[1].id;
    assert.deepEqual(links.map(s=>[s.label??s.name,s.width]),[['irq',null],['DATA',32]]);
    const part=(i,key)=>one('[data-arch-edge*="'+links[i].id+'"] [data-arch-part='+key+']');
    const bits=part(1,'width'),title=part(1,'label');
    assert.equal(await part(0,'width').count(),0);
    const expected=(n,label)=>{
      const copy=structuredClone(before),target=copy.workbook.sketchLinks[1];
      target.width=n;if(label!==undefined)target.label=label;
      return copy;
    };
    const verify=async (via,n,label)=>{
      assert.deepEqual(await data(),expected(n,label),via+' must change only the intended fields');
      if(via!=='table'){
        if(n===null)assert.equal(await bits.count(),0,'Cleared width must not render as 1b');
        else assert.equal((await bits.textContent()).trim(),n+'b');
      }
      await key('Control+z');
      assert.deepEqual(await data(),before,via+' must undo completely in one step');
      console.log('PASS',width,via,label||'',n??'unset','full project and single undo');
    };
    const attempts=[
      ['Ctrl+S',()=>key('Control+s')],
      ['Save',()=>act('save')],
      ['Export',()=>p.locator('summary:visible').filter({hasText:/^匯出$/}).click()],
      ['Table',()=>act('graph-table')],
      ['Arrange',()=>act('reset-layout')],
      ['Outside',()=>block('CPU').click()]
    ];
    for(const entry of ['panel','canvas']){
      const field=entry==='panel'?panel:inline;
      if(entry==='panel'){await bits.click();await controls.details(p)}else await bits.dblclick();
      await field.fill('abc');await redraw();
      assert.equal(await field.inputValue(),'abc');
      for(const [name,run] of attempts){
        await run();await tick();
        assert.equal(await field.inputValue(),'abc',entry+' '+name+' lost input');
        assert.equal(await field.getAttribute('aria-invalid'),'true',entry+' '+name+' missing invalid state');
        assert.ok(await field.evaluate(el=>el===document.activeElement),entry+' '+name+' lost focus');
        assert.match((await p.locator('[role=alert]:visible').allTextContents()).join(' '),/正整數|位寬|width/i);
        assert.equal(await p.locator('details[open]>summary:visible').filter({hasText:/^匯出$/}).count(),0);
        assert.ok(await bits.isVisible());assert.deepEqual(downloads,[]);assert.deepEqual(await data(),before);
      }
      await key('Escape');await key('Escape');assert.deepEqual(await data(),before);
      console.log('PASS',width,entry,'abc blocked',attempts.map(a=>a[0]).join(', '));
    }
    // F2 on a selected edge opens the combined label + width editor.
    await title.click();await tick();await key('F2');
    assert.equal(await inline.inputValue(),'DATA 32b');
    await inline.fill('AXI 0b');await key('Enter');
    assert.equal(await inline.getAttribute('aria-invalid'),'true');
    assert.equal(await inline.inputValue(),'AXI 0b');assert.deepEqual(await data(),before);
    await inline.fill('AXI 128b');await redraw();assert.equal(await inline.inputValue(),'AXI 128b');
    assert.deepEqual(await data(),before);await key('Enter');
    await verify('combined',128,'AXI');await key('Escape');
    for(const n of [64,null]){
      const raw=n===null?'':String(n);
      await bits.dblclick();await inline.fill(raw);await key('Enter');
      await verify('canvas',n);await key('Escape');
      await bits.click();await controls.details(p);await panel.fill(raw);await redraw();
      assert.equal(await panel.inputValue(),raw);assert.equal(await one('[data-wire171=label]').inputValue(),'DATA');
      await key('Enter');await verify('panel',n);await key('Escape');
    }
    await act('graph-table');
    const cell=i=>one('[data-sketch170="'+links[i].id+'"] [data-cell170=width]');
    assert.equal(await cell(0).inputValue(),'');
    for(const n of [64,null]){
      const raw=n===null?'':String(n);
      await cell(1).fill(raw);await key('Enter');assert.equal(await cell(1).inputValue(),raw);
      await verify('table',n);
    }
    await cell(1).fill('abc');
    for(const [name,run] of [...attempts.slice(0,2),['Diagram',()=>act('group-view')]]){
      await run();await tick();
      assert.deepEqual(downloads,[],'table '+name+' downloaded a project with invalid text');
      assert.ok(await cell(1).isVisible(),'table '+name+' left the invalid cell');
      assert.equal(await cell(1).inputValue(),'abc','table '+name+' lost invalid input');
      assert.equal(await cell(1).getAttribute('aria-invalid'),'true','table '+name+' missing invalid state');
      assert.ok(await cell(1).evaluate(el=>el===document.activeElement),'table '+name+' lost focus');
      assert.match((await p.locator('.sketch170 [role=status],.sketch170 [role=alert]').allTextContents()).join(' '),/正整數|位寬|width/i);
      assert.deepEqual(await data(),before);
    }
    await key('Escape');assert.equal(await cell(1).inputValue(),'32');
    console.log('PASS',width,'table abc blocked Ctrl+S, Save, Diagram');
    await act('group-view');await part(0,'label').click();await tick();await controls.details(p);
    await panel.click();await key('Enter');
    assert.deepEqual(await data(),before,'Enter without specifying width must leave null untouched');
    assert.equal(await part(0,'width').count(),0);
    await key('Escape');await part(0,'label').click();await tick();await controls.details(p);await panel.fill('1');await key('Enter');
    const explicit=structuredClone(before);explicit.workbook.sketchLinks[0].width=1;
    assert.deepEqual(await data(),explicit,'An explicit 1 must be distinguishable from no input');
    assert.equal((await part(0,'width').textContent()).trim(),'1b');
    await key('Control+z');assert.deepEqual(await data(),before);
    console.log('PASS',width,'unset width remains unset after Enter, explicit 1b saved and undone');
    assert.deepEqual(downloads,[]);assert.deepEqual(errors,[]);
    console.log('PASS',width,'no downloads, no console errors');
    for(const [n,label] of [[64],[null],[128,'AXI']]){
      const command={op:'editWire',wire:id,width:n};if(label!==undefined)command.name=label;
      const out=batch(before,[command]);
      assert.deepEqual(out.errors,[]);
      assert.deepEqual(out.project,expected(n,label),'MCP must exactly match UI');
    }
    const invalid=batch(before,[{op:'editWire',wire:id,width:0,name:'AXI'}]);
    assert.ok(invalid.errors.length);assert.deepEqual(invalid.project,before);
    console.log('PASS',width,'MCP exact match including unset width and combined edits, invalid edits atomic');
  }finally{await context.close()}
}
(async()=>{
  const b=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'});
  try{
    console.log(file,b.version());
    for(const w of [1440,1280]){
      try{await run(b,w)}catch(e){console.error('FAIL',w,e.stack?.slice(0,1400)||e);process.exitCode=1}
    }
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
