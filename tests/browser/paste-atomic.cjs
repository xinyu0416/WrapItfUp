'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright'),C=require('../../src/assembly-core');
const site=path.resolve(process.argv[2]||path.join(__dirname,'../../index.html'));
const source=[
 'module sink(input wire clk_sys, input wire rst_sys_n, input wire [31:0] apbs_pwdata); endmodule',
 'module src(output wire [31:0] m0_pwdata, output wire [31:0] m1_pwdata); endmodule',
 'module ctl_top(input wire clk_sys, input wire rst_sys_n);',
 ' wire [31:0] bus0, bus1;',
 ' sink u_npu0(.clk_sys(clk_sys), .rst_sys_n(rst_sys_n), .apbs_pwdata(bus0));',
 ' sink u_npu1(.clk_sys(clk_sys), .rst_sys_n(rst_sys_n), .apbs_pwdata(bus1));',
 ' src u_apb(.m0_pwdata(bus0), .m1_pwdata(bus1));',
 'endmodule'
].join('\n');
async function check(browser,width){
 const context=await browser.newContext({offline:true,viewport:{width,height:width===1440?900:720},locale:'zh-TW',acceptDownloads:true});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&!(site.endsWith('index.html')&&m.text().includes('ERR_FILE_NOT_FOUND')))errors.push(m.text())});
 page.setDefaultTimeout(45000);
 const first=s=>page.locator(s+':visible').first();
 const wait=()=>page.waitForTimeout(170),press=k=>page.keyboard.press(k);
 const project=()=>page.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
 const focus=()=>page.evaluate(()=>document.activeElement?.getAttribute('data-connection')||document.activeElement?.getAttribute('aria-label'));
 const save=async()=>{
   const dl=page.waitForEvent('download');
   await first('[data-action=save]').click();
   const stream=await (await dl).createReadStream();
   let data='';stream.setEncoding('utf8');for await(const chunk of stream)data+=chunk;
   return JSON.parse(data.replace(/^\uFEFF/,'')).project;
 };
 try{
   await page.goto(pathToFileURL(site).href);
   await first('[data-action=import-rtl]').click();
   await page.locator('#r118-intake-files').setInputFiles({name:'ctl_top.v',mimeType:'text/plain',buffer:Buffer.from(source)});
   await wait();await first('[data-dialog=apply]').click();
   assert.equal(await first('#r166-import-mode').inputValue(),'ctl_top');
   await first('[data-dialog=apply]').click();
   await first('.wiu-rail-primary[data-action=graph-table]').click();
   const key='rtl_i0::apbs_pwdata',row=page.locator('tr[data-row-key="'+key+'"]');
   await row.waitFor();
   const disk=await save();await wait();
   const orig=await project();
   const paste=async text=>{
     await first('[data-action=paste-connections]').click();
     await first('#r119-paste-connections').fill(text);
     await first('[data-dialog=apply]').click();await wait();
   };
   const same=async()=>assert.deepEqual(await project(),orig);
   await paste("u_npu1.apbs_pwdata\tbus0\nmissing.p\tbad\nu_npu0.apbs_pwdata\tbus1\textra\nu_npu0.no_such_port\tbad");
   await same();
   const invalid=page.locator('dialog[open] [data-paste-pin][aria-invalid=true]');
   assert.deepEqual(await invalid.evaluateAll(els=>els.map(n=>n.dataset.pastePin)),['1','2','3']);
   await first('[data-dialog=apply]').click();await wait();await same();
   assert.equal(await invalid.count(),3);await press('Escape');await wait();
   await paste("u_npu1.apbs_pwdata\tbus0\nu_npu0.clk_sys\t1bad+\nu_npu0.rst_sys_n\tfoo[\nu_npu1.clk_sys\tclk_sys;");
   await same();
   assert.deepEqual(await invalid.evaluateAll(els=>els.map(n=>n.dataset.pastePin)),['1','2','3']);
   await first('[data-dialog=apply]').click();await wait();await same();
   assert.equal(await invalid.count(),3);await press('Escape');await wait();
   console.log('PASS',width,'paste 1bad+ foo[ clk_sys; rejected together, valid row also unchanged');
   await paste("u_npu0.apbs_pwdata\tbus1\nu_npu1.apbs_pwdata\tbus0");
   await same();await first('[data-dialog=apply]').click();await wait();
   const changed=await project();
   for(const [id,expr] of [['rtl_i0','bus1'],['rtl_i1','bus0']])assert.equal(changed.connections.find(c=>c.instance===id&&c.port==='apbs_pwdata').expr,expr);
   await press('Control+z');await wait();await same();
   await press('Control+y');await wait();assert.deepEqual(await project(),changed);
   await press('Control+z');await wait();await same();assert.deepEqual(await save(),disk);
   assert.deepEqual(errors,[]);console.log('PASS',width,'three bad rows, no writes, two valid changes, one undo, redo, complete save');
 }finally{await context.close()}
}
(async()=>{const b=await chromium.launch({channel:'chrome'});try{await check(b,1440)}finally{await b.close()}})().catch(e=>{console.error(e.stack);process.exitCode=1});
