const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
let b=await chromium.launch({channel:'chrome',ignoreDefaultArgs:['--hide-scrollbars']});
fs.mkdirSync('preview/gui-check/163',{recursive:true});const out={errors:[]},folder=path.resolve('preview/gui-check/163'),write=()=>fs.writeFileSync(path.join(folder,'real.json'),JSON.stringify(out,null,2));
try{
const p=await b.newPage({offline:true,viewport:{width:1658,height:746},colorScheme:'dark',locale:'zh-TW'});p.setDefaultTimeout(5200);p.on('pageerror',e=>out.errors.push(e.message));p.on('dialog',d=>d.accept());
const wait=(t=180)=>p.waitForTimeout(t),el=s=>p.locator(s+':visible').first(),click=async s=>{await el(s).click();await wait()},go=async a=>click('[data-action="'+a+'"]'),shot=async n=>{await p.mouse.move(0,0);await wait();await p.screenshot({path:path.join(folder,n+'.png')})};
const sig=()=>p.evaluate(()=>JSON.stringify(__WIU_ASSEMBLY__.getProject().connections)),size=async(width,height)=>{await p.setViewportSize({width,height});await wait(250)};
const start=async()=>{await p.goto(require('url').pathToFileURL(path.resolve('preview/WrapItfUp-r163-offline.html')).href);await p.addStyleTag({content:'html{color-scheme:dark !important}'});await wait()};
await start();await go('first-wire');for(let i=0;i<2;i++){await p.locator('g[data-pair-pin$="::data"]').nth(i).click();await wait()}
assert.equal(JSON.parse(await sig()).filter(c=>c.port==='data'&&c.expr==='stream_data').length,2);
await go('graph-table');await wait(6750);await p.locator('.wb-instance-list summary').last().click();await wait(400);
out.short=await p.locator('.r132-endpoint').evaluateAll(nodes=>({n:nodes.length,scrollVertical:nodes.filter(n=>n.scrollHeight>n.clientHeight).length,x:nodes.filter(n=>n.scrollWidth>n.clientWidth).length,importInk:getComputedStyle(document.querySelector('.wiu-import')).color,scheme:getComputedStyle(document.querySelector('[data-pin-select]')).colorScheme}));
assert.equal(out.short.n,20);assert.equal(out.short.scrollVertical,0);assert(out.short.scheme.includes('light'));await shot('corrected');write();
await click('.r69-design-settings summary');out.design=await p.locator('.r69-design-settings button:visible').allInnerTexts();assert(out.design.length>=7&&out.design.every(t=>t.trim().length));await click('.r69-design-settings summary');
const original=await sig();await go('pin-connect');out.settings=await el('dialog[open] h2').innerText();await p.keyboard.press('Escape');await wait();assert.equal(original,await sig());await p.locator('[data-pin-select]').nth(2).check();await p.locator('[data-pin-select]').nth(3).check();await wait(200);await shot('two');await go('batch-open');out.preview=await el('dialog[open] h2').innerText();await click('dialog[open] [data-dialog=apply]');await wait(230);const applied=await sig();assert.notEqual(applied,original);out.newNC=JSON.parse(applied).filter(c=>c.expr==='').length;assert.equal(out.newNC,2);await go('undo');assert.equal(await sig(),original);await go('redo');assert.equal(await sig(),applied);await go('undo');assert.equal(await sig(),original);out.undo=true;write();
if(await el('[data-action=clear-selection]').count())await go('clear-selection');
await click('#a-select-all');assert.equal(await p.locator('[data-pin-select]:checked').count(),10);await go('clear-selection');assert.equal(await p.locator('[data-pin-select]:checked').count(),0);out.selectAll=10;
await size(390,844);await click('[data-pin-select]');await shot('selectedphone');assert((await el('.studio-jump').innerText()).includes('接線'));await click('.studio-jump');await wait();assert(await el('.r146-table-box').evaluate(x=>x.scrollLeft>0));await go('clear-selection');out.back=await el('.studio-jump').innerText();assert(out.back.includes('接腳'));await click('.studio-jump');assert.equal(await el('.r146-table-box').evaluate(x=>x.scrollLeft),0);
await go('wb-practice-exit');await wait();await size(1280,720);const [picker]=await Promise.all([p.waitForEvent('filechooser'),go('load')]);await picker.setFiles(path.resolve('examples/ExampleTop.wiu.json'));await click('dialog[open] [data-dialog=apply]');await wait(300);await size(390,844);
out.menus=[];
const menu=async (bar,items,key='data-action')=>{
 const m=p.locator(bar+' details.r69-menu:visible').last();await m.locator('summary').click();await wait(240);
 for(let a of items){const item=m.locator('['+key+'="'+a+'"]').first();await item.click({trial:true,timeout:4500});let label=await item.evaluate(n=>n.innerText.trim()||n.title||n.getAttribute('aria-label'));assert(label);out.menus.push([a,label])}
 await shot('menu-'+items[0]);await p.keyboard.press('Escape');await wait();write();
};
await menu('.wiu-graph-tools',['graph-connect-mode','graph-optimize','rtl-preview-toggle','workspace-present']);
await click('.wiu-segment [data-action=group-view]');for(const a of ['actual','png','svg','reset-layout','toggle-map']){
 const s='[data-arch-action="'+a+'"]',direct=await el(s).count();
 if(!direct)await click('.r141-toolbar details.r69-menu summary');
 await el(s).click({trial:true});out.menus.push([a,direct?'direct':'menu']);
 if(!direct){await p.keyboard.press('Escape');await wait()}
}await click('.wiu-segment [data-action=graph-table]');await menu('.r146-table-tools',['paste-connections','suggest']);await click('.r146-table-tools details.r69-menu summary');await click('.r146-table-tools [data-action=paste-connections]');out.paste=await el('dialog[open] h2').innerText();await p.keyboard.press('Escape');await wait();
await click('.wiu-segment [data-id=top]');await wait();await click('#fitBtn');await shot('fit');out.fit=await el('#fitBtn').evaluate(e=>e.getBoundingClientRect().right<=innerWidth);assert(out.fit);assert.deepEqual(out.errors,[]);out.pass=true;
}finally{write();console.log(out);await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})


