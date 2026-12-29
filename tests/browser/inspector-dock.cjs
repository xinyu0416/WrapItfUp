'use strict';
const controls=require('./helpers/controls.cjs');
// node tests/browser/inspector-dock.cjs <offline.html>
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const site=pathToFileURL(path.resolve(process.argv[2]||'index.html')).href;
async function check(browser,width,height){
  const ctx=await browser.newContext({offline:true,locale:'zh-TW',viewport:{width,height}});
  const p=await ctx.newPage(),errors=[];
  p.setDefaultTimeout(12000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  const one=s=>p.locator(s+':visible').first();
  const block=name=>p.locator('[data-arch-node]:visible').filter({hasText:name}).first();
  const input=one('.inline168 input');
  const key=async k=>{await p.keyboard.press(k);await settle()};
  const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  const project=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
  const view=()=>p.evaluate(()=>{
    const canvas=document.querySelector('[data-group-picture]'),svg=canvas.querySelector('svg');
    const c=canvas.getBoundingClientRect(),panel=document.querySelector('.r141-details')?.getBoundingClientRect();
    const rows=[...canvas.querySelectorAll('[data-arch-node]')].map(el=>{
      const r=el.getBoundingClientRect();
      return {name:el.textContent,x:r.left,y:r.top,right:r.right,bottom:r.bottom};
    });
    return {rows,left:c.left,top:c.top,right:c.right,bottom:c.bottom,panel:panel?.left,scale:svg.getScreenCTM().a,box:svg.getAttribute('viewBox')};
  });
  const fullyInside=(r,v)=>r.x>=v.left-.5&&r.right<=v.right+.5&&r.y>=v.top-.5&&r.bottom<=v.bottom+.5;
  const close=async before=>{
    await controls.closeDetails(p);await settle();
    assert.deepEqual(await view(),before,'Closing the panel restores the exact camera and screen rectangles');
  };
  const inspect=async (item,manual=false)=>{
    const before=await view();
    const target=await item.boundingBox();
    await item.click();await settle();
    assert.equal(await one('.r141-details').count(),0,'One click must not open details');
    assert.deepEqual(await view(),before,'One click moved the camera or drawing');
    await controls.details(p,manual?'Enter':'click');await settle();
    const after=await view();
    assert.ok(after.right<=after.panel+.5,'Panel overlaps the drawing viewport');
    assert.ok(Math.abs(before.scale-after.scale)<1e-5,'Opening details changed the zoom');
    assert.equal(after.rows.length,3);
    const now=await item.boundingBox();
    assert.ok(fullyInside({...now,right:now.x+now.width,bottom:now.y+now.height},after),'Selected object not fully visible');
    if(fullyInside({...target,right:target.x+target.width,bottom:target.y+target.height},after)){
      // A narrower SVG changes float rounding of getBoundingClientRect, even
      // with an unchanged world origin. Require less than 1/1000 CSS pixel.
      for(const [i,row] of before.rows.entries())for(const k of ['x','y','right','bottom']){
        assert.ok(Math.abs(after.rows[i][k]-row[k])<.001,'Unobstructed selection panned '+row.name+' '+k);
      }
    }
    if(manual){
      assert.ok(Math.abs(before.scale-after.scale)<1e-5,'Manual zoom changed');
      assert.ok(fullyInside(after.rows.find(r=>r.name.includes('DMA')),after),'Zoomed block not revealed');
    }else{
      // Only the selected object needs to remain visible at the original zoom.
      // The complete diagram must fit both before selection and after close.
      for(const r of before.rows)assert.ok(fullyInside(r,before),JSON.stringify({r,before}));
    }
    console.log('PASS',width,manual?'manual':'fit',before.scale.toFixed(3),after.scale.toFixed(3),after.panel);
    await close(before);
  };
  try{
    await p.goto(site);await one('[data-action=arch-add]').waitFor();
    for(const name of ['CPU','RAM','DMA']){
      await one('[data-action=arch-add]').click();await input.fill(name);await key('Enter');
    }
    await key('a');await block('CPU').click();await block('RAM').click();
    await input.fill('DATA 32b');await key('Enter');await key('s');await key('Escape');
    const initial=await project();
    await inspect(block('CPU'));
    await inspect(one('[data-arch-edge] [data-arch-part=label]'));
    await one('[data-arch-action=fit]').click();await settle();
    await inspect(block('DMA'));
    const saved=await view();
    await block('CPU').click();await controls.details(p,'Enter');await settle();
    await block('RAM').click();await settle();
    assert.match(await one('.r141-details header strong').innerText(),/RAM/);
    await one('[data-group-picture]').click({position:{x:30,y:90}});await settle();
    assert.ok(await one('.r141-details').isVisible(),'Details must survive a blank click');
    await key('Escape');assert.deepEqual(await view(),saved,'Escape restores the original drawing');
    const r=await block('DMA').boundingBox();
    await p.mouse.move(r.x+r.width/2,r.y+r.height/2);await p.mouse.wheel(0,-170);
    await p.waitForFunction(s=>document.querySelector('[data-group-picture] svg').getScreenCTM().a>s,
      r.width/await block('DMA').evaluate(el=>el.getBBox().width)+.001);
    await settle();await inspect(block('DMA'),true);
    assert.deepEqual(await project(),initial);
    assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{for(const size of [[1440,900],[1280,720],[1024,700]])await check(browser,...size)}
  finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
