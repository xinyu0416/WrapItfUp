/* Opt-in interface layout. The plan is a drawing transaction, never an RTL edit. */
(function(root,factory){
 const api=factory(root);
 root.WIUSystemPlacement=api;
 if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis,function(root){
 'use strict';
 const dep=(key,file)=>root[key]||(typeof require==='function'?require('./'+file):null);
 const plans=new WeakMap();
 const empty=()=>({left:0,right:0,top:0,bottom:0});
 const snapshot=p=>JSON.stringify([p.workbook.projectId,p.instances,p.modules.map(m=>[m.id,m.name,m.ports,m.parameters]),
   p.nets,p.connections,p.assigns,p.parameters,p.workbook.diagrams,p.workbook.instanceLayouts,p.workbook.graphPositions,
   p.workbook.layoutLocks,p.workbook.wireRoutes,p.workbook.graphAutoR99]);

 function plan(p,id,links,mode='vertical'){
  const result={patch:{},sides:{},counts:empty(),warnings:[],peers:[],blocked:'',changed:false};
  const block=why=>({...result,blocked:why,changed:false});
  const inst=p.instances.find(i=>i.id===id),mod=inst&&p.modules.find(m=>m.name===inst.module);
  if(!mod?.ports?.length)return block('請選擇有接腳的實例。');
  if(!Array.isArray(links)||!['vertical','horizontal'].includes(mode))return block('找不到介面或排版模式。');
  const wb=p.workbook,cfg=wb.instanceLayouts?.[id]||{},horizontal=mode==='horizontal';
  const input=horizontal?'top':'left',output=horizontal?'bottom':'right',axis=horizontal?'y':'x';
  const names=new Map(p.instances.map(i=>[i.id,i.name]));
  names.set('@top','Top');
  const choices=new Map(),portNames=new Set(mod.ports.map(port=>port.name));
  const groups=new Map(),sides=new Map(),peers=new Map();
  // The master/request direction wins over individual response pins. Explicitly
  // placed two-ended peers also have a physical relation we can keep.
  for(const link of links){
   if(link.a!==id&&link.b!==id)continue;
   const peer=link.a===id?link.b:link.a;
   if(peer===id)continue;
   const here=wb.graphPositions?.[id]?.[axis],there=wb.graphPositions?.[peer]?.[axis];
   const aligned=Number.isFinite(here)&&Number.isFinite(there)&&here!==there;
   const explicit=link.protocol&&link.protocol!=='Signal';
   for(const sig of link.signals){
    const local=sig.from===id?sig.src:sig.to===id?sig.dst:null;
    if(!portNames.has(local))continue;
    const outward=aligned?there>here:explicit?link.a===id:sig.from===id;
    // Unrelated Top pins may travel in opposite directions. Keep different
    // interfaces distinct, including read and write paths to one peer.
    const group=JSON.stringify([peer,explicit?link.id||link.name:'',!explicit&&peer==='@top'?outward:null]);
    if(!groups.has(group))groups.set(group,{peer,score:0,rank:groups.size});
    const entry=groups.get(group);
    entry.score+=(outward?1:-1)*(explicit?4:sig.width>1?2:1);
    if(!choices.has(local))choices.set(local,new Set());
    choices.get(local).add(entry);
   }
  }
  if(!choices.size)return block('這顆實例還沒有可供排版的連線。');
  const W=dep('WIUWorkbook','workbook'),diagram=W.makeDiagram(p,mod.id);
  const original=new Map(['left','right'].flatMap(side=>diagram.signals[side].map(pin=>[pin.id,side])));
  let ambiguous=0,unlinked=0;
  const rank=new Map();
  for(const pin of mod.ports){
   const options=choices.get(pin.name);
   const originalSide=horizontal?cfg.pinSides?.[pin.id]:cfg.interfaceSides?.[pin.id]||original.get(pin.id);
   const fallback=[input,output].includes(originalSide)?originalSide:pin.direction==='output'?output:input;
   let side=fallback,peer=null;
   if(options?.size===1){
    const only=options.values().next().value;
    peer=only.peer;
    side=only.score>0?output:only.score<0?input:only.peer==='@top'?fallback:input;
    rank.set(pin.id,only.rank);
   }else if(options?.size>1){
    const dirs=new Set([...options].map(o=>Math.sign(o.score)));
    if(dirs.size===1&&!dirs.has(0))side=dirs.has(1)?output:input;
    else ambiguous++;
    peer='@shared';
   }else unlinked++;
   sides.set(pin.id,side);
   result.counts[side]++;
   const key=JSON.stringify([peer,side]);
   if(!peers.has(key))peers.set(key,{id:peer,name:peer==='@shared'?'多個端點':names.get(peer)||'未連線或固定值',side,count:0});
   peers.get(key).count++;
  }
  result.sides=Object.fromEntries(sides);
  result.peers=[...peers.values()];
  const order=mod.ports.map(pin=>pin.id).sort((a,b)=>(rank.get(a)??Infinity)-(rank.get(b)??Infinity));
  const patch=horizontal?{shape:'bar',pinSides:result.sides}:{shape:'box',interfaceSides:result.sides,interfaceOrder:order};
  result.patch=patch;
  if(ambiguous)result.warnings.push(ambiguous+' 個接腳連至兩側，沿用原側或依方向放置。');
  if(unlinked)result.warnings.push(unlinked+' 個接腳沒有直接路徑，沿用原側或依方向放置。');
  if((wb.layoutLocks||[]).includes(id))return block('實例位置已鎖定，請先解除鎖定。');
  const touches=key=>key.split('|',2).some(v=>v.startsWith(id+'::'));
  if(Object.keys(wb.wireRoutes||{}).some(touches)||
    Object.entries(wb.graphAutoR99?.routes||{}).some(([k,v])=>v?.manual&&touches(k)))
   return block('此實例有手動轉折，請先調整手動路徑，避免覆蓋走線。');
  if(Object.values(wb.graphAutoR99?.routes||{}).some(v=>v?.manual))
   return block('圖面含已儲存的手動路徑，這次保留原配置。');
  if(Object.keys(wb.wireRoutes||{}).length)result.warnings.push('其他實例的手動轉折會保留，套用後請檢查線距。');
  if(wb.graphAutoR99)result.warnings.push('套用後會重新計算自動走線。');
  const layout={...cfg,...patch};
  result.changed=JSON.stringify(cfg)!==JSON.stringify(layout);
  if(!result.changed)return result;
  const layouts={...wb.instanceLayouts,[id]:layout};
  if(Object.keys(wb.graphPositions||{}).length||wb.layoutLocks?.length){
   // Layout-only projections never enter the full router. Do not relocate
   // authored positions or make a locked neighbour absorb a larger pin bank.
   const G=dep('WIUTopScene','graph-scene');
   const trial={...p,workbook:{...wb,instanceLayouts:layouts,graphAutoR99:undefined}};
   const before=G.create(p,{layoutOnly:true}),after=G.create(trial,{layoutOnly:true});
   const old=new Map(before.placed.map(b=>[b.instance.id,b]));
   const target=after.placed.find(b=>b.instance.id===id);
   const locks=new Set(wb.layoutLocks||[]);
   for(const item of after.placed){
    const k=item.instance.id,b=old.get(k);
    if((locks.has(k)||wb.graphPositions?.[k])&&(item.x!==b.x||item.y!==b.y))
     return block('新尺寸會移動已定位的 '+item.instance.name+'，請先在接線圖挪出空間。');
    if(k!==id&&item.x<target.x+target.width&&target.x<item.x+item.width&&
      item.y<target.y+target.height&&target.y<item.y+item.height)
     return block('新尺寸會與 '+item.instance.name+' 重疊，請先在接線圖挪出空間。');
   }
  }
  plans.set(result,{id,before:snapshot(p),layout:JSON.parse(JSON.stringify(layout))});
  return result;
 }
 function apply(p,id,preview){
  if(preview?.blocked)throw Error(preview.blocked);
  if(preview?.changed===false)return p;
  const entry=plans.get(preview);
  if(!entry||entry.id!==id||snapshot(p)!==entry.before)throw Error('畫面已變更，請重新預覽排版。');
  const wb=p.workbook;
  wb.instanceLayouts={...wb.instanceLayouts,[id]:entry.layout};
  delete wb.graphAutoR99;
  return p;
 }
 return {plan,apply};
});
