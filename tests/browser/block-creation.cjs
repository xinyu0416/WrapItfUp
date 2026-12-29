'use strict';
// Double-click placement + first name is one history entry. Later labels are independent.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const file=path.resolve(process.argv[2]||path.join(__dirname,'../../preview','WrapItfUp-r'+require('../../src/release').number+'-offline.html'));
async function check(browser,width,height){
  const p=await browser.newPage({locale:'zh-TW',offline:true,viewport:{width,height}});
  try{
    const errors=[];
    p.setDefaultTimeout(9000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
    const state=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
    const tick=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    const key=async k=>{await p.keyboard.press(k);await tick()};
    const canvas=p.locator('[data-group-picture]:visible').first(),input=p.locator('.inline168 input:visible').first();
    await p.goto(pathToFileURL(file).href);
    await p.locator('body:not([data-wiu-boot])').waitFor({state:'attached'});
    const start=p.getByRole('button',{name:/從空白開始畫/}).first();
    await start.click();await start.waitFor({state:'hidden'});
    await canvas.waitFor();await tick();
    const box=await canvas.boundingBox();
    for(const [fx,fy,name] of [[.23,.29,'CPU Core'],[.71,.64,'DDR 控制器']]){
      const before=await state();
      await p.mouse.dblclick(box.x+fx*box.width,box.y+fy*box.height);
      await input.waitFor();await input.fill(name);await key('Enter');
      const after=await state();
      assert.equal(after.instances.length,before.instances.length+1);
      assert.equal(after.workbook.displayNames.blocks[after.instances.at(-1).id],name);
      await key('Control+z');assert.deepEqual(await state(),before,'one undo must remove the block and its name');
      await key('Control+y');assert.deepEqual(await state(),after,'one redo restores the exact named block');
      await p.locator('[data-arch-node]').filter({hasText:name}).first().dblclick();
      await input.fill(name+' v2');await key('Enter');
      assert.equal((await state()).workbook.displayNames.blocks[after.instances.at(-1).id],name+' v2');
      await key('Control+z');assert.deepEqual(await state(),after,'a later rename has independent history');
    }
    assert.deepEqual(errors,[]);console.log('PASS',width,'double-click + name, single undo/redo, subsequent rename independent');
  }finally{await p.context().close()}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{for(const [w,h] of [[1440,900],[1280,720],[1024,700]])await check(browser,w,h)}
  finally{await browser.close()}
})().catch(e=>{console.error(e.stack?.slice(0,950));process.exitCode=1});
