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
 page.setDefaultTimeout(10000);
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
   const orig=await project(),downloads=[];page.on('download',d=>downloads.push(d.suggestedFilename()));
   const field=row.locator('input[data-connection]');
   const equal=async()=>{assert.deepEqual(await project(),orig);assert.deepEqual(downloads,[])};
   await field.fill('fresh_bus');await press('Control+s');await wait();
   await first('dialog[open] [data-dialog=apply]').waitFor();
   await equal();assert.equal(await field.inputValue(),'fresh_bus');
   await press('Escape');await wait();await equal();assert.equal(await field.inputValue(),'bus0');
   await first('[data-table169]').selectOption('multi');
   const target=page.locator('.pt-grid tbody tr').filter({hasText:'apbs_pwdata'}).locator('td[data-c="1"]');
   await target.dblclick();
   const input=first('#pt-inline-value');await input.fill('not_declared_test[');
   for(const attempt of [()=>press('Control+s'),()=>first('[data-action=save]').click(),()=>first('.wiu-rail-primary[data-action=group-view]').click()]){
     await attempt();await wait();await equal();
     assert.equal(await input.inputValue(),'not_declared_test[');
     assert.equal(await focus(),'u_npu1.apbs_pwdata');
     assert.equal(await input.getAttribute('aria-invalid'),'true');
   }
   await press('Escape');await wait();await equal();
   await target.dblclick();await input.fill("32'b0");
   await press('Control+s');await wait();await equal();
   await first('dialog[open] [data-dialog=apply]').click();await wait();
   const old=structuredClone(orig.connections);
   old.find(c=>c.instance==='rtl_i1'&&c.port==='apbs_pwdata').expr="32'b0";
   assert.deepEqual((await project()).connections,old);assert.deepEqual(downloads,[]);
   assert.deepEqual((await save()).connections,old);
   await target.dblclick();await input.fill('bus0');
   const writing=page.waitForEvent('download');await press('Control+s');
   const saved=await writing;assert.equal(await page.locator('dialog[open]').count(),0);
   old.find(c=>c.instance==='rtl_i1'&&c.port==='apbs_pwdata').expr='bus0';
   assert.deepEqual((await project()).connections,old);
   assert.deepEqual(JSON.parse(require('node:fs').readFileSync(await saved.path(),'utf8')).project.connections,old);
   assert.deepEqual(errors,[]);console.log('PASS',width,'save deferred during confirmation; invalid parallel edit blocks Ctrl+S, Save and navigation; constant approved once, existing wire saved directly');
 }finally{await context.close()}
}
(async()=>{const b=await chromium.launch({channel:'chrome'});try{await check(b,1280)}finally{await b.close()}})().catch(e=>{console.error(e.stack);process.exitCode=1});
