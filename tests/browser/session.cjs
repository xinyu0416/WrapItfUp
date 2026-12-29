'use strict';
const controls=require('./helpers/controls.cjs');
// Real mouse, two independent presses. Run with Chrome and Playwright.
const {chromium}=require('playwright'), assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const site=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../../preview/WrapItfUp-r'+require('../../src/release').number+'-offline.html'))).href;
async function run(browser,width){
 const context=await browser.newContext({offline:true,locale:'zh-TW',viewport:{width,height:width===1280?720:900}});
 try{
  const p=await context.newPage(),errors=[];
  p.setDefaultTimeout(6000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
  const tick=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  const draw=async()=>{await p.evaluate(()=>window.__WIU_ASSEMBLY__.render());await tick()};
  const data=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
  const shot=async name=>{if(process.env.WIU_SCREENSHOTS)await p.screenshot({path:path.join(process.env.WIU_SCREENSHOTS,name+'-'+width+'.png')})};
  const one=s=>p.locator(s+':visible').first(),inline=one('.inline168 input');
  const block=name=>p.locator('[data-arch-node]').filter({hasText:name}).first();
  let count=0;
  const click=async loc=>{await loc.click();count++;await tick()};
  const key=async k=>{await p.keyboard.press(k);count++;await tick()};
  const type=async name=>{await inline.waitFor();await p.keyboard.insertText(name);count++};
  await p.goto(site);await one('[data-action=arch-add]').waitFor();await tick();
  for(const n of ['CPU Core','DDR 控制器','DMA']){
   await click(one('[data-action=arch-add]'));
   const blank=await data(),id=blank.instances.at(-1).id;
   await type(n);await key('Enter');
   const viaMCP=require('../../mcp/drawing170').batch(blank,[{op:'renameBlock',block:id,name:n}]);
   assert.deepEqual(viaMCP.errors,[]);assert.deepEqual(await data(),viaMCP.project,'same first name in UI and MCP');
  }
  await key('a');
  for(const [a,b,text] of [['CPU Core','DDR 控制器','AXI 128b'],['DDR 控制器','DMA','irq']]){
   await click(block(a));await click(block(b));await type(text);await key('Enter');
  }
  const before=await data();
  assert.equal(count,18);assert.equal(before.instances.length,3);
  assert.deepEqual(before.workbook.sketchLinks.map(l=>l.label??l.name),['AXI','irq']);
  console.log(width,count,'actions: 3 named blocks, 2 named links');await shot('drawing');
  await key('s');await key('Escape');
  const id=Object.keys(before.workbook.displayNames.blocks).find(id=>before.workbook.displayNames.blocks[id]==='CPU Core');
  await key('d');await click(block('CPU Core'));await inline.fill('主處理器');
  await key('Enter');
  const mcp=require('../../mcp/drawing170').batch(before,[{op:'renameBlock',block:id,name:'主處理器'}]);
  assert.deepEqual(await data(),mcp.project);
  await key('Control+z');assert.deepEqual(await data(),before);await key('s');await key('Escape');
  const press=async (loc,ms,redraw)=>{
   const r=await loc.boundingBox();assert.ok(r);const x=r.x+r.width/2,y=r.y+r.height/2;
   await p.mouse.move(x,y);
   await p.mouse.down();await p.mouse.up();
   const start=Date.now();
   if(redraw)await draw();
   await p.waitForTimeout(Math.max(0,ms-(Date.now()-start)));
   await p.mouse.down({clickCount:2});await p.mouse.up({clickCount:2});await tick();
  };
  for(const redraw of [false,true])for(const ms of [150,300,450]){
   await press(block('CPU Core').locator('text').first(),ms,redraw);
   assert.equal(await inline.inputValue(),'CPU Core');
   await inline.fill('CPU 改名 '+ms);
   await draw();
   assert.equal(await inline.inputValue(),'CPU 改名 '+ms);
   await key('Enter');
   const expect=structuredClone(before);expect.workbook.displayNames.blocks[id]='CPU 改名 '+ms;
   assert.deepEqual(await data(),expect);
   await key('Control+z');assert.deepEqual(await data(),before);
   console.log('rename + undo',width,ms,'ms, redraw between presses',redraw);
  }
  const label=one('[data-arch-part=width]');
  await click(label);await controls.details(p,'Enter');
  const w=one('[data-wire171=width]'),n=one('[data-wire171=label]');
  await w.fill('abc');await draw();assert.equal(await w.inputValue(),'abc');assert.equal(await n.inputValue(),'AXI');
  assert.ok(await w.evaluate(el=>el===document.activeElement));
  await key('Control+s');assert.equal(await w.getAttribute('aria-invalid'),'true');await shot('invalid');await key('Escape');
  await n.fill('新名稱');await draw();assert.equal(await n.inputValue(),'新名稱');assert.equal(await w.inputValue(),'128');
  await key('Escape');await key('Escape');assert.deepEqual(await data(),before);
  await block('CPU Core').dblclick();await inline.fill('第一個');await draw();
  const [dl]=await Promise.all([p.waitForEvent('download'),key('Control+s')]);
  const saved=JSON.parse(fs.readFileSync(await dl.path(),'utf8')).project;
  assert.equal(saved.workbook.displayNames.blocks[id],'第一個');assert.deepEqual(saved,await data());
  await key('Control+z');assert.deepEqual(await data(),before);
  const paper=one('[data-group-picture]');
  await paper.dblclick({position:{x:28,y:94}});await tick();
  assert.ok(await inline.isVisible(),'blank double click starts block naming');
  assert.equal((await data()).instances.length,before.instances.length+1);
  await key('Escape');await key('Control+z');assert.deepEqual(await data(),before);
  await controls.quickLink(p);assert.ok(await one('#wiu-link-expr').isVisible(),'quick link from layer menu');
  await key('Escape');assert.deepEqual(await data(),before);
  assert.deepEqual(errors,[]);
  console.log('PASS',width,'draft isolation, save, quick link, console clean');
 }finally{await context.close()}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{for(const w of [1440,1280])await run(browser,w)}finally{await browser.close()}})().catch(e=>{console.error(e.stack?.slice(0,1600)||e);process.exitCode=1});
