/* Structural tracing. A net belongs to an instance path, never just a
   definition. Keep bit intervals in LSB-first order even for ascending ports. */
(function(root){
 'use strict';
 const C=root.WIUCore||require('./assembly-core'),H=root.WIUHierarchy||require('./hierarchy');
 function trace(project,start,name){
  H.assertTree(project);
  const p=C.projectView(project),scopes=new Map(),byScope=new Map(),leaf=new Map(),limits=new Set();
  const id=JSON.stringify;
  const bodies=new Map((p.hierarchy?.bodies||[]).map(b=>[b.moduleId,b]));
  const defs=new Map(p.modules.map(m=>[m.id,m])),byName=new Map(p.modules.map(m=>[m.name,m]));
  function scope(path){
   const k=id(path);
   if(scopes.has(k))return scopes.get(k);
   if(scopes.size>=4096)throw Error('範圍超過 4096 層實例, 請從較小的分支追線.');
   let owner=p,body=p,names=[p.top],ctx=C.resolveParameters(p,{}).context;
   if(path.length){
    const prev=scope(path.slice(0,-1)),r=prev.children.get(path.at(-1));
    if(!r?.body)throw Error('找不到子圖, 請重新選擇訊號.');
    owner=r.mod;body=r.body;ctx=r.ctx;names=prev.names.concat(r.inst.name);
   }
   const nets=new Map((path.length?[...owner.ports,...body.nets]:body.nets).map(n=>[n.name,n]));
   const children=new Map(),s={path,names,ctx,nets,nodes:new Map(),children,body};
   scopes.set(k,s);
   for(const inst of body.instances){
    const mod=inst.defId?defs.get(inst.defId):byName.get(inst.module);
    if(!mod)continue;
    children.set(inst.id,{inst,mod,body:bodies.get(mod.id),ctx:C.resolveParameters(mod,inst.parameters||{},ctx).context});
   }
   return s;
  }
  function node(s,n){
   if(!s.nodes.has(n)){
    const net=s.nets.get(n);
    if(!net)throw Error('找不到訊號 '+n);
    const range=C.parseRange(net.range,s.ctx);
    s.nodes.set(n,{s,n,net,range,links:[],warnings:new Set(),visited:[]});
   }
   return s.nodes.get(n);
  }
  // Each segment describes a straight mapping from an expression to a net.
  // Operators are explicit stops. Never guess paths through combinational RTL.
  function parts(s,expr){
   const ast=C.parseExpression(C.expandDefines(expr,p)),segs=[];let width=0;
   function visit(a){
    const info=C.expressionInfo(a,s.nets,s.ctx);
    if(a.kind==='concat'||a.kind==='repeat'){
     const w=a.parts.reduce((sum,x)=>sum+C.expressionInfo(x,s.nets,s.ctx).width,0);
     if(!w||info.width/w>2048)throw Error('重複次數超限');
     for(let j=0;j<info.width/w;j++)for(let i=a.parts.length-1;i>=0;i--)visit(a.parts[i]);
     return;
    }
    if(a.kind==='select'||a.kind==='ref'){
     const r=info.refs[0];
     if(r){
      const u=node(s,r.name),z=u.range;
      segs.push({u,start:width,len:info.width,bit:z.msb>=z.lsb?r.low-z.lsb:z.lsb-r.high});
     }
    }else if(a.kind!=='literal')throw Error('運算式');
    width+=info.width;
   }
   visit(ast);return {segs,width};
  }
  function stop(s,expr,why){
   for(const n of String(expr).match(/[a-zA-Z_$][\w$]*/g)||[]){
    if(!s.nets.has(n))continue;
    try{node(s,n).warnings.add(why+' · '+expr);}catch{}
   }
  }
  function link(a,b,len,terminal=null){
   a.u.links.push({bit:a.bit,len,other:b,terminal});
   if(b)b.u.links.push({bit:b.bit,len,other:a});
  }
  function boundary(s,c){
   const r=s.children.get(c.instance),pin=r?.mod.ports.find(t=>t.name===c.port);
   let other;
   try{
    if(!pin)throw Error('缺少接腳');
    if(r.body)other=node(scope(s.path.concat(c.instance)),c.port);
    if(!c.expr?.trim()){other?.warnings.add('父層未接線');return;}
    const val=parts(s,c.expr),width=C.parseRange(pin.range,r.ctx).width;
    if(width!==val.width)throw Error('位寬不同');
    if(other&&val.segs.reduce((v,x)=>v+x.len,0)<width)other.warnings.add('部分或全部位元接至常數');
    for(const seg of val.segs)link(seg,other?{u:other,bit:seg.start}:null,seg.len,
      other?null:{path:s.path,names:s.names,instance:c.instance,label:r.inst.name,pin:c.port,direction:pin.direction,expr:c.expr,net:seg.u.n});
   }catch(e){
    const reason=(r?.inst.name||c.instance)+'.'+c.port+' 停在邊界 ('+e.message+')';
    stop(s,c.expr,reason);other?.warnings.add(reason);
   }
  }
  function index(s){
   if(s.done)return;s.done=true;
   for(const c of s.body.connections)boundary(s,c);
   for(const a of s.body.assigns){
    try{
     const from=parts(s,a.expr),to=parts(s,a.target);
     if(from.width!==to.width||from.segs.length*to.segs.length>20000)throw Error();
     if(from.segs.reduce((v,x)=>v+x.len,0)<from.width)stop(s,a.target,'含常數');
     for(const x of from.segs)for(const y of to.segs){
      const l=Math.max(x.start,y.start),r=Math.min(x.start+x.len,y.start+y.len);
      if(l<r)link({u:x.u,bit:x.bit+l-x.start},{u:y.u,bit:y.bit+l-y.start},r-l);
     }
    }catch{for(const t of [a.target,a.expr])stop(s,t,'停在 assign '+a.target+' = '+a.expr);}
   }
  }
  const initial=scope(start),first=node(initial,name);
  // A query can start inside a shared definition. Index only its ancestors
  // and the scopes actually touched by a branch, not unrelated siblings.
  for(let j=0;j<start.length;j++)index(scope(start.slice(0,j)));
  const queue=[{u:first,lo:0,hi:first.range.width}];
  for(let j=0;j<queue.length;j++){
   if(j>=40000||queue.length>80000)throw Error('訊號分支過多, 請縮小範圍.');
   const {u,lo,hi}=queue[j],s=u.s;
   if(u.visited.some(([a,b])=>a<=lo&&hi<=b))continue;
   u.visited.push([lo,hi]);index(s);
   if(!byScope.has(s))byScope.set(s,{path:s.path,names:s.names,nets:[],pins:[]});
   const row=byScope.get(s);
   if(u.visited.length===1)row.nets.push({name:u.n,direction:u.net.direction,range:u.net.range,visited:u.visited,decl:u.range});
   for(const w of u.warnings)limits.add(s.names.join(' / ')+' · '+w);
   for(const e of u.links){
    const a=Math.max(lo,e.bit),b=Math.min(hi,e.bit+e.len);if(a>=b)continue;
    if(e.other){
     const offset=e.other.bit-e.bit;
     queue.push({u:e.other.u,lo:a+offset,hi:b+offset});
    }else{
     const t=e.terminal,k=id([t.path,t.instance,t.pin]);
     if(!leaf.has(k)){leaf.set(k,t);row.pins.push(t);}
    }
   }
  }
  const rows=[...byScope.values()].sort((a,b)=>a.path.length-b.path.length);
  for(const r of rows)for(const n of r.nets){
   const d=n.decl,bit=i=>d.lsb+(d.msb>=d.lsb?i:-i);
   n.bits=n.visited.some(([a,b])=>a===0&&b===d.width)?n.range||'':n.visited.map(([a,b])=>b===a+1?'['+bit(a)+']':'['+bit(b-1)+':'+bit(a)+']').join(' ');
   delete n.visited;delete n.decl;
  }
  return {rows,terminals:[...leaf.values()],warnings:[...limits]};
 }
 const esc=x=>String(x??'').replace(/[&<>"']/g,a=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[a]));
 function panel(result,origin){
  const buttons=[];
  const btn=(dest,label,cls='')=>'<button type="button" class="'+cls+'" data-tn="'+(buttons.push(dest)-1)+'">'+label+'</button>';
  const html='<div class="tr155"><p>'+result.rows.length+' 個層級位置 · '+result.terminals.length+' 個末端接腳　點線名看圖, 點接腳看接線表.</p>'+
  result.rows.map(r=>'<section><div class="tn-crumb">'+r.names.map(esc).join(' <span>›</span> ')+(idEqual(origin,r.path)?' <b>目前位置</b>':'')+'</div><div class="tn-wires">'+
   r.nets.map(n=>btn({path:r.path,net:n.name},esc(n.name+n.bits)+' ›','tn-wire')).join('')+'</div>'+
   r.pins.map(t=>btn(t,'<span>'+({input:'接收',output:'驅動',inout:'雙向'}[t.direction]||'端點')+'</span><code>'+esc(t.label+'.'+t.pin)+'</code> <strong>›</strong>','tn-end')).join('')+'</section>').join('')+
   (result.warnings.length?'<details open><summary>追線在此停止</summary>'+result.warnings.map(w=>'<p>'+esc(w)+'</p>').join('')+'</details>':'')+
   '<small>只追結構接線. 遇到黑盒或匯入的 RTL 時停在接腳.</small></div>';
  return {html,buttons};
 }
 function idEqual(a,b){return JSON.stringify(a)===JSON.stringify(b);}
 const api={trace,panel};root.WIUTracePath=api;if(typeof module==='object')module.exports=api;
})(globalThis);
