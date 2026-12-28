'use strict';
// node tests/browser/parallel-entry.cjs [offline.html]  (local Playwright + Chrome)
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const site=path.resolve(process.argv[2]||path.join(__dirname,'../../preview/WrapItfUp-r'+require('../../src/release').number+'-offline.html'));
const source=[
 'module sink(input wire clk_sys,input wire irq_in,input wire rst_sys_n); endmodule',
 'module ctl_top(input wire clk_sys,input wire irq0,input wire irq1,input wire rst_sys_n);',
 ' sink u_npu0(.clk_sys(clk_sys),.irq_in(irq0),.rst_sys_n(rst_sys_n));',
 ' sink u_npu1(.clk_sys(clk_sys),.irq_in(irq1),.rst_sys_n(rst_sys_n));',
 'endmodule'
].join('\n');
async function check(browser,width,test){
 const {value,mode,reverse=false,bad=false}=test;
 const context=await browser.newContext({offline:true,viewport:{width,height:width===1440?900:720},locale:'zh-TW'});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 page.setDefaultTimeout(12000);
 const one=s=>page.locator(s+':visible').first();
 const project=()=>page.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
 const press=k=>page.keyboard.press(k);
 const frames=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
 const shot=async name=>{if(process.env.WIU_SCREENSHOTS)await page.screenshot({path:path.join(process.env.WIU_SCREENSHOTS,'parallel-'+name+'-'+width+'.png')})};
 try{
  await page.goto(pathToFileURL(site).href);
  await one('[data-action=import-rtl]').click();
  await page.locator('#r118-intake-files').setInputFiles({name:'ctl_top.v',mimeType:'text/plain',buffer:Buffer.from(source)});
  const apply=one('dialog[open] [data-dialog=apply]');
  await apply.click();
  assert.equal(await one('#r166-import-mode').inputValue(),'ctl_top');
  await apply.click();
  await one('.wiu-rail-primary[data-action=graph-table]').click();
  await one('[data-table169]').selectOption('multi');
  const sourceCell=page.locator('.pt-grid td[data-pin-key="rtl_i1::irq_in"]');
  await sourceCell.waitFor();
  const original=await project();
  assert.equal(original.connections.find(c=>c.instance==='rtl_i1'&&c.port==='irq_in').expr,'irq1');
  await sourceCell.dblclick();
  const field=one('#pt-inline-value'),info=one('.pt-status');
  assert.equal(await field.getAttribute('aria-label'),'u_npu1.irq_in');
  const hint=await info.innerText();
  await press('Control+a');
  await page.keyboard.type(value);
  await press(reverse?'Shift+Tab':'Tab');await frames();
  const dialog=one('dialog[open]');
  if(bad){
   assert.equal(await dialog.count(),0,'invalid expression opened confirmation');
   assert.equal(await field.inputValue(),value);
   assert.equal(await field.getAttribute('aria-invalid'),'true');
   assert.equal(await field.evaluate(e=>e===document.activeElement),true);
   assert.deepEqual(await project(),original,'invalid draft mutated project');
   await shot('error-'+test.id);
   // A footer toast can exist but must never be the only place to see the error.
   const report=await field.evaluate((el,hint)=>{
     const nodes=[document.querySelector('.pt-status'),...document.querySelectorAll('.pt-line [role=alert],.pt-grid [role=alert]'),
       ...['aria-describedby','aria-errormessage'].flatMap(key=>(el.getAttribute(key)||'').split(/\s+/).map(k=>document.getElementById(k)))];
     const msg=nodes.find(n=>n&&n.innerText?.trim()&&n.innerText!==hint&&n.closest('.pt-line,.pt-grid'));
     if(!msg)return {error:'missing local error or status is still the typing hint'};
     const rect=msg.getBoundingClientRect(),range=document.createRange();
     range.selectNodeContents(msg);
     const ink=range.getBoundingClientRect(),result={text:msg.innerText};
     if(!rect.width||!rect.height||!ink.width||!ink.height||ink.left<0||ink.top<0||ink.right>innerWidth||ink.bottom>innerHeight)
       result.error='outside viewport';
     for(let n=msg;n&&n!==document.body;n=n.parentElement){
       const r=n.getBoundingClientRect(),s=getComputedStyle(n);
       if((s.overflowX!=='visible'&&(ink.left<r.left-1||ink.right>r.right+1))||
          (s.overflowY!=='visible'&&(ink.top<r.top-1||ink.bottom>r.bottom+1)))result.error='clipped by '+n.className;
     }
     return result;
   },hint);
   assert.ok(!report.error,JSON.stringify(report));
   await press('Escape');await frames();
   assert.deepEqual(await project(),original);
   assert.notEqual(await info.innerText(),report.text,'stale error after cancel');
   return;
  }
  if(mode){
    assert.equal(await dialog.count(),1,'expected one approval for '+value);
    assert.match(await dialog.innerText(),/u_npu1\.irq_in/);
    assert.deepEqual(await project(),original,'early write');
    if(mode==='click')await apply.click();else await press('Enter');
    await frames();
  }
  assert.equal(await dialog.count(),0,'existing names must not ask or block, approval must close');
  const current=await project(),expected=structuredClone(original.connections);
  expected.find(c=>c.instance==='rtl_i1'&&c.port==='irq_in').expr=value==='NC'?'':value;
  assert.deepEqual(current.connections,expected,'only the chosen pin may change');
  if(test.create){
    assert.equal(current.nets.filter(n=>n.name===value).length,1);
    assert.deepEqual(current.nets.filter(n=>n.name!==value),original.nets);
  }else assert.deepEqual(current.nets,original.nets);
  const dest=reverse?'clk_sys':'rst_sys_n';
  assert.equal(await one('.pt-grid td.pt-anchor').getAttribute('data-pin-key'),'rtl_i1::'+dest,'selection lost original Tab direction');
  await press('F2');
  assert.equal(await field.getAttribute('aria-label'),'u_npu1.'+dest,'keyboard focus must follow selection');
  await press('Escape');await frames();
  await press('Control+z');await frames();
  assert.deepEqual(await project(),original,'one undo restores the whole project');
 }finally{await context.close();assert.deepEqual(errors,[])}
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 const cases=[{value:'clk_sys'},{value:'rst_sys_n',reverse:true},
  {value:'fresh_source',create:true,mode:'click'},{value:'fresh_source',create:true,mode:'Enter',reverse:true},
  {value:"1'b1",mode:'Enter'},{value:'NC',mode:'click',reverse:true},
  ...['1bad+','foo[','clk_sys;'].map((value,id)=>({value,id,bad:true}))];
 try{
  for(const width of (process.env.WIU_WIDTH?[+process.env.WIU_WIDTH]:[1280,1440]))
   for(const test of cases){
    const label=[width,test.value,test.mode||'direct',test.reverse?'Shift+Tab':'Tab'].join(' ');
    try{await check(browser,width,test);console.log('PASS',label)}
    catch(e){console.error('FAIL',label,e.stack.slice(0,630));process.exitCode=1}
   }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});

