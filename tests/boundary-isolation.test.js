'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const W=require('../src/workbook'),C=require('../src/assembly-core'),I=require('../src/import-review-r118');
const T=require('../src/rtl-top-import'),P=require('../src/drawing-pages170'),A=require('../src/architecture-actions'),H=require('../src/history');
function chip(){
  const pins='input wire cpu_apb_psel, input wire [31:0] cpu_apb_pwdata, output wire [31:0] cpu_apb_prdata, output wire cpu_apb_pready';
  const text='module bridge('+pins+', output wire [31:0] d); endmodule\nmodule sink(input wire [31:0] d); endmodule\n'+
    'module demo('+pins+'); wire [31:0] d; sink u_s(.d(d)); bridge u_b(.d(d),'+
    ['psel','pwdata','prdata','pready'].map(s=>'.cpu_apb_'+s+'(cpu_apb_'+s+')').join(',')+'); endmodule';
  return T.restore(I.intake(W.normalize(C.newProject()),[{text,name:'demo.v',role:'rtl'}]),'demo');
}
function sides(p,layer='path'){
  const edges=P.checked(p,{layer}).scene.edges.filter(e=>e.io&&e.type==='bus');
  assert.equal(edges.length,2);
  return ['input','output'].map(dir=>edges.find(e=>e.outerDirection===dir));
}
const roundtrip=p=>W.read(JSON.parse(JSON.stringify(W.envelope(p)))).project;
function expectUndo(original,p){
  const patch=H.changes(original,p);
  assert.ok(patch.length);
  assert.deepEqual(H.apply(p,{patch},true),JSON.parse(JSON.stringify(original)));
}
for(const i of [0,1]){
  test('APB name and arrow scope, side '+i,()=>{
    const p=chip(),e=sides(p)[i],before=JSON.stringify(p);
    const renamed=A.wireEdit(p,e,{label:'MY_BUS'}).project;
    assert.equal(sides(renamed)[i].label,'MY_BUS');
    assert.equal(sides(roundtrip(renamed),'all')[1-i].label,sides(p)[1-i].label);
    expectUndo(p,renamed);
    for(const [edit,field] of [[A.wireBoth,'bidirectional'],[A.wireReverse,'reverse']]){
      const changed=edit(p,e).project;
      const pair=sides(changed);
      assert.equal(A.wireData(changed,pair[i])[field],true);
      assert.equal(A.wireData(changed,pair[1-i])[field],false);
      assert.deepEqual([pair[1-i].forward,pair[1-i].reverse],[sides(p)[1-i].forward,sides(p)[1-i].reverse]);
      expectUndo(p,changed);
    }
    assert.equal(JSON.stringify(p),before);
  });
  test('read shared APB style without migration, detach only side '+i,()=>{
    const orig=chip(),base=sides(orig)[0].baseKey;
    orig.workbook.displayNames={edges:{[base]:'OLD'}};
    orig.workbook.wireStyles={[base]:{bidirectional:true,width:64}};
    const p=roundtrip(orig),snapshot=JSON.stringify(p),pair=sides(p);
    assert.deepEqual(pair.map(e=>e.label),['OLD','OLD']);
    assert.ok(pair.every(e=>e.forward&&e.reverse&&A.wireData(p,e).bidirectional));
    assert.equal(JSON.stringify(p),snapshot);
    const q=A.renameEdge(p,pair[i].key,'NEW').project;
    assert.equal(sides(q)[1-i].label,'OLD');
    assert.equal(sides(q)[i].label,'NEW');
    const r=A.wireBoth(p,pair[i]).project,arrows=sides(roundtrip(r));
    assert.ok(arrows[1-i].forward&&arrows[1-i].reverse);
    assert.notEqual(arrows[i].forward,arrows[i].reverse);
    const t=A.useRTLWidth(p,pair[i].key).project,widths=sides(roundtrip(t));
    assert.equal(widths[i].widthInfo.conflicts.length,0);
    assert.equal(widths[1-i].widthInfo.conflicts[0].width,64);
    assert.ok(widths.every(e=>e.forward&&e.reverse));
    for(const v of [q,r,t])expectUndo(p,v);
    assert.equal(JSON.stringify(p),snapshot);
  });
}
test('a pre-existing output override takes precedence over the shared caption and style',()=>{
  const p=chip(),base=sides(p)[0].baseKey,right=JSON.stringify([base,'output']);
  p.workbook.displayNames={edges:{[base]:'BUS',[right]:'RETURN'}};
  p.workbook.wireStyles={[base]:{reverse:true},[right]:{}};
  const pair=sides(p);
  assert.deepEqual(pair.map(e=>e.label),['BUS','RETURN']);
  assert.deepEqual(pair.map(e=>A.wireData(p,e).reverse),[true,false]);
});
