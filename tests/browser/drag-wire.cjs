'use strict';
// Playwright. Dragging from a handle uses exactly the same inline editor as A.
const {chromium}=require('playwright'),path=require('node:path'),assert=require('node:assert/strict');
const site=require('node:url').pathToFileURL(path.resolve(process.argv[2])).href;
async function run(b,width){
 const p=await b.newPage({viewport:{width,height:width===1440?900:width===1024?700:720},locale:'zh-TW',offline:true});
 const errors=[],key=k=>p.keyboard.press(k),wait=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 p.setDefaultTimeout(8000);
 const one=s=>p.locator(s+':visible').first(),inline=one('.inline168 input'),block=s=>p.locator('[data-arch-node]').filter({hasText:s}).first();
 const get=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
 const shot=name=>process.env.WIU_SCREENSHOTS&&p.screenshot({path:path.join(process.env.WIU_SCREENSHOTS,name+'-'+width+'.png')});
 const center=async l=>{const r=await l.boundingBox();return [r.x+r.width/2,r.y+r.height/2]};
 let count=0;
 async function accept(s){await inline.waitFor();await p.keyboard.insertText(s);await key('Enter');count+=2;await wait()}
 async function drag(from,to,side='right',cancel=false){
  await block(from).hover();const h=one('[data-wire-handle='+side+']');await h.waitFor();
  assert.equal(await p.locator('[data-wire-handle]:visible').count(),2);
  const r=await h.boundingBox();assert.ok(r.width>=16&&r.height>=16);
  const ok=await block(from).evaluate(n=>{
   const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
   const protectedItems=[...n.querySelectorAll('text,[data-arch-resize]'),...document.querySelectorAll('.object-actions')];
   return [...document.querySelectorAll('[data-wire-handle]')].every(d=>!protectedItems.some(el=>overlap(d.getBoundingClientRect(),el.getBoundingClientRect())));
  });assert.ok(ok,'clear of labels, actions and resize');
  if(from==='CPU'&&to==='DDR')await shot('wire-hover');
  await p.mouse.move(...await center(h),{steps:8});await p.mouse.down();
  const end=to?await center(block(to)):[270,154];
  await p.mouse.move(...end,{steps:12});
  await one('.wire-preview').waitFor();
  assert.equal(await p.locator('.wire-destination').count(),to?1:0);
  if(to){assert.ok(await block(to).evaluate(n=>n.classList.contains('wire-destination')));if(from==='CPU'){
   const line=await one('.wire-preview').boundingBox(),dest=await block(to).boundingBox();
   assert.ok(Math.abs(line.x+line.width-dest.x)<3,'preview stops at the block edge');
   await shot('wire-drag')
  }}
  if(cancel)await key('Escape');
  await p.mouse.up();await wait();count++;
  assert.equal(await p.locator('.wire-preview,.wire-destination').count(),0);
 }
 try{
  await p.goto(site);await one('.welcome').waitFor();
  assert.match(await one('.welcome').innerText(),/雙擊空白處加方塊，從方塊邊緣拖出連線/);
  for(const n of ['CPU','DDR','DMA']){await one('.tool-stack [data-action=arch-add]').click();count++;await accept(n)}
  await p.mouse.move(10,10);assert.equal(await p.locator('[data-wire-handle]:visible').count(),0);
  const base=await get();
  await drag('CPU','DDR');await accept('AXI[127:0]');const first=await get();
  await drag('DMA','DDR','left');await accept('irq');
  const q=await get(),links=q.workbook.sketchLinks;
  assert.equal(count,15);assert.equal(q.instances.length,3);
  assert.deepEqual(links.map(l=>[l.label??l.name,l.width??null]),[['AXI',128],['irq',null]]);
  const ids=base.instances.map(i=>i.id);
  assert.deepEqual(links.map(l=>[l.from,l.to]),[[ids[0],ids[1]],[ids[2],ids[1]]]);
  console.log(width,count,'actions: 3 blocks, 2 named links');await shot('wire-done');
  await key('Control+z');await wait();assert.deepEqual(await get(),first);
  await key('Control+y');await wait();assert.deepEqual(await get(),q);
  await drag('CPU',null);assert.equal(await inline.count(),0);assert.deepEqual(await get(),q);
  await drag('DMA','CPU','left',true);assert.equal(await inline.count(),0);assert.deepEqual(await get(),q);
  await drag('DDR','DMA');await inline.waitFor();await key('Escape');await wait();assert.deepEqual(await get(),q);
  const box=await block('DDR').boundingBox(),x=box.x+2,y=box.y+box.height*.26;
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y+55,{steps:9});await p.mouse.up();await wait();
  assert.ok(Math.abs((await block('DDR').boundingBox()).y-box.y)>12,'drag along edge moves block');
  assert.deepEqual((await get()).workbook.sketchLinks,links);await key('Control+z');await wait();assert.deepEqual(await get(),q);
  assert.deepEqual(errors,[]);console.log('PASS',width,'both sides, hover, preview, destinations, undo, redo, empty drop, Esc, edge move');
 }finally{await p.context().close()}
}
(async()=>{const b=await chromium.launch({channel:'chrome'});try{for(const w of [1440,1280,1024])await run(b,w)}finally{await b.close()}})().catch(e=>{console.error(e.stack.slice(0,700));process.exitCode=1});

