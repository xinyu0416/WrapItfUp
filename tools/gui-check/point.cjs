const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const v=process.argv[2]||'163',url=require('url').pathToFileURL(path.resolve('preview/WrapItfUp-r'+v+'-offline.html')).href,dir=path.resolve('preview/walkthrough',v);fs.mkdirSync(dir,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',ignoreDefaultArgs:['--hide-scrollbars']});let p;const out={errors:[],views:{}};
const wait=async(ms=170)=>p.waitForTimeout(ms),el=s=>p.locator(s+':visible').first(),act=a=>el('[data-action="'+a+'"]'),go=async a=>{await act(a).click();await wait(300)},click=async s=>{await el(s).click();await wait()},shot=async n=>{await p.mouse.move(0,0);await wait();await p.screenshot({path:path.join(dir,n+'.png')});out.views[n]=await p.evaluate(()=>{let v={};for(const s of ['.wiu-graph-tools','.r141-toolbar','.r141-selection','.sy-head','.sy-tools','.sy-stage','.slides-dock','.r141-picture','.wiu-design-nav']){const x=document.querySelector(s);if(!x||!x.clientWidth)continue;v[s]=[x.clientWidth,x.clientHeight,x.scrollWidth-x.clientWidth,x.scrollHeight-x.clientHeight]};return v})},init=async()=>{p=await b.newPage({offline:true,viewport:{width:1280,height:720},locale:'zh-TW'});p.setDefaultTimeout(6000);p.on('pageerror',e=>out.errors.push(e.message));p.on('dialog',d=>d.accept());await p.goto(url);await wait()};
const load=async()=>{const [ch]=await Promise.all([p.waitForEvent('filechooser'),act('load').click()]);await ch.setFiles(path.resolve('examples/ExampleTop.wiu.json'));await click('dialog [data-dialog="apply"]');await wait(350)};
const save=async(s,n)=>{const [d]=await Promise.all([p.waitForEvent('download'),click(s)]);await d.saveAs(path.join(dir,n));out[n]=d.suggestedFilename()};
try{
 await init();await load();await go('graph-table');
 const row=i=>p.locator('.r132-review-table tr[data-row-key]').nth(i),pin=i=>row(i).locator('td').nth(1), field=i=>row(i).locator('[data-connection]'),box=i=>row(i).locator('[data-pin-select]');
 const count=()=>p.locator('[data-pin-select]:checked').count(),chosen=()=>el('.r146-context strong').innerText(),sig=()=>p.evaluate(()=>JSON.stringify(__WIU_ASSEMBLY__.getProject().connections));
 const before=await sig();
 await pin(0).click();await wait();out.one=await count();assert.equal(out.one,1);
 await pin(2).click({modifiers:['Control']});await wait();out.ctrl=await count();assert.equal(out.ctrl,2);
 await pin(4).click({modifiers:['Shift']});await wait();out.range=await count();await shot('range');assert.equal(out.range,3);
 await p.keyboard.press('Escape');await wait();assert.equal(await count(),0);
 await box(0).click();await box(4).click({modifiers:['Shift']});await wait();out.box=await count();assert.equal(out.box,5);await go('clear-selection');
 await pin(2).click();await p.keyboard.press('F2');await wait();assert(await field(2).evaluate(e=>document.activeElement===e));await p.keyboard.type('data_updated');await shot('inline');await p.keyboard.press('Escape');await wait();assert.equal(await sig(),before);
 await pin(2).click();await p.keyboard.type('another_name');await wait();out.typed=await field(2).inputValue();assert.equal(out.typed,'another_name');await p.keyboard.press('Escape');await wait();assert.equal(before,await sig());
 await pin(0).dblclick({delay:64});await wait();out.dbl=await field(0).evaluate(e=>document.activeElement===e);assert(out.dbl);await p.keyboard.press('Escape');await wait();
 await p.close();await init();await go('system-example');await wait(400);await go('graph-table');await wait(450);
 const order=await p.locator('tr[data-row-key]').first().getAttribute('data-row-key');
 await pin(0).click();await wait();await el('.r146-table-box').evaluate(e=>e.scrollTop=e.scrollHeight);await wait(450);await p.locator('tr[data-row-key]').last().locator('td').nth(1).click({modifiers:['Shift']});await wait(480);out.last=await chosen();assert(out.last.includes('5920'));await go('clear-selection');
 const search=el('#a-filter');await search.fill('core0_awaddr');await wait(530);await pin(0).click();await pin(1).click({modifiers:['Shift']});await wait();out.filtered=await chosen();assert(out.filtered.includes('2'));assert.deepEqual(out.errors,[]);out.pass=true;
}finally{console.log(JSON.stringify(out));fs.writeFileSync(path.join(dir,'point.json'),JSON.stringify(out,null,2));await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})

