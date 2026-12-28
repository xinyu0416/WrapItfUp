'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');

// CommonJS imports isolate exports, while the offline page executes classic
// scripts against one window. Reproduce that page order without a DOM shim.
function loadFlows(){
  const root=path.join(__dirname,'..');
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const names=new Set(['assembly-defines.js','assembly-core.js','assembly-parser.js',
    'assembly-actions.js','assembly-flow.js','assembly-workflow-ui.js','architecture-flow.js',
    'group-diagram-ui.js','import-review-r118.js']);
  const page=vm.createContext({TextEncoder,TextDecoder});
  vm.runInContext('window=globalThis;self=globalThis',page);
  let assembly,architecture;
  for(const match of html.matchAll(/<script\b[^>]*\bsrc=["'](?:\.\/)?src\/([^"']+)["'][^>]*>/gi)){
    const file=match[1];
    if(!names.has(file))continue;
    vm.runInContext(fs.readFileSync(path.join(root,'src',file),'utf8'),page,{filename:file});
    if(file==='assembly-flow.js')assembly=page.WIUFlow;
    if(file==='architecture-flow.js')architecture=page.WIUArchitectureFlow;
  }
  assert.ok(assembly,'index.html must load assembly-flow.js');
  assert.ok(architecture,'index.html must expose the drawing API independently');
  assert.equal(page.WIUFlow,assembly,'a later script replaced the assembly API');
  assert.equal(page.WIUArchitectureFlow,architecture);
  assert.notEqual(assembly,architecture);
  return page;
}

test('classic scripts keep assembly, import and drawing methods available together',()=>{
  const page=loadFlows();
  for(const name of ['planInstances','parseInterface','makePlaceholder','addTopInterface',
    'previewAutoConnect','applyAutoConnect','retireReplacedSources','previewReplacement','tutorialTasks']){
    assert.equal(typeof page.WIUFlow[name],'function','WIUFlow.'+name);
  }
  for(const name of ['draw','project','classify']){
    assert.equal(typeof page.WIUArchitectureFlow[name],'function','WIUArchitectureFlow.'+name);
  }
});

test('Top interfaces, quick add and batch plans still work after the drawing scripts load',()=>{
  const {WIUCore:core,WIUFlow:flow}=loadFlows();
  const p=core.newProject();
  p.top='demo_top';
  const ports='input clk\noutput data [7:0]';
  const stub=flow.makePlaceholder('demo_lane',ports);
  assert.equal(stub.issues.length,0);
  p.modules.push(stub.module);
  const top=flow.addTopInterface(p,ports);
  assert.equal(top.issues.length,0);
  assert.equal(top.project.nets.find(n=>n.name==='data').range,'[7:0]');
  const one=flow.planInstances(top.project,'demo_lane',{count:1});
  assert.equal(one.added[0].name,'demo_lane_inst');
  const many=flow.planInstances(one.project,'demo_lane',{count:2,numbered:true,base:'lane',start:1});
  assert.deepEqual(Array.from(many.added,i=>i.name),['lane1','lane2']);
  assert.equal(many.project.instances.length,3);
  assert.equal(one.project.instances.length,1);
  assert.equal(p.instances.length,0);
});
