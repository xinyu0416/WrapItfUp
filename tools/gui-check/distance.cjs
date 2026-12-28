const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const v=process.argv[2]||'163',url=require('url').pathToFileURL(path.resolve('preview/WrapItfUp-r'+v+'-offline.html')).href,dir=path.resolve('preview/walkthrough',v);fs.mkdirSync(dir,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',ignoreDefaultArgs:['--hide-scrollbars']});let p;const out={errors:[],views:{}};
const wait=async(ms=170)=>p.waitForTimeout(ms),el=s=>p.locator(s+':visible').first(),act=a=>el('[data-action="'+a+'"]'),go=async a=>{await act(a).click();await wait(300)},click=async s=>{await el(s).click();await wait()},shot=async n=>{await p.mouse.move(0,0);await wait();await p.screenshot({path:path.join(dir,n+'.png')});out.views[n]=await p.evaluate(()=>{let v={};for(const s of ['.wiu-graph-tools','.r141-toolbar','.r141-selection','.sy-head','.sy-tools','.sy-stage','.slides-dock','.r141-picture','.wiu-design-nav']){const x=document.querySelector(s);if(!x||!x.clientWidth)continue;v[s]=[x.clientWidth,x.clientHeight,x.scrollWidth-x.clientWidth,x.scrollHeight-x.clientHeight]};return v})},init=async()=>{p=await b.newPage({offline:true,viewport:{width:1280,height:720},locale:'zh-TW'});p.setDefaultTimeout(6000);p.on('pageerror',e=>out.errors.push(e.message));p.on('dialog',d=>d.accept());await p.goto(url);await wait()};
const load=async()=>{const [ch]=await Promise.all([p.waitForEvent('filechooser'),act('load').click()]);await ch.setFiles(path.resolve('examples/ExampleTop.wiu.json'));await click('dialog [data-dialog="apply"]');await wait(350)};
const save=async(s,n)=>{const [d]=await Promise.all([p.waitForEvent('download'),click(s)]);await d.saveAs(path.join(dir,n));out[n]=d.suggestedFilename()};
try{
 await init();await load();await go('graph-table');
 await p.evaluate(()=>{window.clicks=[];document.addEventListener('click',e=>window.clicks.push([e.clientX,e.clientY]),true)});
 const check=i=>p.locator('[data-pin-select]').nth(i);
 if(v==='162'){for(let i=0;i<5;i++)await check(i).click()}
 else {await check(0).click();await check(4).click({modifiers:['Shift']})}
 await wait();assert.equal(await p.locator('[data-pin-select]:checked').count(),5);out.clicks=await p.evaluate(()=>window.clicks);await shot('five');await go('clear-selection');
 await go('group-view');const edge=el('g[data-arch-edge]');await edge.click();await wait();await click('[data-arch-action=table]');out.scope=await el('.r146-context').innerText();
 if(v==='163'){
 await p.close();await init();await go('system-example');await wait(430);await go('group-view');await wait(600);
 const geo=()=>p.locator('[data-arch-node] > rect:first-of-type').evaluateAll(rs=>rs.map(e=>e.outerHTML));
 const full=await geo();assert.equal(full.length,128);
 const h=await p.locator('[data-arch-pick] option').filter({hasText:'hub_inst_0'}).first().getAttribute('value');
 await el('[data-arch-pick]').selectOption(h);await wait(480);const local=await geo();assert.equal(local.length,5);
 const r=await el('g[data-arch-node] > rect').boundingBox();await p.mouse.move(r.x+20,r.y+15);await p.mouse.down();await p.mouse.move(r.x+40,r.y+37,{steps:8});await p.mouse.up();await wait(480);
 assert.notDeepEqual(local,await geo());await click('[data-arch-action=back]');await wait(260);assert.deepEqual(full,await geo());out.geometry=true;
 await el('[data-arch-pick]').selectOption(h);await wait(300);assert.notDeepEqual(local,await geo());await go('undo');await wait(360);assert.deepEqual(local,await geo());out.restored=true;
 }
 out.pass=true;
}finally{console.log(JSON.stringify({...out,views:undefined}));fs.writeFileSync(path.join(dir,'distance.json'),JSON.stringify(out,null,2));await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})

