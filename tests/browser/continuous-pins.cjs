'use strict';
// node tests/browser/continuous-pins.cjs <offline.html> <soc_full.v>
// Import the user's original file. Only remove the four bindings in the
// unconnected fixture. After setup all edits use Chrome keyboard and mouse.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {isDeepStrictEqual:same}=require('node:util');
const file=path.resolve(process.argv[2]||'preview/WrapItfUp-r'+require('../../src/release').number+'-offline.html');
const fixture=path.resolve(process.argv[3]||path.join(__dirname,'../../../review175/cases/soc_full.v'));
const existing=['clk_sys','rst_sys_n','clk_sys','rst_sys_n'];
const newNames=['fresh_cpu_input','gate_dma_local','buffer_valid_req','phy_aw_temp'];
const pressNames=['mouse','Enter'];
async function run(b,width){
 const ctx=await b.newContext({viewport:{width,height:width===1440?900:720},locale:'zh-TW',offline:true});
 const p=await ctx.newPage(),fail=[],errors=[];
 p.setDefaultTimeout(9000);
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 const one=s=>p.locator(s+':visible').first(),k=v=>p.keyboard.press(v);
 const read=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
 const focus=()=>p.evaluate(()=>document.activeElement.dataset.connection||document.activeElement.tagName);
 const field=id=>p.locator('input[data-connection="'+id+'"]');
 const modal=p.locator('dialog[open]');
 const ready=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
 const apply=async how=>{
   if(how==='mouse')await one('dialog[open] [data-dialog=apply]').click();
   else await k('Enter');
   await modal.waitFor({state:'hidden'});await ready();
 };
 const replace=async v=>{await k('Control+a');await p.keyboard.type(v)};
 const shot=async n=>{if(process.env.WIU_SCREENSHOTS)await p.screenshot({path:path.join(process.env.WIU_SCREENSHOTS,n+'-'+width+'.png')})};
 await p.goto(pathToFileURL(file).href);
 await one('[data-action=import-rtl]').click();
 await p.locator('#r118-intake-files').setInputFiles(fixture);
 await one('dialog[open] [data-dialog=apply]').click();
 assert.equal(await one('#r166-import-mode').inputValue(),'npu_soc_top');await apply('mouse');
 await one('.wiu-rail-primary[data-action=graph-table]').click();
 const base=await read();assert.equal(base.connections.length,480);
 const ids=Array.from({length:4},(_,i)=>base.instances.find(v=>v.name==='u_npu'+i).id+'::axim_awready');
 const id=c=>c.instance+'::'+c.port,exprs=proj=>ids.map(key=>proj.connections.find(c=>id(c)===key)?.expr);
 const other=proj=>proj.connections.filter(c=>!ids.includes(id(c)));
 const blank={...base,connections:other(base)};
 let first=true;
 async function setup(bound){
   if(!first){
     if(await modal.count()){await k('Escape');await ready()}
     await k('Escape');
     await p.evaluate(q=>window.__WIU_ASSEMBLY__.loadProject(q),bound?base:blank);
   }
   first=false;
   if(await one('#a-filter').inputValue()){
     await one('#a-filter').fill('');
     await p.locator('.r132-review-table[aria-rowcount="481"]').waitFor();
   }
   await one('#a-filter').fill('awready');
   await p.waitForFunction(()=>{
     const fields=[...document.querySelectorAll('.r132-review-table input[data-connection]')];
     return fields.length===12&&fields.every(f=>f.dataset.connection.includes('awready'));
   });
   await ready();
   const initial=await read();
   assert.deepEqual(exprs(initial),exprs(bound?base:blank),'fixture bindings');
   return initial;
 }
 async function test(name,fn){
   try{await fn();console.log('PASS',width,name)}
   catch(e){fail.push(name);console.log('FAIL',width,name,e.message.slice(0,175),await focus())}
 }
 await test('four clk_sys, Tab only after selecting the first row',async()=>{
   const old=await setup(true),values=exprs(old);
   await field(ids[0]).click();await k('Control+a');
   for(let i=0;i<4;i++){
     const selected=await p.evaluate(()=>{const f=document.activeElement;return [f.dataset.connection,f.selectionStart,f.selectionEnd,f.value?.length]});
     assert.deepEqual(selected,[ids[i],0,values[i].length,values[i].length]);
     await p.keyboard.type('clk_sys');await k('Tab');assert.equal(await modal.count(),0);
     values[i]='clk_sys';
     const now=await read();
     assert.deepEqual(exprs(now),values);assert.ok(same(other(now),other(old)));
     assert.deepEqual(now.nets,old.nets);
   }
   await shot('awready-four');
   for(let i=0;i<4;i++){await k('Control+z');await ready()}
   assert.ok(same(await read(),old),'4 distinct undos');
 });
 await test('existing logic, slice, constant, NC, unset, replay',async()=>{
  assert.deepEqual(exprs(await read()),exprs(base));
  for(const [v,prompt] of [['clk_sys & rst_sys_n',false],['npu0_axi_awaddr[0]',false],["1'b1",true],['NC',true],['clk_sys',false]]){
    await field(ids[0]).click();assert.equal(await focus(),ids[0]);await replace(v);await k('Tab');
    assert.equal(await modal.count(),prompt?1:0,v);
    if(prompt)await apply('mouse');
    assert.equal(exprs(await read())[0],v==='NC'?'':v);
  }
 });
 await test('unconnected NC and constant from the mode selector take no extra approval',async()=>{
   await setup(false);
   const choose=i=>field(ids[i]).locator('..').locator('[data-binding-mode]');
   await choose(0).selectOption('open');assert.equal(await modal.count(),0);assert.equal(exprs(await read())[0],'');
   await choose(1).selectOption('constant');
   await p.locator('#a-constant').fill("1'b0");await one('dialog[open] [data-dialog=apply]').click();
   await p.locator('#a-constant').waitFor({state:'hidden'});
   assert.equal(await modal.count(),0,'another confirmation on a previously unconnected constant');
   assert.equal(exprs(await read())[1],"1'b0");
 });
 const cases=[
   [true,existing,null],[true,newNames,'mouse'],[true,newNames,'Enter'],
   [false,existing,null],[false,newNames,null]
 ];
 for(const [bound,values,how] of cases){
   const title=(bound?'connected':'unset')+' to '+(values===existing?'existing':'new')+' '+(how||'no prompt');
   await test(title,async()=>{
    const initial=await setup(bound),expected=exprs(initial);
    await field(ids[0]).click();
    for(let i=0;i<4;i++){
      assert.equal(await focus(),ids[i]);
      await replace(values[i]);await k('Tab');
      assert.equal(await modal.count(),how?1:0,'confirmation row '+(i+1));
      if(how){
        assert.deepEqual(exprs(await read()),expected,'early commit');
        await apply(how);
      }
      expected[i]=values[i];
      const result=await read();
      assert.deepEqual(exprs(result),expected,'row '+(i+1));
      assert.ok(same(other(result),other(initial)),'unexpected write to another pin');
      assert.deepEqual(result.nets.filter(n=>!newNames.includes(n.name)),initial.nets);
      if(values===newNames)assert.deepEqual(result.nets.filter(n=>newNames.includes(n.name)).map(n=>n.name),values.slice(0,i+1));
      if(i<3)assert.equal(await focus(),ids[i+1],'focus after row '+(i+1));
    }
    if(!how&&bound)await shot('continuous');
    await p.mouse.click(5,5);
    for(let j=3;j>=0;j--){await k('Control+z');await ready();expected[j]=exprs(initial)[j];assert.deepEqual(exprs(await read()),expected,'one undo per row')}
    assert.ok(same(await read(),initial),'entire project after undo');
   });
 }
 for(const how of pressNames){
   await test('Shift+Tab via '+how,async()=>{
     await setup(true);await field(ids[2]).click();await replace("1'b1");await k('Shift+Tab');
     assert.equal(await modal.count(),1);await apply(how);assert.equal(await focus(),ids[1]);
     assert.equal(exprs(await read())[2],"1'b1");
   });
   await test('confirmation refocus Ctrl+A via '+how,async()=>{
     await setup(true);const f=field(ids[0]);await f.click();await replace('first_choice');
     await k('Control+s');assert.equal(await modal.count(),1);
     // No wait for dialog close, a paint or a timer before typing.
     if(how==='mouse')await one('dialog[open] [data-dialog=apply]').click();
     else await k('Enter');
     await replace('rst_sys_n');assert.equal(await focus(),ids[0]);
     assert.equal(await f.inputValue(),'rst_sys_n','Ctrl+A replaced all');await k('Tab');
     assert.equal(await modal.count(),0);assert.equal(exprs(await read())[0],'rst_sys_n');
   });
 }
 for(const bad of ['1bad+','foo[','clk_sys;']){
  await test('bad expression '+bad,async()=>{
   const initial=await setup(true);const f=field(ids[0]);
   await f.click();await replace(bad);await k('Tab');
   assert.equal(await modal.count(),0,'invalid expression is not a confirmation');
   const status=f.locator('..').locator('[data-r118-edit-status]');
   assert.equal(await focus(),ids[0]);assert.equal(await f.inputValue(),bad);
   assert.equal(await f.getAttribute('aria-invalid'),'true');
   assert.ok(await status.isVisible());assert.ok((await status.textContent()).trim());
   assert.ok(await status.evaluate(el=>el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1));
   if(bad==='foo[')await shot('pin-error');
   await k('Control+s');assert.ok(same(await read(),initial));assert.equal(await f.inputValue(),bad);
   await replace('clk_sys');assert.equal(await status.textContent(),'');await k('Tab');
   assert.equal(await modal.count(),0);assert.equal(exprs(await read())[0],'clk_sys');
  });
 }
 await test('near match on an unconnected pin',async()=>{
  const before=await setup(false);await field(ids[0]).click();await replace('clk_sysx');await k('Tab');
  assert.equal(await modal.count(),1);assert.ok((await modal.innerText()).includes('clk_sys'));
  await k('Escape');await ready();assert.ok(same(await read(),before));
 });
 assert.deepEqual(errors,[]);await ctx.close();assert.deepEqual(fail,[]);
}
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
 for(const width of (process.env.WIU_WIDTH?[Number(process.env.WIU_WIDTH)]:[1440,1280]))await run(b,width);
}finally{await b.close()}})().catch(e=>{console.error(e.stack.slice(0,1400));process.exitCode=1});
