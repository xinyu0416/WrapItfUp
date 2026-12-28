// Run: node tests/browser/table-targets.cjs [offline.html] with Playwright & Chrome.
// No external files, accounts, or network. Checks the full project after each step.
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
   const original=await project(),rtl=C.exportVerilog(original);
   const same=async msg=>assert.deepEqual(await project(),original,msg);
   async function reject(cell,name,how='dblclick',typed='16'){
     await cell[how]();
     await same(name+' click');
     await page.keyboard.type(typed);await same(name+' input');
     await press('Enter');await wait();await same(name+' Enter');
     assert.equal(await page.locator('input[data-connection]:focus,#pt-inline-value').count(),0,name+' changed target');
   }
   for(const [name,selector] of Object.entries({owner:'td:nth-child(2) .r132-instance',pin:'td:nth-child(2) strong',direction:'[data-port-direction] span',width:'td:nth-child(4) .a-mono',peer:'td:nth-child(5) .r132-instance',status:'[data-row-status] span'})){
     await reject(row.locator(selector).first(),name);
   }
   await reject(row.locator('td:nth-child(4) .a-mono'),'single width','click');
   assert.deepEqual(await save(),disk,'metadata must not change saved project');
   assert.equal(C.exportVerilog(await project()),rtl);
   await row.locator('td:nth-child(4)').click();
   await press('F2');assert.equal(await focus(),key);
   await page.keyboard.type('16');await press('Escape');await same('F2 cancel');
   await row.locator('td:nth-child(4)').click();
   await page.locator('tr[data-row-key="rtl_i0::rst_sys_n"] td:nth-child(4)').click({modifiers:['Control']});
   await press('F2');assert.equal(await page.locator('input[data-connection]:focus').count(),0);
   await page.keyboard.type('32');await press('Enter');await same('multiple rows');
   await first('[data-table169]').selectOption('multi');
   const grid=first('.pt-grid');await grid.waitFor();
   const bus=grid.locator('tbody tr').filter({hasText:'apbs_pwdata'});
   await reject(bus.locator('th b'),'multi row');
   await reject(bus.locator('th small'),'multi metadata');
   await reject(grid.locator('th[data-c="0"]'),'multi column','dblclick','rst_sys_n');
   await reject(grid.locator('thead th').first(),'multi all');
   const cell=bus.locator('td[data-c="0"]'),next=bus.locator('td[data-c="1"]');
   await cell.click();await next.click({modifiers:['Shift']});
   await press('F2');await page.keyboard.type('16');await press('Delete');
   assert.equal(await page.locator('#pt-inline-value').count(),0);
   await same('range must not edit the anchor');
   assert.equal(await grid.locator('td.pt-range').count(),2);
   const pasted=await grid.evaluate(el=>{
     const transfer=new DataTransfer();
     el.dispatchEvent(new ClipboardEvent('copy',{bubbles:true,cancelable:true,clipboardData:transfer}));
     const copied=transfer.getData('text/plain');
     transfer.setData('text/plain','bus1\tbus0');
     el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:transfer}));
     return copied;
   });
   assert.equal(pasted,'bus0\tbus1');
   await page.locator('dialog[open] .pt-diff').waitFor();
   await same('paste preview');await press('Escape');await wait();await same('paste cancel');
   await first('#pt-search').fill('apbs_pwdata');
   assert.equal(await grid.locator('tbody tr').count(),1);
   await grid.locator('th[data-c="0"]').click();await press('F2');
   await page.keyboard.type('16');await press('Enter');await same('filtered one-cell column');
   await first('#pt-search').fill('');
   assert.deepEqual(await save(),disk,'multi-select must not change saved project');
   assert.equal(C.exportVerilog(await project()),rtl);
   const clk=grid.locator('td[data-r="0"][data-c="0"]');
   await clk.click();await press('F2');assert.equal(await focus(),'u_npu0.clk_sys');
   await press('Enter');await press('F2');assert.equal(await focus(),'u_npu1.clk_sys');
   await press('Tab');await press('F2');assert.equal(await focus(),'u_npu1.rst_sys_n');
   await press('Escape');await same('keyboard navigation');
   await next.dblclick();assert.equal(await focus(),'u_npu1.apbs_pwdata');
   await page.keyboard.type('16');await same('single cell input pending');await press('Enter');await wait();
   await first('dialog[open] [data-dialog=apply]').waitFor();
   await same('changing an existing wire to a constant needs approval');
   await first('dialog[open] [data-dialog=apply]').click();await wait();
   const expected=structuredClone(original);
   expected.connections.find(c=>c.instance==='rtl_i1'&&c.port==='apbs_pwdata').expr='16';
   const modified=await project();
   assert.deepEqual(modified.connections,expected.connections,'changed another pin');
   assert.equal(C.exportVerilog(modified),C.exportVerilog(expected));
   assert.deepEqual(errors,[]);
   console.log(width,'PASS row, single click, headers, range, copy, paste preview, F2, Enter, Tab, export');
 } finally {await context.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{
 for(const w of [1280,1440])await check(browser,w);
}finally{await browser.close();}})().catch(e=>{console.error(e.stack);process.exitCode=1;});
