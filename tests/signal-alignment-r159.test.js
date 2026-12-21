'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const D=require('../src/diagram-scene'),W=require('../src/workbook'),T=require('../src/port-clipboard');
const C=require('../src/assembly-core'),K=require('../src/assembly-company'),L=require('../src/assembly-learning');
const History=require('../src/history'),H=require('../src/hierarchy'),Demo=require('../src/hierarchy-demo');
const layout={blockY:48,blockHeight:504};
const modes=['top','center','bottom'];
const code=fs.readFileSync(require.resolve('../src/editor'),'utf8');
function editor(){
 const ctx=vm.createContext({window:{WIUDiagramScene:D,WIUPortClipboard:T},uid:()=> 'fallback',
  normalizeFormatRuns:x=>x||[],cleanBitsText:String,colorValue:(x,d)=>x||d,cleanComment:x=>x||'',
  ensureLayoutState(){},COLORS:['#000'],isSpacerSignal:s=>!s.name});
 for(const name of ['normalizeProjectState','signalLayout','bestResizeHandleRatio']){
  const start=code.indexOf('function '+name+'(');
  assert.ok(start>=0);
  vm.runInContext(code.slice(start,code.indexOf(name==='normalizeProjectState'?'\n':'\nfunction ',start)),ctx);
 }
 return ctx;
}
function rows(prefix,n){return Array.from({length:n},(_,i)=>({id:prefix+i,name:prefix+i,bits:'1',direction:'input'}));}
const ys=(e,side)=>Array.from(e.signalLayout(side),r=>r.y);
test('nine independent interface alignments retain the original row pitch and keep middle grips off pins',()=>{
 const e=editor(),signals={left:rows('a',12),right:rows('b',3)};
 for(const [a,left] of modes.entries())for(const [b,right] of modes.entries()){
  e.state=e.normalizeProjectState({moduleName:'filter',layout,signals,signalAlign:{left,right}});
  for(const [side,n,start] of [['left',12,[84,129.5,175][a]],['right',3,[84,269,454][b]]]){
   const y=ys(e,side);
   assert.deepEqual(y,Array.from({length:n},(_,i)=>start+31*i));
   const grip=e.bestResizeHandleRatio(e.signalLayout(side),layout)*(layout.blockHeight-16)+8+layout.blockY;
   assert.ok(y.every(pin=>Math.abs(grip-pin)>=14));
  }
 }
});
test('alignment follows resizing, additions, spacers, a single pin and an empty side',()=>{
 const e=editor(),signals={left:[],right:rows('out',2)};
 signals.right.splice(1,0,{id:'gap',name:''});
 e.state=e.normalizeProjectState({moduleName:'core',layout,signals,signalAlign:{left:'center',right:'bottom'}});
 assert.deepEqual(ys(e,'left'),[]);
 assert.deepEqual(ys(e,'right'),[454,485,516]);
 assert.equal(e.signalLayout('right')[1].name,'');
 e.state.signals.left=rows('in',1);
 assert.deepEqual(ys(e,'left'),[300]);
 e.state.layout.blockHeight+=41;
 assert.deepEqual(ys(e,'left'),[320.5]);
 assert.deepEqual(ys(e,'right'),[495,526,557]);
 e.state.signals.right.pop();
 assert.deepEqual(ys(e,'right'),[526,557]);
 e.state.layout.blockY=24;
 assert.deepEqual(ys(e,'left'),[296.5]);
 assert.equal(ys(e,'right').at(-1),533);
 for(const mode of modes)assert.equal(D.signalStart({blockY:48,blockHeight:72+31*99},100,mode),84);
});
test('old files keep the fixed first row, invalid settings are dropped and the default is sparse',()=>{
 const e=editor(),raw={moduleName:'core',signals:{left:rows('i',1),right:[]},layout:{...layout,blockY:24}};
 for(const signalAlign of [undefined,null,{},'bottom',{left:'bad',right:['center'],extra:123}]){
  e.state=e.normalizeProjectState({...raw,signalAlign});
  assert.equal(Object.hasOwn(e.state,'signalAlign'),false);
  assert.deepEqual(ys(e,'left'),[84]);
 }
 const p=W.normalize(L.makeProject()),prior=structuredClone(p);
 assert.equal(W.setSignalAlignment(p,'top','left','top'),false);
 assert.throws(()=>W.setSignalAlignment(p,'top','other','center'));
 assert.throws(()=>W.setSignalAlignment(p,'top','left','bad'));
 assert.deepEqual(p,prior);
 W.setSignalAlignment(p,'top','right','center');
 W.setSignalAlignment(p,'top','right','top');
 assert.equal(Object.hasOwn(W.makeDiagram(p,'top'),'signalAlign'),false);
});
test('only sheet geometry changes through Undo/Redo and v1 file save, including RTL and org sources',()=>{
 let p=W.normalize(L.makeProject());
 const base=structuredClone(p),id=p.modules[0].id,rtl=C.exportVerilog(p),org=K.org(p);
 const changes=[];
 for(const [key,side,mode] of [['top','right','center'],[id,'left','bottom'],[id,'right','center'],[id,'right','top']]){
  const prev=structuredClone(p);
  assert.ok(W.setSignalAlignment(p,key,side,mode));
  p=W.normalize(p,prev);changes.push({patch:History.changes(prev,p)});
  assert.equal(W.setSignalAlignment(p,key,side,mode),false);
 }
 for(const entry of [...changes].reverse())p=W.normalize(History.apply(p,entry,true));
 assert.deepEqual(p,base);
 for(const entry of changes)p=W.normalize(History.apply(p,entry,false));
 p=W.read(W.envelope(p)).project;
 assert.deepEqual(W.makeDiagram(p,id).signalAlign,{left:'bottom'});
 assert.deepEqual(W.makeDiagram(p,'top').signalAlign,{right:'center'});
 assert.equal(C.exportVerilog(p),rtl);
 assert.equal(K.org(p),org);
 assert.deepEqual(p.rtlSources,base.rtlSources);
 assert.deepEqual(p.connections,base.connections);
 assert.equal(p.orgEdited,base.orgEdited);
});
test('v2 shared body keeps its own alignment after entering through another instance',()=>{
 const p=Demo.create(),local=H.view(p,['p2']);
 W.setSignalAlignment(local,'top','right','center');
 const next=H.put(p,['p2'],local),file=W.envelope(next);
 assert.equal(file.schemaVersion,2);
 const restored=W.read(file).project;
 assert.deepEqual(W.makeDiagram(H.view(restored,['p0']),'top').signalAlign,{right:'center'});
 assert.equal(W.makeDiagram(restored,'top').signalAlign,undefined);
 assert.deepEqual(restored.rtlSources,p.rtlSources);
 assert.deepEqual(restored.connections,p.connections);
});
