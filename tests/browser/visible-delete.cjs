'use strict';
const controls=require('./helpers/controls.cjs');
// Node tests exercise the model. Here a real browser keeps a live multi-selection
// while a redraw hides an element, then tests an actual layer switch.
const path=require('node:path'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const file=path.resolve(process.argv[2]||path.join(__dirname,'../../preview/WrapItfUp-r'+require('../../src/release').number+'-offline.html'));
async function run(b,width){
 const c=await b.newContext({offline:true,locale:'zh-TW',viewport:{width,height:width===1440?900:720}});
 const p=await c.newPage(),errors=[];
 p.setDefaultTimeout(15000);
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 const tick=()=>p.waitForTimeout(220),one=s=>p.locator(s+':visible').first();
 const key=async k=>{await p.keyboard.press(k);await tick()};
 const data=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
 const click=async (s,modifiers=[])=>{await one(s).click({modifiers});await tick()};
 const box=name=>p.locator('[data-arch-node]:visible').filter({hasText:name}).first();
 try{
  await p.goto(pathToFileURL(file).href);
  await p.locator('body:not([data-wiu-boot])').waitFor({state:'attached'});
  for(const name of ['CPU','RAM','DMA']){
    await click('[data-action=arch-add]');await one('.inline168 input').fill(name);await key('Enter');
  }
  await key('Escape');const original=await data();
  const id=name=>Object.keys(original.workbook.displayNames.blocks).find(i=>original.workbook.displayNames.blocks[i]===name);
  await box('CPU').click({modifiers:['Control']});await tick();
  await box('RAM').click({modifiers:['Shift']});await tick();
  assert.ok(await one('.object-actions [data-arch-action=delete-object]').count());
  // Use the existing DOM nodes and actual Ctrl/Shift inputs. Hide every
  // representation of RAM after selection, without touching the project.
  await p.locator('[data-arch-node]').filter({hasText:'RAM'}).evaluateAll(nodes=>nodes.forEach(n=>n.style.display='none'));
  await key('Delete');
  const after=await data();
  assert.deepEqual(after.instances,original.instances.filter(i=>i.id!==id('CPU')),'a hidden RAM must survive');
  await key('Control+z');assert.deepEqual(await data(),original,'Undo must restore every layout and data field');
  await key('Control+y');assert.deepEqual(await data(),after);
  await key('Control+z');assert.deepEqual(await data(),original);
  // Import a real two-layer drawing with data, clock, and reset groups.
  const rtl='module src(input wire clk,output wire [15:0] q);endmodule\n'+
   'module dst(input wire clk,input wire [15:0] d,input wire [15:0] t,output wire y);endmodule\n'+
   'module pair(input wire clk,output wire done);wire [15:0] BUS,BUS2;\n'+
   'src cpu_inst(.clk(clk),.q(BUS));src dma_inst(.clk(clk),.q(BUS2));dst ddr_inst(.clk(clk),.d(BUS),.t(BUS2),.y(done));\nendmodule\n';
  await click('[data-action=import-rtl]');
  await p.locator('#r118-intake-files').setInputFiles({name:'pair.v',mimeType:'text/plain',buffer:Buffer.from(rtl)});
  await tick();await click('[data-dialog=apply]');await click('[data-dialog=apply]');await tick();
  const before=await data();assert.equal(before.instances.length,3);
  await controls.layer(p,'all');
  await box('dma_inst').click({modifiers:['Control']});await tick();
  await box('cpu_inst').click({modifiers:['Shift']});await tick();
  await controls.layer(p,'path');await key('Delete');
  assert.deepEqual(await data(),before,'Layer changes clear prior selections');
  assert.deepEqual(errors,[]);
  console.log('PASS',width,'Ctrl/Shift, hidden selected block, exact undo/redo, actual layer switch');
 }finally{await c.close()}
}
(async()=>{const b=await chromium.launch({channel:'chrome'});try{for(const w of [1440,1280])await run(b,w)}finally{await b.close()}})().catch(e=>{console.error(e.stack?.slice(0,1100)||e);process.exitCode=1});
