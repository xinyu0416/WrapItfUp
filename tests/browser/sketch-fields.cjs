'use strict';
// node tests/browser/sketch-fields.cjs [offline.html] [matching-project-root]
// Compare complete project objects from the four rename paths, including layout.
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[3]||path.join(__dirname,'../..'));
const {batch}=require(path.join(root,'mcp/drawing170'));
const file=path.resolve(process.argv[2]||path.join(root,'preview','WrapItfUp-r'+require('../../src/release').number+'-offline.html'));
const fanout=[
  'module drive(output [31:0] payload);endmodule',
  'module load(input [31:0] payload);endmodule',
  'module fanout();wire [31:0] BUS;',
  'drive u_src(.payload(BUS));load u_a(.payload(BUS));load u_b(.payload(BUS));',
  'endmodule'
].join('\n');
async function run(browser,width,test){
  const c=await browser.newContext({offline:true,locale:'zh-TW',viewport:{width,height:width===1440?900:720}});
  try{
    const p=await c.newPage(),errors=[];
    p.setDefaultTimeout(6500);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
    const tick=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    const data=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
    const one=s=>p.locator(s+':visible').first(),inline=one('.inline168 input');
    const act=async name=>{await one('[data-action="'+name+'"]').click();await tick()};
    const key=async name=>{await p.keyboard.press(name);await tick()};
    const redraw=async()=>{await p.evaluate(()=>window.__WIU_ASSEMBLY__.render());await tick()};
    await p.goto(pathToFileURL(file).href);
    await p.locator('body:not([data-wiu-boot])').waitFor({state:'attached'});await tick();
    await test({p,width,one,inline,key,tick,act,data,redraw});
    assert.deepEqual(errors,[]);
    console.log('PASS',width,test.name,'console clean');
  }finally{await c.close()}
}
async function sketches({p,width,one,inline,key,tick,act,data,redraw}){
  const block=name=>p.locator('[data-arch-node]').filter({hasText:name}).first();
  for(const name of ['CPU','RAM']){
    await act('arch-add');await inline.fill(name);await key('Enter');
  }
  await block('RAM').click();await tick();await key('Control+c');await key('Control+v');await key('Escape');
  const {instances}=await data();
  assert.equal(instances.length,3);
  assert.equal(instances[1].module,instances[2].module);
  await key('a');
  for(const ram of instances.slice(1)){
    await block('CPU').click();await tick();await one('[data-arch-node*="'+ram.id+'"]').click();
    await inline.fill('BUS 32b');await key('Enter');
  }
  await key('s');await key('Escape');
  const before=await data(),links=before.workbook.sketchLinks;
  assert.deepEqual(links.map(s=>s.label??s.name),['BUS','BUS']);
  const id=links[1].id,label='資料通道 / 新名';
  const expected=structuredClone(before);expected.workbook.sketchLinks[1].label=label;
  const target=one('[data-arch-edge*="'+id+'"] [data-arch-part=label]');
  const verify=async via=>{
    assert.deepEqual(await data(),expected,via+' must only change the second label');
    await key('Control+z');
    assert.deepEqual(await data(),before,via+' single undo must restore the whole project');
    console.log('PASS',width,via,'duplicate labels, exact one-field diff, one undo');
  };
  await target.dblclick();await tick();assert.equal(await inline.inputValue(),'BUS');
  await inline.fill(label);await redraw();assert.equal(await inline.inputValue(),label);
  assert.deepEqual(await data(),before);
  await key('Enter');await verify('canvas');await key('Escape');
  await target.click();await tick();const panel=one('[data-wire171=label]');
  await panel.fill(label);await redraw();assert.equal(await panel.inputValue(),label);
  assert.equal(await one('[data-wire171=width]').inputValue(),'32');
  assert.deepEqual(await data(),before);
  await key('Enter');await verify('panel');await key('Escape');
  await act('graph-table');
  const cell=one('[data-sketch170="'+id+'"] [data-cell170=label]');
  await cell.fill(label);await key('Enter');await verify('table');
  const edit={op:'editWire',wire:id,name:label};
  const viaMCP=batch(before,[edit]);assert.deepEqual(viaMCP.errors,[]);
  assert.deepEqual(viaMCP.project,expected,'MCP and all three UI edits must produce identical project data');
  const ambiguous=batch(before,[{...edit,wire:'BUS'}]);
  assert.equal(ambiguous.errors[0]?.candidates?.length,2);assert.deepEqual(ambiguous.project,before);
  console.log('PASS',width,'MCP exact UI match, ambiguous reference rejected');
  // A legacy sketch may have no saved architecture layout. An alias edit
  // may not manufacture a layout or modify any other field on such files.
  const legacy=structuredClone(before);delete legacy.workbook.groupDiagram;
  const next=structuredClone(legacy);next.workbook.sketchLinks[1].label=label;
  const out=batch(legacy,[edit]);assert.deepEqual(out.errors,[]);
  assert.equal(Object.hasOwn(out.project.workbook,'groupDiagram'),false,'MCP rename created workbook.groupDiagram');
  assert.deepEqual(out.project,next);
}
async function rtl({p,width,one,inline,key,tick,act,data}){
  await act('import-rtl');
  await p.locator('#r118-intake-files').setInputFiles({name:'fanout.v',mimeType:'text/plain',buffer:Buffer.from(fanout)});
  await one('[data-dialog=apply]').click();await tick();await one('[data-dialog=apply]').click();
  const labels=p.locator('[data-arch-edge] [data-arch-part=label]:visible');
  await labels.first().waitFor();await tick();
  assert.equal(await labels.count(),2);
  const before=await data(),net=before.nets.find(n=>n.name==='BUS'),label='送往記憶體';
  const target=labels.last(),id=await target.evaluate(el=>el.closest('[data-arch-edge]').dataset.archEdge);
  await target.dblclick();await inline.fill(label);await key('Enter');
  const branch=await data();
  assert.deepEqual(branch.workbook.displayNames.edges,{[id]:label});
  assert.deepEqual(branch.workbook.displayNames.nets,before.workbook.displayNames?.nets);
  assert.deepEqual(branch.nets,before.nets);assert.deepEqual(branch.connections,before.connections);
  assert.equal((await labels.allTextContents()).filter(t=>t.trim()===label).length,1);
  await key('Control+z');assert.deepEqual(await data(),before);await key('Escape');
  await target.click();await tick();
  await one('[data-wire171=label]').fill(label);await key('Enter');
  assert.deepEqual(await data(),branch,'panel and canvas must change the same branch');
  await key('Control+z');assert.deepEqual(await data(),before);await key('Escape');
  const whole=batch(before,[{op:'editWire',wire:net.id,name:label}]);
  assert.deepEqual(whole.errors,[]);assert.deepEqual(whole.project.workbook.displayNames.nets,{[net.id]:label});
  assert.deepEqual(whole.project.workbook.displayNames.edges,before.workbook.displayNames?.edges);
  assert.deepEqual(whole.project.nets,before.nets);assert.deepEqual(whole.project.connections,before.connections);
  console.log('PASS',width,'web single branch, MCP whole wire, RTL untouched');
  await p.locator('details').filter({has:p.locator('[data-action=wb-graph]')}).locator('summary:visible').first().click();
  await act('wb-graph');
  const wire=one('[data-wire-name=BUS]');
  await wire.click();await wire.fill('PAYLOAD[32:1]');await key('Enter');
  const physical=await data();
  assert.equal(physical.nets.find(n=>n.id===net.id).name,'PAYLOAD');
  assert.equal(physical.nets.find(n=>n.id===net.id).range,'[32:1]');
  assert.equal(physical.connections.filter(c=>c.expr==='PAYLOAD').length,3);
  assert.deepEqual(physical.workbook.displayNames,before.workbook.displayNames);
  console.log('PASS',width,'pin view data-wire-name changed the RTL wire and all three references');
}
(async()=>{
  const b=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'});
  try{
    console.log(file,b.version());
    for(const width of [1440,1280])for(const test of [sketches,rtl]){
      try{await run(b,width,test)}
      catch(e){console.error('FAIL',width,test.name,e.stack?.slice(0,1050)||e);process.exitCode=1}
    }
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
