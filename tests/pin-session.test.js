'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function env(){
 const listeners={},root={document:{documentElement:{lang:'en'},addEventListener:(k,f)=>listeners[k]=f},addEventListener(){}};
 root.window=root;root.globalThis=root;
 vm.runInNewContext(fs.readFileSync(require.resolve('../src/editor/session'),'utf8'),root);
 const state={revision:1,scope:'top',project:'p'};
 const session=root.WIUEditSession.create({version:()=>({...state})});
 const el=()=>({isConnected:true,value:'old',removeAttribute(){},setAttribute(){},focus(){},select(){},setSelectionRange(){}});
 return {session,state,el,input(field,value){field.value=value;listeners.input({target:field})}};
}
test('pin edit is still bound to the initial pin across a redraw and invalidation',()=>{
 const {session:s,el,input,state}=env(),a=el(),b=el(),result=[];
 const target=s.target('pin','cpu::req','expression');
 s.begin({target,el:a,locate:t=>{assert.equal(t,target);return b},submit:(v,t)=>result.push([v,t.id])});
 input(a,'new');a.isConnected=false;s.restore();assert.equal(b.value,'new');
 input(a,'ignored');assert.equal(s.finish(),'committed');assert.deepEqual(result,[['new','cpu::req']]);
 s.begin({target,el:b,submit:()=>assert.fail()});input(b,'pending');state.revision++;
 assert.equal(s.finish(),'invalid');assert.equal(b.value,'pending');s.cancel();
});
test('leaving a pin while confirmation is open never saves early or applies twice',()=>{
 const {session:s,el,input}=env(),a=el(),calls=[];
 const target=s.target('pin','u0::a','expression'), dialog={open:true,contains:()=>false,addEventListener(){}};
 s.begin({target,el:a,submit:(v,t)=>({dialog,commit:()=>calls.push([t.id,v])})});
 input(a,'next');assert.equal(s.finish(),'confirm');assert.equal(s.finish(),'confirm');
 assert.equal(a.value,'next');assert.equal(s.active,target);assert.deepEqual(calls,[]);
 assert.equal(s.finish(s.target('pin','u1::b','expression')),'confirm');assert.deepEqual(calls,[]);
 assert.equal(s.finish(target),'committed');assert.equal(s.finish(),'unchanged');
 assert.deepEqual(calls,[['u0::a','next']]);
});
test('when an editor is recreated only a confirmed pin may advance the cursor',()=>{
 const {session:s,el,input}=env(),a=el(),target=s.target('pin','u0::a','parallel');
 let moves=0,commits=0;
 s.begin({target,el:a,submit:v=>{if(v==='bad')throw Error('fix');commits++},move:()=>moves++});
 const key=()=>s.key({target:a,key:'Tab',preventDefault(){},stopPropagation(){}});
 input(a,'bad');key();assert.equal(a.value,'bad');assert.equal(moves,0);assert.equal(commits,0);
 input(a,'ok');key();assert.equal(moves,1);assert.equal(commits,1);
});

test('only approval resumes the requested key and direction once, after the modal closes',()=>{
 for(const [key,reverse] of [['Tab',true],['Tab',false],['Enter',false]]){
  const {session:s,el,input}=env(),field=el(),t=s.target('pin','u2::req','expression'),calls=[];
  const dialog={open:true,close(){this.open=false;calls.push('closed')},addEventListener(){}};
  s.begin({target:t,el:field,submit:()=>({dialog,commit:()=>calls.push('applied')}),
   move:(k,r)=>calls.push([k,r,dialog.open])});
  input(field,'new_wire');
  s.key({target:field,key,shiftKey:reverse,preventDefault(){},stopPropagation(){}});
  assert.deepEqual(calls,[]);assert.equal(s.finish(),'confirm');
  assert.equal(s.finish(t),'committed');assert.equal(s.finish(),'unchanged');
  assert.deepEqual(calls,['applied','closed',[key,reverse,false]]);
 }
});
