// NODE_PATH may point to an existing Playwright install. No test runtime ships in the editor.
'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const site=path.resolve(process.argv[2]||path.join(root,'preview','WrapItfUp-r'+require(root+'/src/release').number+'-offline.html'));
const output=process.env.WIU_SCREENSHOTS;
if(output)fs.mkdirSync(output,{recursive:true});
const errors=[];
async function check(b,width){
  const context=await b.newContext({offline:true,locale:'zh-TW',acceptDownloads:true,viewport:{width,height:width===1440?900:720}});
  const p=await context.newPage();
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error'&&(!site.endsWith('index.html')||!m.text().includes('net::ERR_FILE_NOT_FOUND')))errors.push(m.text())});
  p.on('dialog',d=>d.accept());
  const pause=async(n=150)=>p.waitForTimeout(n),one=s=>p.locator(s+':visible').first();
  const click=async s=>{await one(s).click();await pause()},action=s=>click('[data-action='+s+']');
  const shot=async label=>{if(output)await p.screenshot({path:path.join(output,'workspace-'+width+'-'+label+'.png')})};
  const get=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
  const key=async k=>{await p.keyboard.press(k);await pause()};
  const save=async()=>{
    const [dl]=await Promise.all([p.waitForEvent('download'),p.keyboard.press('Control+s')]);
    const raw=JSON.parse(fs.readFileSync(await dl.path(),'utf8'));
    await pause();return raw;
  };
  const base=async()=>{
    await p.goto(pathToFileURL(site).href);
    await one('.wiu-project summary').waitFor();
    await click('.wiu-project>summary');await click('.wiu-project .more-menu169>summary');await action('demo');await pause(350);
  };
  const intact=async (before,msg)=>assert.deepEqual(await get(),before,msg);
  try{
    await base();
    const handle=one('[data-graph-drag]'),edit=one('#wiu-graph-title-editor');
    const before=await get(),id=await handle.getAttribute('data-graph-drag');
    await handle.dblclick();await edit.waitFor();await intact(before,'pin-level title opened');
    assert.equal(await p.locator('dialog[open]').count(),0);
    await edit.fill('來源 A');await intact(before,'draft is local');await shot('pin-title');
    await key('Enter');await pause(240);
    const expected=structuredClone(before);
    ((expected.workbook.displayNames||={}).blocks||={})[id]='來源 A';
    await intact(expected,'only the display name may change');
    assert.ok(await p.locator('.wb-canvas svg').first().evaluate(el=>el.textContent.includes('來源 A')));
    await shot('pin-renamed');await key('Control+z');await intact(before,'restore display name');
    await handle.dblclick();await edit.fill('discard');await key('Escape');assert.equal(await edit.count(),0,'Escape must dismiss editor');await intact(before,'cancel display name');
    const old=await save();
    await handle.click({button:'right'});await click('#r111-object-menu button[data-command=inside]');
    await intact(before,'opening child settings must be inert');await shot('explicit-child');
    await click('dialog[open] [data-dialog=apply]');await pause(320);
    assert.notEqual((await get()).top,before.top);
    await key('Control+z');await pause(400);await intact(before,'undo child');
    const restored=await save();assert.deepEqual(restored.project,old.project,'saved document after undo child');
    await action('group-view');await pause(240);
    const node=p.locator('[data-arch-node]:visible').filter({hasText:/learn_source/}).first();
    await node.click();await pause(300);await click('[data-pin169-do=full]');await pause(230);
    const sheet=await get();assert.equal(sheet.instances.length,2);assert.equal(sheet.connections.length,7);
    await shot('full-interface');
    for(const k of ['Delete','Backspace','Control+c','Control+v','d','a','s']){
      await key(k);await intact(sheet,'hidden canvas consumed '+k);
      assert.equal(await p.locator('.inline168').count(),0);
    }
    await shot('after-keys');
    console.log('PASS',width,'pin display, explicit child and undo, 7 hidden-canvas shortcuts');
    // Physical and partial RTL use the actual file chooser, without private fixtures.
    const importTop=async fragment=>{
      const code='module src(input wire clk,output wire q);endmodule\n'+
        'module dst(input wire clk,input wire d,output wire y);endmodule\n'+
        'module pair(input wire clk,output wire done);wire n;\n'+
        'src u_a(.clk(clk),.q(n));dst u_b(.clk(clk),.d(n),.y(done));\n'+fragment+'\nendmodule\n';
      await action('import-rtl');
      await p.locator('#r118-intake-files').setInputFiles({name:'pair.v',mimeType:'text/plain',buffer:Buffer.from(code)});
      await pause(200);await click('[data-dialog=apply]');await click('[data-dialog=apply]');await pause(300);
    };
    await p.goto(pathToFileURL(site).href);
    await one('.wiu-project summary').waitFor();
    await importTop('');
    const savedGraph=await save();
    const first=one('[data-arch-node]');
    const original=await get();
    await first.locator('[data-arch-part="note"] text').first().dblclick();
    await p.keyboard.type('Z9');await key('Enter');
    assert.equal(await p.locator('.inline168').count(),0,'module annotation must not arm Enter');
    await key('Delete');await intact(original,'passive annotation retained a destructive selection');
    await first.click();await pause(220);await key('Delete');
    assert.equal((await get()).instances.length,1);
    await key('Control+z');await pause(300);
    const afterUndo=await save();
    assert.deepEqual(afterUndo.project,savedGraph.project,'deleted RTL block leaves no extra layout');
    assert.deepEqual(afterUndo.workspace.groupCamera,savedGraph.workspace.groupCamera);
    await key('Control+y');assert.equal((await get()).instances.length,1);
    await key('Control+z');assert.deepEqual((await save()).project,savedGraph.project);
    await importTop('reg delayed; always @(posedge clk) delayed <= n;');
    const partial=await get();
    assert.ok(partial.readOnlyDiagram);
    await first.dblclick();await pause(240);await key('x');
    await intact(partial,'read-only drawing changed');
    assert.match(await one('.arch-hint168').innerText(),/唯讀圖不能|Read-only drawing/);
    await shot('partial');
    console.log('PASS',width,'RTL block undo/redo, read-only hint and data');

  }catch(e){await shot('error');throw e}finally{await context.close()}
}
(async()=>{
  const b=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'});
  try{for(const width of [1280,1440])await check(b,width);assert.deepEqual(errors,[])}
  finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,1100),errors.slice(0,4));process.exitCode=1});
