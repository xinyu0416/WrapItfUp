'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const A=require('../src/assembly-actions'),R=require('../src/workflow-r119'),P=require('../src/port-table');
const H=require('../src/history'),agent=require('../src/agent-tools');
const fixture=require('./fixtures/paste-41.cjs');
const connect=()=>require('../src/commands/connection').connection;
function undo(before,after){
  const entry={patch:H.changes(before,after)};
  const restored=H.apply(after,entry,true);
  assert.deepEqual(restored,before);
  assert.deepEqual(H.apply(restored,entry,false),after);
}
function loaded(){
  const {project,tsv}=fixture(),p=R.pastedConnections(project,tsv,{create:true}).project;
  p.workbook.graphAutoR99={autoSize:{active:true,manual:false},routes:{legacy:{points:[[1,2],[1,3]]}}};
  return p;
}
test('connection edits use the locked pin identity, preserve adjacent bindings and match MCP',()=>{
  const p=loaded(),pin=A.pinRows(p).find(r=>r.key==='ingress::clk_axi');
  p.instances.reverse();p.connections.reverse();
  const before=structuredClone(p),target={key:pin.key,portId:pin.port.id,expr:'rst_n'};
  const out=connect().apply(p,[target]).project,expected=structuredClone(p);
  expected.connections.find(c=>c.id===pin.connection.id).expr='rst_n';expected.orgEdited=true;
  assert.deepEqual(out,expected);assert.deepEqual(before,p);undo(p,out);
  const mcp=agent.simulate(p,{commands:[{op:'connect',instance:pin.instanceName,port:pin.port.name,expr:target.expr}]});
  assert.ok(mcp.preview.canApply);assert.deepEqual(mcp.next,out);assert.deepEqual(before,p);
  for(const expr of [null,'',"1'b0"]){
    const q=connect().apply(p,[{...target,expr}]).project;
    assert.equal(q.connections.find(c=>c.id===pin.connection.id)?.expr,expr??undefined);
    undo(p,q);
  }
});
test('out-of-scope, mixed, stale and duplicate targets reject the entire proposal',()=>{
  const p=loaded(),before=structuredClone(p),a={key:'ingress::clk_axi',expr:'rst_n'},b={key:'egress::clk_axi',expr:'rst_n'};
  for(const edits of [[a,{...b,instance:'ingress',port:'clk_axi'}],[a,{...b,portId:'gone'}],
    [a,{...b,top:'override'}],[a,{...b,key:'unknown::clk_axi'}],[a,a],[a,{...b,expr:false}]]){
    assert.throws(()=>connect().apply(p,edits));assert.deepEqual(p,before);
  }
  for(const extra of [{assigns:[]},{nets:[{id:'foreign',name:'unrelated',direction:'wire'}]},
    {updates:[{...p.nets[0],direction:'output',from:'input'}]}]){
    assert.throws(()=>connect().apply(p,[a],extra));assert.deepEqual(p,before);
  }
  // The write guard must catch a wrong endpoint or a side effect in a lower-level operation.
  const old=A.applyConnections;
  try{
    for(const corrupt of [q=>{q.workbook.graphAutoR99.autoSize.active=false},
      q=>{q.connections.find(c=>c.instance==='egress'&&c.port==='clk_axi').expr='rst_n'}]){
      A.applyConnections=(q,c)=>{old(q,c);corrupt(q);return q};
      assert.throws(()=>connect().apply(p,[a]),/超出|Unexpected/);assert.deepEqual(p,before);
    }
  }finally{A.applyConnections=old}
});
test('strict paste reports every malformed, conflicting and unknown row without exposing a partial project',()=>{
  const {project:p}=fixture(),before=structuredClone(p);
  const text=['ingress_inst.clk_axi\tclk_axi','missing.bad\tclk_axi','ingress_inst.in_data\tclk_axi[0]',
    'egress_inst.out_valid\tshared','ingress_inst.in_ready\tshared','egress_inst.out_ready\tready\textra',
    'decode_pkt_inst.rst_n\treset\tmore'].join('\n');
  const plan=R.pastedConnections(p,text,{create:true});
  assert.ok(plan.errors.length);assert.deepEqual(plan.rows.filter(r=>r.errors.length).map(r=>r.line),[2,3,4,5,6,7]);
  assert.equal(plan.rows[5].raw,'ready\textra');
  assert.deepEqual(plan.project,before);assert.deepEqual(p,before);
  const retry=R.pastedConnections(p,plan.rows.map(r=>r.name+'\t'+r.raw).join('\n'),{create:true});
  assert.ok(retry.errors.length);assert.deepEqual(retry.project,before);
  const fixed=R.pastedConnections(p,fixture().tsv,{create:true});
  assert.deepEqual(fixed.errors,[]);assert.equal(fixed.project.connections.length,41);
  assert.equal(fixed.project.nets.length,24);assert.deepEqual(p,before);undo(p,fixed.project);
});
test('parallel paste targets IDs even when displayed names change, and rejects a replaced pin',()=>{
  const p=loaded(),i=p.instances.find(x=>x.id==='ingress');
  p.instances.push({...i,id:'sibling',name:'sibling'});
  const pin=P.rows(p,P.modules(p)[0]).find(r=>r.name==='clk_axi').cells[0];
  assert.ok(pin.portId);
  p.instances.reverse();p.instances.find(it=>it.id==='sibling').name=i.name;i.name='renamed';
  const plan=P.plan(p,[{pin,raw:'rst_n'}]);
  assert.deepEqual(plan.errors,[]);assert.equal(plan.changes[0].instance,i.id);assert.equal(plan.changes[0].portId,pin.portId);
  p.modules.find(m=>m.name===i.module).ports.find(v=>v.id===pin.portId).id='different';
  const stale=P.plan(p,[{pin,raw:'rst_n'}]);
  assert.ok(stale.errors.length);assert.deepEqual(stale.changes,[]);
});

test('parallel paste names every malformed row before creating a candidate',()=>{
  const rows=[1,2,3].map(()=>({cells:[{},{}]})),first={left:0,right:0,top:0,bottom:0};
  assert.throws(()=>P.paste(rows,first,'a\tb\nc\nd\te\tf'),e=>
    e.message.includes('第 2 列')&&e.message.includes('第 3 列')&&e.message.includes('欄數'));
  assert.throws(()=>P.paste(rows,first,'a\nb\nc\nd\ne'),e=>
    e.message.includes('第 4 列')&&e.message.includes('第 5 列')&&e.message.includes('範圍'));
});
