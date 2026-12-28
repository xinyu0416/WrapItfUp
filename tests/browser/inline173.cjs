'use strict';
// Run with Node 22+, Playwright and local Chrome. No network or fixture files.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'../..'), {number}=require('../../src/release');
const site=process.env.SOURCE?path.join(root,'index.html'):path.join(root,'preview','WrapItfUp-r'+number+'-offline.html');
const eq=(a,b,label)=>assert.deepStrictEqual(a,b,label);
async function run(browser,width){
  const context=await browser.newContext({viewport:{width,height:width===1280?720:900},offline:true,locale:'zh-TW',acceptDownloads:true});
  const p=await context.newPage(), errors=[];
  p.setDefaultTimeout(45000);
  const shot=async label=>{if(process.env.WIU_SCREENSHOTS)await p.screenshot({path:path.join(process.env.WIU_SCREENSHOTS,'inline-'+width+'-'+label+'.png')})};
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error'&&(!process.env.SOURCE||!m.text().includes('net::ERR_FILE_NOT_FOUND')))errors.push(m.text())});
  const wait=()=>p.waitForTimeout(110),key=async k=>{await p.keyboard.press(k);await wait()};
  const inline=p.locator('.inline168 input'),action=async k=>{await p.locator('[data-action="'+k+'"]:visible').first().click();await wait()};
  const box=t=>p.locator('[data-arch-node]').filter({hasText:t}).first(),type=async s=>{await inline.waitFor();await p.keyboard.insertText(s)};
  const data=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
  const check=async label=>{eq(await data(),expected,label);eq(errors,[],label)};
  const save=async label=>{
    const [d]=await Promise.all([p.waitForEvent('download'),key('Control+s')]);
    eq(JSON.parse(fs.readFileSync(await d.path(),'utf8')).project,expected,label);
    await check(label);
  };
  await p.goto(pathToFileURL(site).href);await p.locator('body:not([data-wiu-boot])').waitFor({state:'attached'});await wait();
  for(const title of ['CPU Core','NPU Core']){
    await action('arch-add');await type(title);await key('Enter');
  }
  await key('a');await box('CPU Core').click();await wait();await box('NPU Core').click();await type('AXI 128b');await key('Enter');await key('s');await key('Escape');
  const expected=await data(), names=expected.workbook.displayNames.blocks;
  const id=title=>Object.keys(names).find(k=>names[k]===title);
  const a=id('CPU Core'),b=id('NPU Core');assert.ok(a&&b);
  const wire=expected.workbook.sketchLinks[0];assert.equal(wire.width,128);assert.equal(wire.label??wire.name,'AXI');
  await box('CPU Core').dblclick();await type('CPU Tab');await check('before Tab');await key('Tab');names[a]='CPU Tab';await check('Tab');
  await save('Tab followed by save');
  await box('CPU Tab').dblclick();await type('CPU Stored');names[a]='CPU Stored';await save('direct shortcut from input');
  await box('CPU Stored').dblclick();await type('CPU First');await shot('rename');await box('NPU Core').dblclick();await type('NPU Second');
  names[a]='CPU First';await check('commit previous block only');
  await key('Enter');names[b]='NPU Second';await check('second block only');
  await box('NPU Second').dblclick();await type('temporary');await key('Escape');await check('cancel');
  for(const [raw,bits] of [['64',64],['32b',32]]){
    await p.locator('[data-arch-part="width"]').first().dblclick();await type(raw);await check('typing width');
    await key('Enter');wire.width=bits;await check('only width');await save('saved width');await shot('width');
  }
  await p.locator('[data-arch-part="width"]').first().dblclick();await type('INVALID');await key('Enter');
  assert.equal(await inline.getAttribute('aria-invalid'),'true');await key('Escape');await check('invalid width');
  await action('arch-top');await type('ingress 16b');await key('Enter');await key('Escape');
  const snapshot=await data();
  const input=p.locator('[data-arch-top] text').filter({hasText:/^IN$/}).first();
  await input.dblclick();await wait();assert.equal(await inline.count(),0);
  await p.keyboard.type('Z9');await key('Enter');eq(await data(),snapshot,'direction text is not the pin name');
  assert.equal(await inline.count(),0,'direction detail must not arm Enter');
  eq(errors,[],'console');await context.close();console.log('Inline labels PASS',width);
}
(async()=>{const b=await chromium.launch({channel:'chrome'});try{for(const w of [1280,1440])await run(b,w)}finally{await b.close()}})().catch(e=>{console.error(e.stack?.slice(0,1600)||e);process.exitCode=1});
