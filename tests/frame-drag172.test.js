'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const F=require('../src/architecture-flow');
const {plan}=require('../src/frame-drag172');
const block=(name,x,y=100)=>({name,instanceId:name,key:'block:'+name,x,y,width:120,height:60});
const frame=(name,...blocks)=>({id:name,name,blocks});
function scene(nodes,frameSpecs){
 const s={nodes,frameSpecs};
 return {...s,frames:F.frameBoxes(s)};
}
test('frame drop previews the original bounds, then joins or leaves exactly once',()=>{
 const a=block('a',80),b=block('b',520),c=block('c',300,300),first=scene([a,b,c],[frame('F','a','b')]);
 const prior=JSON.stringify(first);
 const drop=plan(first,[c],0,-157);
 assert.equal(drop.hints[0].to.id,'F');
 assert.deepEqual(drop.frames,[frame('F','a','b','c')]);
 // Edge intersects but centre is outside. Explain the actual obstacle.
 assert.equal(plan(first,[c],0,-140).conflict,'F');
 assert.equal(JSON.stringify(first),prior);
 const inside=block('c',300,143),next=scene([a,b,inside],drop.frames);
 assert.equal(plan(next,[inside],20,-22).frames,undefined);
 const leave=plan(next,[inside],0,157);
 assert.deepEqual(leave.frames,first.frameSpecs);
 assert.equal(leave.hints[0].from.name,'F');assert.equal(leave.hints[0].to,undefined);
});
test('moving a frame rejects a nonmember in the empty centre and intersections between frames',()=>{
 const a=block('a',80),b=block('b',520),c=block('c',300,300);
 const first=scene([a,b,c],[frame('F','a','b')]);
 assert.equal(plan(first,[a,b],0,200,'F').conflict,'c');
 const moved=plan(first,[a,b],8,35,'F');
 assert.equal(moved.conflict,undefined);assert.equal(moved.frames,undefined);
 const lower=scene([a,b,c,block('d',700,300)],[frame('F','a','b'),frame('G','c','d')]);
 assert.equal(plan(lower,[a,b],0,90,'F').conflict,'G');
});
test('a block can change owners but cannot sweep an unrelated block into an expanding frame',()=>{
 const a=block('a',80),b=block('b',520),c=block('c',300,300),d=block('d',700,300);
 const s=scene([a,b,c,d],[frame('F','a','b'),frame('G','c','d')]);
 assert.deepEqual(plan(s,[c],0,-200).frames,[frame('F','a','b','c'),frame('G','d')]);
 const expanded=scene([a,b,c,block('near',440,190)],[frame('F','a','b')]);
 assert.equal(plan(expanded,[c],0,-157).conflict,'near');
});
test('older unresolved frames keep nonmembers outside the membership list and allow unrelated edits',()=>{
 const a=block('a',80),b=block('b',520),c=block('c',300),d=block('d',700,300);
 const legacy=scene([a,b,c,d],[frame('F','a','b')]);
 assert.equal(plan(legacy,[d],100,0).conflict,undefined);
 assert.equal(plan(legacy,[d],100,0).frames,undefined);
 assert.equal(plan(legacy,[a,b],0,10,'F').conflict,'c');
 assert.equal(plan(legacy,[a,b],0,200,'F').conflict,undefined);
 assert.equal(plan(legacy,[c],0,200).frames,undefined);
 assert.deepEqual(plan(scene([d],[]),[d],1,1),{});
});
