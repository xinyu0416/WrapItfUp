/* Electrical groups -> a view-only projection. Every rendered connection retains all
   original group keys, pin pairs and net IDs, including identical display names.
   A drawing layer changes visibility only. It never edits the netlist. */
(function(root){
'use strict';
const top='["top"]', esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ink='#132f46',muted='#486278',green='#006c65',blue='#28599c',purple='#684d9c',amber='#974c13';
const len=(s,px=16)=>[...String(s)].reduce((k,c)=>k+(c.charCodeAt(0)>255?1:.613)*px,0);
const tr=(zh,en)=>/^en/i.test(root.document?.documentElement?.lang||'')?en:zh;
const mid=n=>n.x+n.width/2,cy=n=>n.y+n.height/2;
const overlaps=(a,b,g=0)=>a.x<b.x+b.width+g&&a.x+a.width+g>b.x&&a.y<b.y+b.height+g&&a.y+a.height+g>b.y;
// graph-wiring.endpoints already resolves module parameters, per-instance
// overrides and the Top context. An unresolved declaration is not a scalar.
const endpointWidth=d=>d.unknownWidth||d.port?.unknownWidth?null:Number.isInteger(d.width)&&d.width>0?d.width:null;
// A projected member is one electrical path (possibly a slice), not a copy
// of the bundle's largest width. Keep these values off the workbook.
function realWidths(p,e,nets=new Map((p.nets||[]).map(n=>[n.name,n]))){
  const rows=e.members.map(m=>({name:m.net,id:nets.get(m.net)?.id,span:m.span||'',width:m.rtlBits}));
  const values=new Set(rows.map(row=>row.width));
  const mixed=values.size>1,unknown=values.has(null)||!values.size;
  const width=unknown?null:Math.max(...values);
  // A group name on either endpoint identifies the interface, including
  // project-specific protocols. Only ungrouped mixed wires need a qualifier.
  const maximum=mixed&&!unknown&&e.a.unnamed&&e.b.unnamed&&e.type!=='bus'&&!e.handshake;
  const actual=unknown?tr('位寬未知','Width unknown'):(maximum?tr('最大 ','max '):'')+width+'b';
  // r173 stored a branch style, or inherited one for a single physical net.
  // Preserve the scope of the annotation, even if it represented a bundle.
  const styles=p.workbook?.wireStyles;
  const key=styles?.[e.key]!=null?e.key:styles?.[e.baseKey]!=null?e.baseKey:e.nets?.size===1?rows[0]?.id:undefined;
  const label=key&&styles?.[key]?.width;
  const conflicts=Number.isSafeInteger(label)&&label>0&&(mixed||label!==width)?[{key,width:label}]:[];
  const text=conflicts.length?tr('標示 ','Label ')+label+'b · RTL '+actual:actual;
  return {rows,width,mixed,unknown,maximum,conflicts,text};
}
const payload=/^(?:(.*?)_)?(valid|ready|vld|rdy|data|payload|keep|last|sop|eop|strb|user|resp|err|id|dest)(?:_[io])?$/i;
function streamRole(m){
  // The sender asserts valid, irrespective of which side has the wider bus.
  for(const pin of [m.from.pin,m.to.pin,m.net]){
    const word=payload.exec(pin)?.[2].toLowerCase();
    if(word==='valid'||word==='vld')return ownerOf(m.from);
    if(word==='ready'||word==='rdy')return ownerOf(m.to);
  }
  for(const d of [m.from,m.to]){
    if(/^(?:m|master)_/i.test(d.pin))return ownerOf(d);
    if(/^(?:s|slave)_/i.test(d.pin))return ownerOf(d===m.from?m.to:m.from);
  }
  return '';
}
const nameOf=g=>g.unnamed?'':g.name;
const clean=s=>s.replace(/(?:_|\s+P)\d+(?= \/ |$)/ig,'');
const clk=/(^|[ _])(clk\w*|clock|reset\w*|s?rst\w*)(?:[ _/]|$)/i;
// Only whole signal-name tokens are hints. For example, "interface" is
// not "int", and a payload called irq_data still belongs to its stream.
const auxiliary=/(?:^|_)(?:irq|int|intr|interrupt|err|error|done|busy|status|debug|dbg|test|monitor|alarm|fault)\d*(?=_|$)/i;
const statusSignal=m=>[m.net,m.from.pin,m.to.pin].some(pin=>auxiliary.test(pin));
const scalar=m=>(m.bitCount||Math.max(endpointWidth(m.from)||0,endpointWidth(m.to)||0))===1;
function classify(e){
  if(e.logic)return 'path';
  const names=nameOf(e.a)+' '+nameOf(e.b),pins=e.members.map(m=>m.from.pin+' '+m.to.pin);
  if(/(?:^|[_ ])(?:apb|axi\d*|ahb)(?:[_ ]|$)/i.test(names)||pins.some(s=>/(^|[_ ])(paddr|awaddr|araddr|haddr)([_ ]|$)/i.test(s)))return 'bus';
  if(clk.test(names)||pins.every(s=>clk.test(s)))return 'clock';
  if(/(^|[_ ])(config|control|monitor|test|interrupt|debug|irq|global)([_ ]|$)/i.test(names))return 'aux';
  if(e.a.unnamed&&e.b.unnamed&&e.members.every(statusSignal))return 'aux';
  return 'path';
}
function labels(a,b,e){
  const x=nameOf(a),y=nameOf(b);
  if(a.owner===top||b.owner===top){const primary=a.owner===top?y:x,outer=a.owner===top?x:y;return outer||primary||e.members[0]?.net||'I/O';}
  if([x,y].some(v=>/^global( control)?$/i.test(v)))return (/^global/i.test(x)?y:x)||x||y;
  if(!x&&!y)return e.members[0]?.net||'I/O';
  return !x||!y||x===y?x||y:[x,y].sort().join(' / ');
}
const clockTag=s=>/(^|[_ ])(?:clk\w*|clock\w*)(?=[_ ]|$)/i.test(s)?'Clock':/(^|[_ ])(?:[apsh]?reset\w*|[aps]?rst\w*)(?=[_ ]|$)/i.test(s)?'Reset':'';
const channel=/(^|_)(aw(?:addr|valid|ready|id|len|size|burst|cache|prot|qos|region|lock|user)|ar(?:addr|valid|ready|id|len|size|burst|cache|prot|qos|region|lock|user)|w(?:data|strb|valid|ready|last|id|user)|r(?:data|resp|valid|ready|last|id|user)|b(?:resp|valid|ready|id|user)|p(?:addr|sel\d*|enable|write|wdata|rdata|strb|ready|slverr|prot)|h(?:addr|write|trans|size|burst|prot|mastlock|wdata|rdata|ready(?:out|in)?|resp|sel\d*|master|nonsec|excl|exokay))(?=_|$)/i;
const initiator=/^(?:awaddr|awvalid|araddr|arvalid|paddr|psel\d*|penable|pwrite|haddr|htrans|hwrite|hsel\d*)$/;
const ownerOf=d=>d.top?top:JSON.stringify(['instance',d.instance]);
function protocolRef(m){
  for(const token of [m.net,m.from.pin,m.to.pin]){
    const hit=channel.exec(token);
    if(!hit)continue;
    const field=hit[2].toLowerCase(),bus=field.startsWith('p')?'APB':field.startsWith('h')?'AHB':'AXI';
    const prefix=token.slice(0,hit.index).replace(/(?:^|_)(?:m|s|master|slave)$/i,'');
    const suffix=token.slice(hit.index+hit[0].length).replace(/^_(?:i|o|in|out)$/i,'');
    return {bus,field,stem:prefix+suffix};
  }
}
// Work on the complete pair before filtering layers. A return channel can
// carry no address at all. Prefixes distinguish independent unlabelled buses.
function fragments(raw,individual){
  const busKeys=new Map(),streams=new Map(),pool=[],classes=new Map();
  const handshakes=new Set();
  for(const e of raw){
    const named=!e.a.unnamed||!e.b.unnamed,base=named?labels(e.a,e.b,e):'';
    classes.set(e,classify(e));
    const owners=[e.a.owner,e.b.owner].sort();
    for(const m of e.members){
      const proto=protocolRef(m),key=JSON.stringify([owners,named?base:[proto?.bus,proto?.stem]]);
      if(!e.logic&&proto&&initiator.test(proto.field)){
        const known=busKeys.get(key);
        if(!known)busKeys.set(key,{bus:proto.bus,masters:new Set([ownerOf(m.from)])});
        else {known.masters.add(ownerOf(m.from));if(known.bus!==proto.bus)known.bus='Bus';}
      }
      const lanes=[];
      // Prefer a shared net stem. When wires are named v/r/d, group by the
      // same instance's port stem on both outgoing and returning transfers.
      if(!e.logic)for(const d of [null,m.from,m.to]){
        const match=payload.exec(d?d.pin:m.net);
        if(!match)continue;
        const lane=JSON.stringify([owners,d?ownerOf(d):null,match[1]||'']);
        if(!streams.has(lane))streams.set(lane,new Set());
        const fields=streams.get(lane);
        fields.add(match[2].toLowerCase());
        if((fields.has('valid')||fields.has('vld'))&&(fields.has('ready')||fields.has('rdy')))handshakes.add(lane);
      lanes.push({lane,stem:match[1]||'Stream',net:!d,owner:d?ownerOf(d):''});
      }
      pool.push({e,m,proto,key,base,named,lanes});
    }
  }
  const result=new Map();
  const hasFabric=busKeys.size>0||handshakes.size>0||[...classes.values()].includes('bus');
  const drivers=new Map();
  for(const {m,lanes,named} of pool)for(const {lane} of lanes){
    if(named)continue;
    const source=streamRole(m);
    if(!source)continue;
    if(!drivers.has(lane))drivers.set(lane,new Set());
    drivers.get(lane).add(source);
  }
  for(const {e,m,proto,key,base,named,lanes} of pool){
    const anchors=busKeys.get(key),bus=anchors&&(named||proto)&&anchors.bus;
    const timing=clockTag(m.net)||clockTag(m.from.pin)||clockTag(m.to.pin);
    const handshake=lanes.some(l=>handshakes.has(l.lane));
    const kind=e.logic?'path':timing?'clock':bus?'bus':named?classes.get(e):
      handshake?'path':statusSignal(m)||hasFabric&&scalar(m)?'aux':'path';
    const match=!named&&lanes.filter(l=>handshake?handshakes.has(l.lane):streams.get(l.lane).size>1).sort((a,b)=>{
      const score=l=>l.net?0:drivers.get(l.lane)?.has(l.owner)?1:2;
      return streams.get(b.lane).size-streams.get(a.lane).size||score(a)-score(b)||a.owner.localeCompare(b.owner);
    })[0];
    const label=e.logic?tr('邏輯 · ','Logic · ')+m.net+' → '+m.to.pin:base||(timing?m.net:bus?(proto.stem?bus+' '+proto.stem:bus):match?.stem||'');
    // Two drawn lines named e.g. data 0 and data 1 are still distinct
    // after connecting real pins, even with a shared protocol or prefix.
    const lineId=e.logic?undefined:individual.get(m.net);
    const outerDirection=m.from.top?m.from.direction:m.to.top?m.to.direction:undefined;
    const id=JSON.stringify([e.key,kind,label,lineId,outerDirection]);
    let part=result.get(id);
    if(!part){
      part={...e,members:[],kind,label,lineId,outerDirection,bus,forward:false,reverse:false,master:bus&&anchors.masters.size===1?[...anchors.masters][0]:''};
      result.set(id,part);
    }
    if(handshake)part.handshake=true;
    part.members.push(m);
    const both=m.from.direction==='inout'&&m.to.direction==='inout';
    part.forward||=both||ownerOf(m.from)===e.a.owner;
    part.reverse||=both||ownerOf(m.from)===e.b.owner&&e.a.owner!==e.b.owner;
  }
  for(const part of result.values())if(!part.label){
    const names=[...new Set(part.members.map(m=>m.net))];
    part.label=names.length===1?names[0]:names.length+tr(' 條線',' wires');
  }
  return result.values();
}
// User-facing spelling is never the identifier for routing, RTL or grouping.
const captionFor=(table,id)=>table&&Object.hasOwn(table,id)&&typeof table[id]==='string'?table[id]:undefined;
function project(data,p,hide,focus,layer,system,expand){
  const meta=p.workbook?.architecture||{}, names=new Map(),buckets=new Map(),alias=new Map(),list=[];
  const captions=p.workbook?.displayNames||{};
  // A draft describes a relationship in the drawing only. Do not create
  // synthetic pins, groups, paths or binding IDs in the electrical model.
  const keys=new Map(data.nodes.map(n=>[n.instanceId,n.key]));
  const netByName=new Map((p.nets||[]).map(n=>[n.name,n]));
  const ports=new Map();
  for(const net of netByName.values())if(net.id&&['input','output','inout'].includes(net.direction)){
    const id='top:'+net.id;
    ports.set(id,net);
    keys.set(id,top);
  }
  const drafts=(Array.isArray(p.workbook?.sketchLinks)?p.workbook.sketchLinks:[])
    .filter(d=>d?.id&&keys.has(d.from)&&keys.has(d.to)&&keys.get(d.from)!==keys.get(d.to));
  const pinIds=new Set(drafts.flatMap(d=>[d.from,d.to]).filter(id=>ports.has(id)));
  const sidePins=new Map();
  for(const [id,net] of ports)if(net.diagramPin||pinIds.has(id)){
    const range=String(net.range||'').trim();
    let bits=range;
    if(range)try{
      const core=root.WIUCore||(typeof require==='function'&&require('./assembly-core'));
      const width=core.parseRange(range,data.audit?.context).width;
      if(Number.isSafeInteger(width))bits=width>1?width+'b':'';
    }catch{} // Keep an unresolved declaration visible.
    const name=captionFor(captions.nets,net.id)||net.name;
    sidePins.set(id,{key:id,name,rtlName:net.name,label:name+(bits?'  '+bits:''),output:net.direction==='output',
      direction:net.direction,portal:true,connections:[]});
  }
  const wired=new Set(data.edges.flatMap(e=>[e.a.owner,e.b.owner]));
  const keepSeparate=new Set(drafts.flatMap(d=>[keys.get(d.from),keys.get(d.to)]));
  if(!system)for(const n of data.nodes)if(!wired.has(n.key))keepSeparate.add(n.key);
  let suggestions={};
  // Adding an unwired block should not suddenly fold the existing fabric.
  const hardwareCount=data.nodes.filter(n=>!n.behavior&&(system||wired.has(n.key))).length;
  if(hardwareCount>14&&root.WIUSystemHierarchy)suggestions=root.WIUSystemHierarchy.suggest(p);
  for(const n of data.nodes){
    const path=String(meta.paths?.[n.instanceId]||'').split('/')[0];
    const name=path||String(suggestions[n.instanceId]||'').split('/')[0]||n.module;
    names.set(n.key,name);
    if(keepSeparate.has(n.key))continue;
    if(!buckets.has(name))buckets.set(name,[]);
    buckets.get(name).push(n);
  }
  const collapse=!focus&&!expand&&hardwareCount>14&&[...buckets.values()].some(nodes=>nodes.length>1);
  for(const n of data.nodes){
    const family=names.get(n.key),group=collapse&&!keepSeparate.has(n.key)&&buckets.get(family).length>1;
    const key=group?JSON.stringify(['category',family]):n.key;
    alias.set(n.key,key);
    if(group&&buckets.get(family)[0]!==n)continue;
    const domain=String(meta.domains?.[n.instanceId]||'');
    const display=captionFor(captions.blocks,n.instanceId);
    list.push({...n,key,group,domain:group?'':domain,role:group?'':meta.roles?.[n.instanceId]||'',
      family,children:group?buckets.get(family):[n],name:group?family:n.name,
      title:group?family:display??(n.name===n.module+'_inst'?n.module:n.name),
      customTitle:!group&&display!==undefined,external:[],inside:[],links:[],perimeter:[]});
  }
  const by=new Map(list.map(n=>[n.key,n])),pairs=new Map(),stats={path:0,clock:0,bus:0,aux:0};
  const filtered=new Set();
  const topOnly=data.nodes.length<=10&&data.edges.every(e=>e.a.owner===top||e.b.owner===top);
  // Count all eligible interface identities before filtering, bundling or routing.
  const intended=data.audit?.interfaces;
  const total=intended?(focus?[...intended.values()].filter(ends=>ends.includes(focus)).length:intended.size)+data.audit.problems.size:data.edges.length;
  const individual=new Map();
  for(const n of netByName.values())if(sidePins.has('top:'+n.id)||captionFor(captions.nets,n.id)!==undefined)individual.set(n.name,n.id);
  for(const e of fragments(data.edges,individual)){
    if(focus&&e.a.owner!==focus&&e.b.owner!==focus)continue;
    if([e.a,e.b].some(g=>hide.has(g.key)||hide.has(g.legacyKey))){filtered.add(e.key);continue;}
    const type=e.kind;stats[type]++;
    const a=alias.get(e.a.owner)||top,b=alias.get(e.b.owner)||top;
    if(a===top&&b===top)continue;
    const name=e.label,io=a===top||b===top;
    const outer=a===top?e.a:b===top?e.b:null;
    // An outer interface has its own identity. Preserve channel suffixes.
    // Separate the two physical sides for independent IP instances.
    // All clocks and resets from the same source to the same block share a
    // footer entry. All individual nets remain inspectable through members.
    const baseKey=JSON.stringify(['flow',...[a,b].sort(),type,type==='clock'&&!io?'clock':outer&&!outer.unnamed?name:clean(name),...(outer&&topOnly?[outer.side]:[]),...(e.logic?[e.key]:[]),...(e.lineId?[e.lineId]:[])]);
    // The original shared key is read-only for boundary branches. Qualify
    // both by port direction, independent of traversal order and arrow style.
    const direction=e.outerDirection;
    const id=outer&&direction?JSON.stringify([baseKey,direction]):baseKey;
    if(!pairs.has(id)){
      const endpoint=(g,k)=>({...g,owner:k,instance:by.get(k)?.title||g.instance});
      pairs.set(id,{key:id,baseKey,outerDirection:direction,a:endpoint(e.a,a),b:endpoint(e.b,b),type,io,
        masters:new Set(),names:new Set(),groups:new Set(),nets:new Set(),members:[],forward:false,reverse:false,fw:0,bw:0});
    }
    const item=pairs.get(id),same=a===item.a.owner;
    item.forward||=same?e.forward:e.reverse;item.reverse||=same?e.reverse:e.forward;
    if(e.logic){item.logic=true;item.expression=e.expression;}
    if(e.master&&!e.logic)item.masters.add(alias.get(e.master)||top);
    if(e.bus&&!e.logic)item.protocol=e.bus;
    if(e.handshake)item.handshake=true;
    item.names.add(name);item.groups.add(e.key);
    for(const m of e.members){
      item.nets.add(m.net);
      const sliced=d=>m.span&&d.top?{...d,range:m.span}:d;
      if(!e.bus&&!m.logic&&e.kind!=='clock'){
        const sender=streamRole(m);
        if(sender)item.masters.add(alias.get(sender)||top);
      }
      const aWidth=endpointWidth(m.from),bWidth=endpointWidth(m.to);
      const guessed=[m.from,m.to].some(d=>d.inferred||d.port?.inferred);
      if(guessed)item.inferred=true;
      // A known Top wire declaration remains meaningful even when the
      // declarations in the endpoint modules are unavailable.
      let netWidth=null;
      if(!m.bitCount&&(aWidth===null||bWidth===null)){
        const net=data.audit?.nets?.get(m.net);
        if(net&&!net.unknownWidth&&(by.get(a)?.unknownModule||by.get(b)?.unknownModule)){
          const core=root.WIUCore||(typeof require==='function'&&require('./assembly-core'));
          try{netWidth=core.parseRange(net.range,data.audit.context).width;}catch{}
        }
        if(!netWidth)item.unknownWidth=true;
      }
      const w=m.bitCount||netWidth||Math.max(aWidth||0,bWidth||0);
      const rtlBits=m.bitCount||netWidth||(aWidth===null||bWidth===null?null:w);
      item.members.push({...m,from:sliced(m.from),to:sliced(m.to),interfaceKey:e.key,rtlBits});
      if(same===(m.from.top?e.a.owner===top:e.a.owner===JSON.stringify(['instance',m.from.instance])))item.fw=Math.max(item.fw,w);
      else item.bw=Math.max(item.bw,w);
    }
  }
  const sketches=drafts.filter(d=>!focus||keys.get(d.from)===focus||keys.get(d.to)===focus);
  // Keep drag coordinates in the same layer when the first draft is added.
  const blank=!system&&!data.edges.length&&data.nodes.length;
  const types=Object.keys(stats).filter(t=>stats[t]||t==='path'&&(stats.bus||sketches.length||blank));
  const active=types.includes(layer)?layer:'all';
  const edges=[],visible=new Set(),expectedPaths=new Set();
  const excluded={clock:new Set(),aux:new Set(),bus:new Set(),path:new Set(),filtered};
  for(const e of pairs.values()){
    if(active!=='all'&&active!==e.type&&!(active==='path'&&e.type==='bus')){
      for(const key of e.groups)excluded[e.type].add(key);
      continue;
    }
    for(const m of e.members)for(const id of m.pathIds||[])expectedPaths.add(id);
    e.master=e.masters.size===1?[...e.masters][0]:'';
    const a=by.get(e.a.owner),b=by.get(e.b.owner);
    if(e.inferred){
      if(a?.unknownModule)a.inferred=true;
      if(b?.unknownModule)b.inferred=true;
    }
    e.label=e.names.size===1?[...e.names][0]:clean([...e.names][0])+' ×'+e.names.size;
    if(e.type==='clock'&&!e.io)e.label=e.names.size>1?'Clock / Reset':[...e.names][0];
    if(!e.io&&e.type==='bus'&&e.label.includes(' / ')&&/apb/i.test(e.label))e.label='APB'+(e.names.size>1?' ×'+e.names.size:'');
    if(!e.io&&e.label==='CDC'&&e.nets.size===1)e.label=[...e.nets][0];
    if(e.type==='clock'&&e.io&&(e.a.owner===top?e.a:e.b).unnamed&&e.label==='Clock'&&e.members.some(m=>/rst|reset/i.test(m.from.pin+' '+m.to.pin)))e.label='Clock / Reset';
    e.width=e.unknownWidth?null:Math.max(e.fw,e.bw);
    if(e.io){
      const outer=e.a.owner===top?e.a:e.b;
      e.borrowed=outer.unnamed;
      if(e.borrowed&&!e.logic)e.label+='*';
      const spans=new Set(e.members.map(m=>m.span).filter(Boolean));
      if(spans.size===1&&e.members.every(m=>m.span)&&(!e.logic||![...spans].includes('[0]')))e.label+=' '+[...spans][0];
    }
    const net=e.nets.size===1&&netByName.get([...e.nets][0]);
    const custom=captionFor(captions.edges,e.key)??captionFor(captions.edges,e.baseKey)??(net&&!e.logic?captionFor(captions.nets,net.id):undefined);
    if(custom!==undefined)e.label=custom;
    const pin=net&&e.io&&!e.logic&&sidePins.get('top:'+net.id);
    if(pin){
      e.pinKey=pin.key;e.borrowed=false;
      e.atPin=custom===undefined||e.label===pin.name||!e.label;
      if(e.atPin)e.label=pin.name;
      pin.connections.push(e.key);
    }
    e.kind=e.type==='bus'?'bus':e.type==='clock'?'clock':e.type==='aux'?'aux':e.width>=32?'data':'ctrl';
    e.color=({data:green,ctrl:blue,bus:purple,clock:amber,aux:blue})[e.kind];
    if(e.logic)e.color=logicColor;
    if(e.members.some(m=>m.from.direction==='unknown'||m.to.direction==='unknown')){
      e.unknownDirection=true;e.forward=e.reverse=false;e.master='';e.color='#647482';
    }
    if(e.members.some(m=>m.from.direction==='inout'&&m.to.direction==='inout')){
      const done=new Set();
      e.members=e.members.filter(m=>{
        if(m.from.direction!=='inout'||m.to.direction!=='inout')return true;
        const k=JSON.stringify([m.net,m.span,...[m.from.key,m.to.key].sort()]);
        if(done.has(k))return false;
        done.add(k);return true;
      });
    }
    // Direction overrides are purely graphical. Keep the audited endpoints intact.
    const style=p.workbook?.wireStyles?.[e.key]??p.workbook?.wireStyles?.[e.baseKey]??(net&&p.workbook?.wireStyles?.[net.id]);
    e.widthInfo=realWidths(p,e,netByName);
    // Keep the existing scalar shorthand on partial and timing diagrams.
    // A completed, editable sketch still prints an explicit 1b.
    e.compactScalar=e.width===1&&(p.readOnlyDiagram||e.type==='clock'||e.logic)&&!e.widthInfo.conflicts.length;
    if(e.widthInfo.conflicts.length)e.atPin=false;
    if(style?.bidirectional){e.layoutSource=e.master||(e.forward!==e.reverse?(e.forward?e.a.owner:e.b.owner):'');e.forward=e.reverse=true;e.master='';e.unknownDirection=false;}
    else if(style?.reverse){
      [e.forward,e.reverse]=[e.reverse,e.forward];
      if(e.master)e.master=e.master===e.a.owner?e.b.owner:e.a.owner;
    }
    if(e.pinKey)(a||b).perimeter.push(e);
    else if(!a||!b)(a||b).external.push(e);
    else if(a===b)a.inside.push(e);
    else{a.links.push(e);b.links.push(e);}
    edges.push(e);for(const key of e.groups)visible.add(key);
  }
  const showSketches=active==='path'||active==='all';
  if(showSketches)for(const d of sketches){
    const a=by.get(keys.get(d.from)),b=by.get(keys.get(d.to));
    const pin=sidePins.get(d.from)||sidePins.get(d.to);
    const endpoint=n=>n?({owner:n.key,key:n.key,instance:n.title,name:''}):({owner:top,key:pin.key,instance:'Top',name:pin.name});
    const width=Number.isSafeInteger(+d.width)&&+d.width>0?+d.width:null;
    const label=String(d.label??d.name??'');
    const kind=/^(?:axi[0-9]*|ahb|apb|ace)(?:[^a-z]|$)/i.test(label)?'bus':width>=32?'data':'ctrl';
    const edge={key:JSON.stringify(['sketch',d.id]),sketch:d.id,a:endpoint(a),b:endpoint(b),
      type:'path',kind,label,color:kind==='bus'?purple:kind==='data'?green:blue,io:!!pin,
      layoutSource:a?.key||top,forward:true,reverse:!!d.bidirectional,master:d.bidirectional?'':(a?.key||top),width,fw:width,bw:0,
      groups:new Set(),nets:new Set(),members:[]};
    if(pin){
      edge.pinKey=pin.key;edge.atPin=!edge.label||edge.label===pin.name;
      (a||b).perimeter.push(edge);
      pin.connections.push(edge.key);
    }else{a.links.push(edge);b.links.push(edge);}
    edges.push(edge);
  }
  const nodes=list.filter(n=>n.external.length||n.links.length||n.inside.length||n.perimeter.length||(!focus&&
    (active==='all'||active==='path'&&(n.behavior||keepSeparate.has(n.key))))||focus===n.key);
  const namesByLayer={clock:'Clock / Reset',aux:tr('控制與狀態','Control / Status'),path:tr('資料路徑','Data path'),bus:tr('匯流排','Bus'),filtered:tr('分組篩選','Filtered')};
  const reasons=Object.entries(excluded).filter(([,entries])=>entries.size)
     .map(([type,entries])=>namesByLayer[type]+' '+entries.size+tr(' 組',' groups'));
  const hiddenSummary=reasons.length?tr('未顯示：','Hidden: ')+reasons.join(tr('、',', ')):'';
  const portals=[...sidePins.values()].filter(t=>t.connections.length||showSketches&&!focus&&!data.edges.some(e=>e.members.some(m=>m.net===t.rtlName)));
  return {nodes,by,edges,portals,expectedPaths,stats,types,active,collapse,count:visible.size,system,total,hiddenNodes:list.length-nodes.length,hiddenSummary,focus,hide,
    frameSpecs:Array.isArray(p.workbook?.frames)?p.workbook.frames:[],manual:defaultLayer(p)==='all',hasSketch:!!drafts.length,sketchCount:showSketches?sketches.length:0};
}
const logicColor='#954510';
const logicDash='9 4 2 4',returnDash='5 4';
const splitLine=e=>e.forward&&e.reverse&&!!e.master;
const forwardLine=e=>e.master===e.a.owner;
function widthText(e){
  if(e.sketch)return e.width?e.width+'b':'';
  if(e.compactScalar)return '';
  return e.widthInfo.text;
}
const widthNote=e=>widthText(e)?'  '+widthText(e):'';
function portDir(e,n){
  if(e.unknownDirection)return '?';
  const a=e.a.owner===n.key;
  return e.forward&&e.reverse?'↔':a===e.forward?'→':'←';
}
// Narrow pin and reference rows put the qualifier at the right edge.
const compactMixed=e=>e.widthInfo?.maximum&&!e.widthInfo.conflicts.length;
const rowWidth=e=>compactMixed(e)?'  '+e.width+'b':widthNote(e);
function portName(e,n){
  if(e.logic&&!e.unknownDirection)return 'Top · '+e.label+rowWidth(e);
  return portDir(e,n)+' '+e.label+rowWidth(e);
}
function referenceLabel(e,n){
  return e.reference+' '+portDir(e,n)+' '+e.label+rowWidth(e);
}
function timingLabel(e,n,s){
 const peer=s.by.get(e.a.owner===n.key?e.b.owner:e.a.owner);
 return portDir(e,n)+' '+e.label+widthNote(e)+' · '+peer.title;
}
function externalLabel(e,n,s){
 const peer=s.by.get(e.a.owner===n.key?e.b.owner:e.a.owner);
 return e.io?portName(e,n)+(compactMixed(e)?tr(' 最大',' max'):'')+' · IO':portDir(e,n)+' '+peer.title+((e.logic||e.type==='bus'||e.type==='aux'||n.links.length<3)?' ('+e.label+')':'')+(e.unknownWidth||e.widthInfo?.conflicts.length?widthNote(e):'');
}
// Rank a feed-forward graph by its electrical sources, not the order of
// instances in the imported file. The return side of a handshaken link
// never creates a second precedence constraint. Ambiguous links and
// feedback loops retain the general-purpose placement below.
function dataColumns(ordered,links){
  if(!links.length)return;
  const connected=new Set();
  const graph=new Map(ordered.map(n=>[n.key,{after:new Set(),incoming:0,column:0}]));
  for(const e of links){
    if(e.type==='clock'||e.unknownDirection)continue;
    const left=e.a.owner,right=e.b.owner;
    const src=e.layoutSource||e.master||(e.forward!==e.reverse?(e.forward?left:right):'');
    if(!src)continue;
    const dest=src===left?right:left;
    if(graph.get(src).after.has(dest))continue;
    connected.add(src);connected.add(dest);
    graph.get(src).after.add(dest);graph.get(dest).incoming++;
  }
  if(!connected.size)return;
  const queue=[...graph.values()].filter(node=>!node.incoming);
  for(const node of queue)for(const key of node.after){
    const target=graph.get(key);
    target.column=Math.max(target.column,node.column+1);
    if(--target.incoming===0)queue.push(target);
  }
  if(queue.length!==ordered.length)return;
  const cols=[];
  for(const n of ordered)if(connected.has(n.key))(cols[graph.get(n.key).column]||=[]).push(n);
  const loose=ordered.filter(n=>!connected.has(n.key));
  if(loose.length){
    const rows=Math.max(3,...cols.map(c=>c.length));
    while(loose.length)cols.push(loose.splice(0,rows));
  }
  return cols;
}
// Save first placements in the same undo record as the edit that created
// them. Never mutate a project just because it was opened or rendered.
function freeze(layout,scene){
  for(const n of scene?.nodes||[]){
    if(!Number.isFinite(n.x)||!Number.isFinite(n.y))continue;
    const v=layout[n.key]||{};
    // Retain an auto-stretched hub's original footprint. Saving it as a
    // user resize would override a later shape change or shrink operation.
    layout[n.key]={...v,x:n.x,y:n.y,fixed:true,fixedWidth:n.width,fixedHeight:n.height,fixedShape:n.shape};
  }
  return layout;
}
const fixed=v=>v?.fixed&&Number.isFinite(v.x)&&Number.isFinite(v.y);
function defaultLayer(p){
  const X=root.WIUArchitectureActions||(typeof require==='function'&&require('./architecture-actions'));
  // R166 and earlier imported netlists can have interface-only modules and
  // no archived RTL. Blocks created in the editor carry a placeholder flag.
  const manual=!p.instances?.length||Array.isArray(p.workbook?.sketchLinks)||
    p.modules?.some(m=>m.placeholder)&&(!p.connections?.length||p.workbook?.displayNames?.blocks||
      p.instances.some(i=>i.name===i.module+'_inst'));
  return manual&&!p.hierarchy&&!X?.isImported(p)?'all':'path';
}
function refreshFixed(p,previous,{anchor,layer=defaultLayer(p)}={}){
  if(!p?.workbook||p.readOnlyDiagram)return;
  const dep=(name,file)=>root[name]||(typeof require==='function'&&require('./'+file));
  const model=q=>dep('WIUGroupDiagram','group-diagram').model(q,dep('WIUNetReview','net-review-r132').index(q));
  const state=p.workbook.groupDiagram||={};
  const records=state.bundleLayouts||={};
  const hide=new Set(state.hiddenGroups);
  let data,activeKey,currentView;
  if(previous&&p.workbook.projectId===previous.workbook?.projectId&&p.instances.length){
    // Legacy files and first edits after import/auto-arrange have no saved
    // positions yet. Snapshot their *previous* drawing before rerouting.
    const keyFor=l=>JSON.stringify(['flow','',l,false,false]);
    const current=(drawing,q,hidden)=>{
      let view=project(drawing,q,hidden,'',layer,false,false);
      if(!view.count&&!view.sketchCount&&view.total&&layer!=='all')view=project(drawing,q,hidden,'','all',false,false);
      return view;
    };
    data=model(p);
    currentView=current(data,p,hide);
    activeKey=keyFor(currentView.active);
    const record=records[activeKey]||={};
    const layout=record.architecture||={};
    if(previous.instances.length&&!Object.values(layout).some(fixed)){
      const old=model(previous),before=previous.workbook.groupDiagram;
      const oldHide=new Set(before?.hiddenGroups);
      const oldView=current(old,previous,oldHide);
      const saved=before?.bundleLayouts?.[keyFor(oldView.active)]?.architecture||{};
      const scene=draw(old,previous,{projection:oldView,layout:saved}).scene;
      const visible=new Set(currentView.nodes.map(n=>n.key));
      freeze(layout,{nodes:scene.nodes.filter(n=>visible.has(n.key))});
    }
  }
  for(const [key,record] of Object.entries(records)){
    const layout=record?.architecture;
    if(!layout||key!==activeKey&&!Object.values(layout).some(fixed))continue;
    let parts;
    try{parts=JSON.parse(key);}catch{continue;}
    if(!Array.isArray(parts)||parts[0]!=='flow')continue;
    const [,focus,layer,expand,system]=parts;
    data||=model(p);
    const projection=key===activeKey?currentView:project(data,p,hide,focus,layer,system,expand);
    if(!projection.nodes.some(n=>!fixed(layout[n.key])))continue;
    // A new block is placed once at creation. Without this pass it would
    // be re-positioned by its first wire or by another newly created block.
    const scene=draw(data,p,{projection,layout,anchor,arrangeFrames:previous?.instances?.length===0}).scene;
    freeze(layout,scene);
  }
}
function placeNewBlocks(nodes,layout,anchor,frameSpecs){
  const placed=nodes.filter(n=>fixed(layout[n.key]));
  if(!placed.length)return;
  // Prefer aligned rows within the existing frame. If the row is full,
  // place the block below it, leaving a usable channel for the next wire.
  const gap=86;
  let selected=placed.find(n=>n.instanceId===anchor);
  const next=nodes.filter(n=>!fixed(layout[n.key]));
  for(const n of next){
    // Crossing the dense-layout threshold must not make just the sixth
    // block smaller than its neighbours in a hand-drawn diagram.
    if(!n.links.length&&!n.external.length&&placed.every(b=>b.width>=230))n.width=Math.max(n.width,230);
    const left=Math.min(...placed.map(b=>b.x)),top=Math.min(...placed.map(b=>b.y));
    const right=Math.max(...placed.map(b=>b.x+b.width)),bottom=Math.max(...placed.map(b=>b.y+b.height));
    const boxes=[];
    const frames=frameSpecs?.length?frameBoxes({nodes:placed,frameSpecs}):[];
    const owner=frameSpecs?.find(f=>f.blocks?.includes(n.instanceId));
    const ownFrame=owner&&frames.find(f=>f.id===owner.id);
    const add=(x,y,priority=0)=>{
      const r={x:Math.round(x),y:Math.round(y),width:n.width,height:n.height};
      if(r.x<48||r.y<68||placed.some(b=>overlaps(b,r,gap)))return;
      if(frames.some(f=>f!==ownFrame&&overlaps(f,r,10)))return;
      if(owner){
        const other=placed.concat({...n,...r});
        const [expanded]=frameBoxes({nodes:other,frameSpecs:[owner]});
        if(expanded&&(placed.some(b=>!owner.blocks.includes(b.instanceId)&&overlaps(expanded,b,8))||
          frames.some(f=>f!==ownFrame&&overlaps(f,expanded,8))))return;
        if(expanded)priority+=(expanded.width+expanded.height)*3;
      }
      const w=Math.max(right,r.x+r.width)-Math.min(left,r.x);
      const h=Math.max(bottom,r.y+r.height)-Math.min(top,r.y);
      const score=priority+Math.max(w,(h+120)*1.75)+w*.07+h*.1+
        Math.abs(mid(r)-(left+right)/2)*.03+(r.y-top)*.01+(r.x-left)*.0001;
      boxes.push({...r,score});
    };
    // Keep the first three blocks on one row. A deliberately selected
    // source takes precedence, but never cover its existing neighbour.
    if(selected){
      add(selected.x+selected.width+206,selected.y,-1e6);
      add(selected.x+selected.width+206,selected.y+selected.height+132,-5e5);
    }else if(placed.length<3&&placed.every(b=>b.y===top))add(right+206,top,-1e6);
    for(const b of placed){
      add(b.x,b.y+b.height+132);
      add(b.x+b.width+206,b.y);
      add(b.x,b.y-n.height-132);
      add(b.x-n.width-206,b.y);
    }
    for(const box of frames){
      add(box.x+box.width+206,box.y+43);
      add(box.x+19,box.y+box.height+132);
    }
    add(left,bottom+132);
    const chosen=boxes.sort((a,b)=>a.score-b.score)[0];
    n.x=chosen?.x??Math.max(48,left);n.y=chosen?.y??Math.max(68,bottom+100);
    placed.push(n);
    selected=null;
  }
}
function limitGrowth(nodes,layout){
  // Expand only into empty space. A deliberate drag/resize collision must
  // still be reported to the editor, not corrected by shrinking a neighbour.
  for(const n of nodes){
    const prior=layout[n.key];
    if(!fixed(prior)||prior.fixedShape!==n.shape)continue;
    const growX=!prior.width&&n.width>prior.fixedWidth;
    const growY=!prior.height&&n.height>prior.fixedHeight;
    if(!growX&&!growY)continue;
    for(const b of nodes){
      if(b===n||!fixed(layout[b.key])||!overlaps(b,n,10))continue;
      const spaceX=b.x-n.x-10,spaceY=b.y-n.y-10;
      if(growY&&spaceY>=prior.fixedHeight)n.height=Math.min(n.height,spaceY);
      else if(growX&&spaceX>=prior.fixedWidth)n.width=Math.min(n.width,spaceX);
    }
  }
}
function plan(s,data,layout){
  const manual=s.nodes.some(n=>fixed(layout[n.key]));
  const services=s.services=[];
  // A timing distributor must not become a data hub just because it touches
  // every block. Keep the same primary graph as the data layer and append
  // support rows only when a separate data graph exists.
  const mixed=!s.manual&&s.active==='all'&&s.edges.some(e=>!e.io&&(e.type==='path'||e.type==='bus'));
  if(mixed&&!s.collapse){
    const hasPath=s.edges.some(e=>!e.io&&!e.sketch&&e.type==='path');
    const auxiliary=n=>s.nodes.length>=8&&n.links.every(e=>e.type==='aux'||e.type==='clock');
    for(const n of s.nodes)if(n.links.length&&(
      n.links.every(e=>e.type==='clock')||auxiliary(n)||
      hasPath&&n.links.every(e=>e.type==='bus'&&e.protocol!=='AXI'&&!/axi/i.test(e.label)||e.type==='clock')
    ))services.push(n);
    if(services.length>6||services.length===s.nodes.length){
      const timing=services.filter(n=>n.links.every(e=>e.type==='clock'));
      services.splice(0,services.length,...timing);
    }
  }
  // Unelaborated behavioural statements are explanatory rows. Retaining
  // them must not reflow a recognisable structural data fabric.
  if(s.nodes.some(n=>!n.behavior&&!services.includes(n))&&!s.collapse&&['path','all'].includes(s.active)){
    const fabric=s.nodes.length>=6&&s.edges.some(e=>e.type==='bus');
    for(const n of s.nodes)if(n.behavior&&(fabric||!n.links.length)&&!services.includes(n))services.push(n);
  }
  const timing=s.timing=new Set(mixed?s.edges.filter(e=>e.type==='clock'&&!e.io&&e.a.owner!==e.b.owner&&!services.some(n=>n.links.includes(e))):[]);
  const nodes=s.nodes.filter(n=>!services.includes(n)),places=new Map(data.layout.placed.map(n=>[n.instance.id,n]));
  const emptyBlocks=nodes.every(n=>!n.links.length&&!n.external.length&&!n.inside.length);
  const free=!emptyBlocks&&nodes.every(n=>!n.links.length&&!n.inside.length&&!n.perimeter.length)&&nodes.length<=10;
  const coords=n=>places.get(n.instanceId)||{x:0,y:0,width:0,height:0};
  const links=s.edges.filter(e=>!e.io&&!timing.has(e)&&e.a.owner!==e.b.owner&&!services.some(n=>n.links.includes(e)));
  const perPair=new Map(),lanes=new Map();
  for(const e of links){
    const id=JSON.stringify([e.a.owner,e.b.owner].sort());
    const count=(perPair.get(id)||0)+1;
    perPair.set(id,count);
    for(const key of [e.a.owner,e.b.owner])lanes.set(key,Math.max(lanes.get(key)||0,count));
  }
  const cols=[];
  const ordered=nodes.slice().sort((a,b)=>coords(a).x-coords(b).x||coords(a).y-coords(b).y);
  for(const n of ordered){
    const p=coords(n);
    let c=cols.find(c=>Math.abs(coords(c[0]).x-p.x)<Math.min(160,p.width*.35));
    if(!c)cols.push(c=[]);c.push(n);
  }
  for(const c of cols)c.sort((a,b)=>coords(a).y-coords(b).y);
  const linear=cols.length===nodes.length&&nodes.length>4;
  const neighbors=new Map(nodes.map(n=>[n.key,new Set()]));
  for(const e of links){
    neighbors.get(e.a.owner).add(e.b.owner);
    neighbors.get(e.b.owner).add(e.a.owner);
  }
  const hubs=nodes.length>2?nodes.filter(n=>neighbors.get(n.key).size===nodes.length-1):[];
  const star=hubs[0];
  // A processor may reach both fabrics while an IRQ or control block only
  // has a configuration port. Keep all shared ports in the centre column.
  const connectedCount=nodes.filter(n=>neighbors.get(n.key).size>0).length;
  const rails=nodes.filter(n=>neighbors.get(n.key).size>=connectedCount-3&&n.links.filter(e=>e.type==='bus').length>=5);
  const dual=nodes.length>=6&&nodes.length<=12&&(hubs.length===2||
    rails.length===2&&nodes.every(n=>!neighbors.get(n.key).size||rails.includes(n)||rails.some(r=>neighbors.get(r.key).has(n.key))));
  const pair=hubs.length===2?hubs:rails;
  const banked=nodes.length>2&&nodes.length<=8&&nodes.every(n=>lanes.get(n.key)>=4);
  const flowCols=!s.collapse&&!dual&&!banked&&dataColumns(ordered,links);
  if(banked){
    // Parallel banks form a snake. Keep adjacent stages face to face.
    const colsN=Math.ceil(nodes.length/2),chain=nodes.slice().sort((a,b)=>coords(a).y-coords(b).y||coords(a).x-coords(b).x);
    cols.length=0;
    chain.forEach((n,i)=>(cols[i<colsN?i:2*colsN-i-1]||=[]).push(n));
  }
  else if(emptyBlocks){
    const across=Math.max(3,Math.ceil(Math.sqrt(ordered.length*1.3)));
    cols.length=0;
    ordered.forEach((n,i)=>(cols[i%across]||=[]).push(n));
  }
  else if(free)cols.splice(0,cols.length,ordered);
  else if(dual){
    // Each independent peripheral sits between the two shared fabrics.
    // Place both rails vertically to give every port a straight branch.
    // The partial reader and the editable schematic have different fallback
    // pin layouts. Their fabric rows must keep the same instance order.
    const shared=nodes.filter(n=>!pair.includes(n));
    cols.splice(0,cols.length,[pair[0]],shared,[pair[1]]);
  }
  // In a dense many-to-many fabric the grid pass below avoids forcing
  // every endpoint through one crowded column of crossings.
  else if(flowCols&&(!s.system||flowCols.length<=5)&&
    (links.length<nodes.length||flowCols.every(c=>c.length<=4))){
    cols.splice(0,cols.length,...flowCols);
  }
  else if(star&&(nodes.length>4||s.collapse||s.active==='bus'||s.active==='clock')){
    const sides=ordered.filter(n=>n!==star);const cut=Math.ceil(sides.length/2);cols.splice(0,cols.length,sides.slice(0,cut),[star],sides.slice(cut));
  }
  else if(linear||s.collapse||cols.length>5||cols.some(c=>c.length>4)){
    const count=nodes.length<7?3:Math.ceil(Math.sqrt(nodes.length*1.5));
    const slots=Array.from({length:nodes.length},(_,i)=>{const r=Math.floor(i/count);return {x:r%2?count-1-i%count:i%count,y:r}});
    const row=ordered.slice();
    const score=(order=row)=>{
      const pos=new Map(order.map((n,i)=>[n.key,slots[i]]));let loss=0;
      for(const e of links){
        const a=pos.get(e.a.owner),b=pos.get(e.b.owner);if(!a||!b)continue;
        const dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y);
        loss+=(dx+dy+(dx&&dy?.65:0)+Math.max(dx,dy)*.15)*(e.width>=32?1.7:1);
      }
      return loss;
    };
    // A pipeline authored in horizontal rows is expensive to route when
    // read column-first. Try both traversal orders before the swap pass,
    // including large grids where pairwise optimisation is skipped.
    const across=ordered.slice().sort((a,b)=>coords(a).y-coords(b).y||coords(a).x-coords(b).x);
    if(score(across)<score())row.splice(0,row.length,...across);
    if(nodes.length<=18)for(let round=0;round<5;round++){
      let best=score(),swap=null;
      for(let i=0;i<row.length;i++)for(let j=i+1;j<row.length;j++){
        [row[i],row[j]]=[row[j],row[i]];const v=score();if(v<best-.001){best=v;swap=[i,j]}
        [row[i],row[j]]=[row[j],row[i]];
      }
      if(!swap)break;const [i,j]=swap;[row[i],row[j]]=[row[j],row[i]];
    }
    cols.length=0;
    row.forEach((n,i)=>(cols[slots[i].x]||=[]).push(n));
  }
  // Preserve column direction, and keep frame members adjacent within
  // each column on first placement or an explicit automatic arrangement.
  if(!manual&&s.frameSpecs?.length&&!s.collapse&&!dual&&!banked){
    const owner=new Map();
    for(const f of s.frameSpecs)for(const id of f.blocks||[])owner.set(id,f);
    for(const col of cols){
      const grouped=new Map();
      for(const n of col){
        const id=owner.get(n.instanceId)||n;
        if(!grouped.has(id))grouped.set(id,[]);
        grouped.get(id).push(n);
      }
      col.splice(0,col.length,...[...grouped.values()].flat());
    }
  }
  const side=free?Math.max(250,...nodes.flatMap(n=>n.external.map(e=>len(e.label+widthNote(e),17)+84))):68;
  let x=side;
  const tallest=Math.max(1,...cols.map(c=>c.length));
  const dense=nodes.length>=6;
  // With no link to a neighbouring column there is no internal caption
  // to reserve space for. Boundary-only blocks still need their own stubs.
  const boundaryLanes=!manual&&!free&&nodes.some(n=>n.external.length);
  const standalone=c=>c.every(n=>n.external.length&&!n.links.length);
  const compact=boundaryLanes&&!dense&&!s.system&&cols.some(standalone);
  for(const n of nodes){
    const user=layout[n.key]||{};
    n.sub=n.group?n.children.length+tr(' 個方塊',' blocks'):n.domain||((s.system||n.role)&&n.family!==n.module?n.family:n.customTitle||n.module===n.title?'':n.module);
    if(dual&&!n.domain&&n.sub&&n.title==='u_'+n.sub)n.sub='';
    if(n.unknownModule)n.sub=tr('缺少定義','Missing definition')+(n.inferred?tr(' · 方向推測',' · Inferred'):'');
    n.foot=n.inside.length?['↻ '+n.inside.reduce((c,e)=>c+e.groups.size,0)+' interfaces']:[];
    n.lines=free?[]:n.links.filter(e=>timing.has(e));
    n.refRows=n.links.filter(e=>e.reference);
    if(s.system&&n.domain&&n.family!==n.module&&n.family!==n.title)n.desc=n.family;
    if(n.desc&&!n.unknownModule)n.sub=n.domain;
    n.left=[];n.right=[];
    for(const e of n.external){
      const side=(e.a.owner===top?e.a:e.b).side;
      const out=free&&['left','right'].includes(side)?side==='right':
        ['input','output'].includes(e.outerDirection)?e.outerDirection==='output':portDir(e,n)==='→';
      (out?n.right:n.left).push(e);
    }
    n.shape=user.shape||'box';
    n.minWidth=Math.max(free?350:dense||compact?192:230,len(n.title,18)+36,len(n.sub,15)+32,len(n.desc||'',15)+32,...n.lines.map(e=>len(timing.has(e)?timingLabel(e,n,s):portName(e,n),15)+52));
    n.minHeight=Math.max(Math.max(n.left.length,n.right.length)*25+16,(n.desc?105:n.sub?80:60)+(n.lines.length+n.foot.length)*26);
    if(dual&&(!n.sub||n.unknownModule)&&!n.desc&&!n.lines.length&&!n.foot.length)n.minHeight=n.unknownModule?64:52;
    const parallel=lanes.get(n.key)||0;
    if(parallel>1)n.minHeight=Math.max(n.minHeight,parallel*59+12);
    if(n.refRows.length){
      n.minWidth=Math.max(n.minWidth,...n.refRows.map(e=>len(referenceLabel(e,n),15)+58));
      n.minHeight+=26*n.refRows.length;
    }
    n.width=Math.ceil(Math.max(n.minWidth,user.width||0,n.shape==='horizontal'?330:0));
    n.height=Math.ceil(Math.max(n.minHeight,user.height||0,n.shape==='vertical'?220:0));
    if(fixed(user)&&n.shape===user.fixedShape){
      if(!user.width)n.width=Math.max(n.width,user.fixedWidth||0);
      if(!user.height)n.height=Math.max(n.height,user.fixedHeight||0);
    }
  }
  if(banked){
    const c=cols.at(-1);
    if(c.length===2){
      const turns=links.filter(e=>c[0].links.includes(e)&&c[1].links.includes(e));
      const span=turns.length*Math.max(0,...turns.map(e=>Math.ceil(len(e.label,16)+32)));
      for(const n of c)n.width=Math.max(n.width,span);
    }
  }
  // A framed manual diagram needs more horizontal routing room and less
  // empty vertical space on a slide. Saved coordinates still take priority.
  const framed=s.manual&&s.frameSpecs?.length&&dense&&cols.length<=tallest;
  // Use some of the broad inter-column channel for labels on the frame.
  const gapX=dual?Math.max(services.length?486:boundaryLanes?235:324,...links.map(e=>len(e.label,16)+48)):Math.min(270,Math.max(framed?215:dense?156:235,...links.map(e=>len(e.label,16)+48)));
  const crowded=boundaryLanes&&nodes.some(n=>n.external.length>=6);
  const gapY=dual?14:crowded?145:star&&dense?55:framed?110:dense?(boundaryLanes&&!s.system&&nodes.filter(n=>n.external.length).length>2?126:158):s.services.length?45:100;
  const rowH=Array.from({length:tallest},(_,i)=>Math.max(0,...(dual?[cols[1]]:cols).map(c=>c[i]?.height||0)));
  const available=rowH.reduce((a,b)=>a+b,0)+(tallest-1)*(free?24:gapY);
  const pad=free?84:dense?122:108;
  for(const c of cols){
    const colW=Math.max(...c.map(n=>n.width));
    // Centre a shorter column once, then advance through its row slots.
    // Centring each block separately stacks every block at the same y.
    const stackH=rowH.slice(0,c.length).reduce((a,b)=>a+b,0)+(c.length-1)*(free?24:gapY);
    let y=pad+(available-stackH)/2;
    c.forEach((n,i)=>{
      const v=layout[n.key]||{};
      const useH=c.length===1&&tallest>=2&&(n===star||n.links.filter(e=>links.includes(e)).length>=2);
      if(useH&&!manual)n.height=Math.max(n.height,Math.min(available,available-(rowH[0]+rowH[1])/2+100));
      n.x=v.x??Math.round(x+(colW-n.width)/2);
      n.y=v.y??Math.round(c.length===1?pad+(available-n.height)/2:y+(rowH[i]-n.height)/2);
      y+=rowH[i]+(free?24:gapY);
    });
    const next=cols[cols.indexOf(c)+1];
    x+=colW+(compact&&next&&(standalone(c)||standalone(next))?76:gapX);
  }
  let sx=side;let sy=Math.max(...nodes.map(n=>n.y+n.height))+(boundaryLanes?72:30);
  const contentWidth=Math.max(...nodes.map(n=>n.x+n.width))-side;
  const timingOnly=n=>!n.behavior&&n.links.length&&n.links.every(e=>e.type==='clock');
  const serviceTitle=n=>n.title+(timingOnly(n)&&!/(?:clock|clk|rst|reset)/i.test(n.title)?' · CLK/RST':'')+(n.unknownModule?tr(' · 缺少定義',' · Missing definition')+(n.inferred?tr(' · 推測',' · Inferred'):''):'');
  const capW=Math.max(180,...services.map(n=>len(serviceTitle(n),17)+34));
  services.sort((a,b)=>Number(timingOnly(a))-Number(timingOnly(b)));
  for(const n of services){
    const user=layout[n.key]||{};n.support=true;n.sub='';n.shape=user.shape||'box';n.foot=[];n.lines=[];
    n.left=n.external.filter(e=>e.outerDirection!=='output');n.right=n.external.filter(e=>e.outerDirection==='output');
    for(const e of n.links){
      const other=s.by.get(e.a.owner===n.key?e.b.owner:e.a.owner);
      // A timing distributor lists all of its destinations in the footer.
      if(!timingOnly(n)&&services.includes(other)&&timingOnly(other)&&e.type==='clock')continue;
      n.lines.push(e);
    }
    n.serviceTitle=serviceTitle(n);
    n.capW=capW;
    n.minWidth=Math.ceil(Math.max(n.capW+340,contentWidth));n.width=Math.max(user.width||0,n.minWidth);
    n.coords=[];let col=n.capW+18,dy=0;
    if(n.behavior&&n.desc){
      n.minWidth=Math.max(n.minWidth,n.capW+42+len(n.desc,15));
      n.width=Math.max(n.width,n.minWidth);
      if(n.lines.length)dy+=25;
    }
    for(const e of n.lines){
      const label=externalLabel(e,n,s),w=len(label,15)+26;
      if(col+w>n.width&&col>n.capW+18){col=n.capW+18;dy+=25;}
      n.coords.push({label,dx:col,dy,edge:e});col+=w;
      n.minWidth=Math.max(n.minWidth,n.capW+18+w);n.width=Math.max(n.width,n.minWidth);
    }
    n.minHeight=Math.max(dy+45,Math.max(n.left.length,n.right.length)*25+16);n.height=Math.max(user.height||0,n.minHeight);n.x=user.x??sx;n.y=user.y??sy;sy+=n.height+12;
  }
  s.free=free;s.side=side;s.pad=pad;
  if(manual){
    limitGrowth(s.nodes,layout);
    placeNewBlocks(s.nodes,layout,s.anchor,s.frameSpecs);
  }
  s.rowAdjustments=free&&!manual?reserveTopRows(nodes,layout):[];
}

// A Top-only block occupies the whole lane from each connected side to
// the frame, including the label. Keep unedited rows in place, then use
// the nearest clear lane for a conflicting drag or saved placement.
// This is a projection only. Never write adjusted coordinates to layout.
function reserveTopRows(nodes,layout){
  const placed=[],adjustments=[],gap=24;
  const manual=n=>layout[n.key]?.y!=null;
  const queue=nodes.slice().sort((a,b)=>Number(manual(a))-Number(manual(b))||a.y-b.y);
  for(const n of queue){
    const conflicts=placed.filter(b=>{
      if(n.x+n.width+10<=b.x)return n.right.length||b.left.length;
      if(b.x+b.width+10<=n.x)return b.right.length||n.left.length;
      return true;
    });
    const clear=y=>conflicts.every(b=>y+n.height+10<=b.y||b.y+b.height+10<=y);
    if(!clear(n.y)){
      const requestedY=n.y;
      const slots=conflicts.flatMap(b=>[b.y-gap-n.height,Math.max(68,b.y+b.height+gap)]);
      n.y=slots.filter(y=>y>=68&&clear(y)).sort((a,b)=>Math.abs(a-requestedY)-Math.abs(b-requestedY)||a-b)[0];
      adjustments.push({code:'TOP_IO_ROW',node:n.key,requestedY,displayY:n.y,
        message:n.name+tr(' · Top I/O 避讓，暫時將 Y 從 '+requestedY+' 移至 '+n.y+'，保留原座標。',' · Top I/O: Y temporarily shifted from '+requestedY+' to '+n.y+'. Original position retained.')});
    }
    placed.push(n);
  }
  return adjustments;
}

// Route orthogonal polylines through open channels. Score labels and lines
// together. A crossing has a white jump gap; it is never a junction.
const box=(p,q)=>({x:Math.min(p.x,q.x),y:Math.min(p.y,q.y),width:Math.abs(p.x-q.x),height:Math.abs(p.y-q.y)});
const segs=ps=>ps.slice(1).map((p,i)=>box(ps[i],p));
// Pins drawn on the architecture page live on the frame, not inside
// synthetic modules. Allocate one contact per pin even when it fans out.
function placePins(s){
  const base=s.nodes.length?Math.min(...s.nodes.map(n=>n.y))+30:120;
  const sides=[];
  for(const output of [false,true]){
    const side=s.portals.filter(t=>t.output===output);
    if(!side.length)continue;
    const boundary=s.nodes.length?(output?Math.max(...s.nodes.map(n=>n.x+n.width)):Math.min(...s.nodes.map(n=>n.x))):(output?352:68);
    let lane=96;
    for(const pin of side){
      const links=s.edges.filter(e=>e.pinKey===pin.key);
      const blocks=links.map(e=>s.by.get(e.a.owner)||s.by.get(e.b.owner));
      const slots=blocks.map(b=>cy(b)).sort((a,b)=>a-b);
      for(const e of links)if(!e.atPin)lane=Math.max(lane,len(e.label,16)+68);
      pin.height=32;
      pin.width=Math.ceil(Math.max(90,len(pin.label,16)+56));
      pin.target=slots.length?slots[Math.floor(slots.length/2)]:base;
    }
    sides.push({side,output,boundary,lane,width:Math.max(...side.map(pin=>pin.width))});
  }
  // Extend only the entry and exit channels to reach the frame edges in
  // small diagrams. No hardware coordinates change when a pin is added.
  const span=s.nodes.length?Math.max(...s.nodes.map(n=>n.x+n.width))-Math.min(...s.nodes.map(n=>n.x)):sides.length===2?284:0;
  const extra=Math.max(0,684-span-sides.reduce((w,t)=>w+t.width+t.lane,0));
  for(const {side,output,boundary,lane,width} of sides){
    const gap=lane+extra/sides.length;
    let last=-Infinity;
    side.sort((a,b)=>a.target-b.target||b.connections.length-a.connections.length);
    for(const pin of side){
      pin.width=width;
      pin.x=Math.round(output?boundary+gap:boundary-gap-width);
      pin.y=Math.max(last+14,Math.round(pin.target-pin.height/2));
      last=pin.y+pin.height;
    }
  }
}
// Enclosures are recomputed from the current projection, never copied into
// the electrical hierarchy or baked into the placement of a member.
function frameBoxes(s){
  const byId=new Map(s.nodes.filter(n=>!n.group).map(n=>[n.instanceId,n]));
  const frames=[];
  for(const spec of s.frameSpecs||[]){
    if(!spec?.id||!Array.isArray(spec.blocks))continue;
    const ns=spec.blocks.map(id=>byId.get(id)).filter(Boolean);
    if(!ns.length)continue;
    const name=String(spec.name||''),titleWidth=Math.ceil(len(name,17))+14;
    const x=Math.min(...ns.map(n=>n.x))-19,y=Math.min(...ns.map(n=>n.y))-43;
    const width=Math.max(titleWidth+24,...ns.map(n=>n.x+n.width+19-x));
    const height=Math.max(...ns.map(n=>n.y+n.height+17-y));
    const titleBox={x:x+10,y:y+5,width:titleWidth,height:24};
    // Keep the heading away from unrelated blocks in a manually packed row.
    const blocked=r=>s.nodes.some(b=>overlaps(r,b,4))||frames.some(f=>overlaps(f.titleBox,r,5));
    if(blocked(titleBox))for(const corner of [
      {x:x+width-titleWidth-10,y:y+5},{x:x+10,y:y+height+3},{x:x+width-titleWidth-10,y:y+height+3}
    ])if(!blocked({...titleBox,...corner})){Object.assign(titleBox,corner);break;}
    frames.push({id:spec.id,name,blocks:ns.map(n=>n.instanceId),x,y,width,
      height:Math.max(height,titleBox.y+titleBox.height+6-y),titleBox});
  }
  return frames;
}
// A partially covered unrelated block is ambiguous too. Test the box drawn
// on screen (including the title), rather than the centre of each block.
function frameConflicts({nodes,frames=[]}){
  const issues=[];
  for(const frame of frames){
    const members=new Set(frame.blocks);
    const outsiders=nodes.filter(n=>!members.has(n.instanceId)&&overlaps(n,frame));
    const intersections=frames.filter(other=>other!==frame&&overlaps(other,frame));
    if(outsiders.length||intersections.length)issues.push({frame,outsiders,overlaps:intersections});
  }
  return issues;
}
// Called only for a user-requested arrangement or the initial placement of a
// new MCP document. Reading a saved drawing must never change its geometry.
function arrangedLayout(data,p,{layer=defaultLayer(p),focus='',expand=false,system=false,hide=new Set()}={}){
  let projection=project(data,p,hide,focus,layer,system,expand);
  if(!projection.count&&!projection.sketchCount&&projection.total&&layer!=='all')
    projection=project(data,p,hide,focus,'all',system,expand);
  const {scene}=draw(data,p,{projection,arrangeFrames:true});
  return freeze({},scene);
}

// Retain the normal data-flow drawing whenever its frames already fit.
// Otherwise each enclosure occupies a single indivisible layout slot.
// Connections still point at the actual member, never at a synthetic node.
function packFrames(s){
  if(!s.frameSpecs?.length)return;
  const frames=frameBoxes(s);
  if(!frameConflicts({nodes:s.nodes,frames}).length)return;
  const owner=new Map(),parts=new Map();
  for(const f of frames)for(const id of f.blocks)owner.set(id,f);
  const membership=new Map();
  for(const n of s.nodes){
    const f=owner.get(n.instanceId);
    if(!parts.has(f||n))parts.set(f||n,{key:n.key,frame:f,members:[]});
    const part=parts.get(f||n);
    part.members.push(n);
    membership.set(n.key,part.key);
  }
  const groups=[...parts.values()];
  const links=[];
  for(const e of s.edges){
    const a=membership.get(e.a.owner),b=membership.get(e.b.owner);
    if(!a||!b||a===b)continue;
    links.push({...e,a:{owner:a},b:{owner:b},master:membership.get(e.master),
      layoutSource:membership.get(e.layoutSource)});
  }
  for(const part of groups){
    const members=part.members;
    part.x=Math.min(...members.map(n=>n.x));
    part.y=Math.min(...members.map(n=>n.y));
    members.sort((a,b)=>a.y-b.y||a.x-b.x);
    const across=s.free?1:Math.ceil(Math.sqrt(members.length/4));
    const width=Math.max(...members.map(n=>n.width)),height=Math.max(...members.map(n=>n.height));
    const gap=84;
    members.forEach((n,i)=>{
      n.x=(i%across)*(width+180)+Math.round((width-n.width)/2);
      n.y=Math.floor(i/across)*(height+gap)+Math.round((height-n.height)/2);
    });
    const bounds=part.frame?frameBoxes({nodes:members,frameSpecs:[part.frame]})[0]:members[0];
    part.width=bounds.width;part.height=bounds.height;
    part.dx=bounds.x;part.dy=bounds.y;
  }
  groups.sort((a,b)=>a.y-b.y||a.x-b.x);
  let columns=dataColumns(groups,links);
  if(!columns||s.free){
    const count=s.free?1:Math.ceil(Math.sqrt(groups.length*1.3));
    columns=Array.from({length:count},()=>[]);
    groups.forEach((part,i)=>columns[i%count].push(part));
  }
  const rowGap=96,colGap=196;
  const heights=columns.map(c=>c.reduce((sum,g)=>sum+g.height,0)+(c.length-1)*rowGap);
  const total=Math.max(...heights);
  let left=s.side;
  columns.forEach((column,i)=>{
    const width=Math.max(...column.map(g=>g.width));
    let y=s.pad+Math.round((total-heights[i])/2);
    for(const g of column){
      for(const n of g.members){
        n.x+=left+Math.round((width-g.width)/2)-g.dx;
        n.y+=y-g.dy;
      }
      y+=g.height+rowGap;
    }
    left+=width+colGap;
  });
}
function route(s){
  placePins(s);
  s.frames=frameBoxes(s);
  const obs=s.nodes.concat(s.portals),taken=s.frames.map(f=>f.titleBox),used=[],routes=[],warnings=[...s.rowAdjustments];
  for(const [i,n] of s.nodes.entries())if(obs.slice(i+1).some(b=>overlaps(n,b,10)))warnings.push({code:'BLOCK_OVERLAP',node:n.key,message:n.name+' · overlap'});
  const links=s.edges.filter(e=>e.pinKey||!e.io&&!s.timing.has(e)&&!e.reference&&e.a.owner!==e.b.owner&&!s.services.some(n=>n.links.includes(e)));
  const pins=new Map(s.portals.map(pin=>[pin.key,pin]));
  const get=e=>[s.by.get(e.a.owner)||pins.get(e.pinKey),s.by.get(e.b.owner)||pins.get(e.pinKey)];
  const dist=e=>{const [a,b]=get(e);return Math.abs(mid(a)-mid(b))+Math.abs(cy(a)-cy(b))};
  const priority=e=>e.type==='bus'?0:e.width===1?2:1;
  links.sort((a,b)=>priority(a)-priority(b)||dist(a)-dist(b));
  for(const e of links){
    const [a,b]=get(e);
    const W=Math.ceil(Math.max(len(e.label,16),len(widthNote(e),15)))+14,H=widthText(e)?43:25;
    let best=Infinity,pick;
    function tryPath(ps){
      const points=ps.filter((p,i)=>!i||p.x!==ps[i-1].x||p.y!==ps[i-1].y);
      const parts=segs(points);
      if(!parts.length||parts.some((line,i)=>obs.some(n=>n.key!==a.key||i!==0?(n.key!==b.key||i!==parts.length-1)&&overlaps(line,n,10):false)))return;
      let cost=parts.reduce((v,l)=>v+l.width+l.height,0)+39*(parts.length-1);
      for(const l of parts){
        if(taken.some(n=>overlaps(l,n,splitLine(e)?10:5)))return;
        for(const f of used)if(overlaps(l,f,13)){
          if(!!l.width===!!f.width)cost+=overlaps(l,f,2)?4000:700;
          else cost+=42;
        }
      }
      if(cost>=best)return;
      if(e.atPin||(!e.label&&!widthText(e))){
        const [p]=points;
        best=cost;pick={points,parts,chosen:{x:p.x,y:p.y,width:0,height:0,empty:true},edge:e};
        return;
      }
      let min=Infinity,chosen;
      for(const line of parts)for(const t of [.5,.36,.64,.22,.78]){
        const x=line.x+line.width*t,y=line.y+line.height*t;
        const rect={x:x-W/2,y:y-H/2,width:W,height:H,flat:!!line.width};
        // A flat caption sits above its wire; the bit width sits below the return lane.
        const occupied=line.width?{x:rect.x,y:y-24,width:W,height:widthText(e)?(splitLine(e)?57:50):29}:rect;
        const space=line.width?Math.min(t,1-t)*line.width-W/2:Math.min(t,1-t)*line.height-H/2;
        let price=(space<13?800+Math.abs(space):0)+Math.abs(t-.5)*120+(line.width?0:5);
        if(taken.some(n=>overlaps(occupied,n,6))||obs.some(n=>overlaps(occupied,n,6)))continue;
        if(used.some(l=>overlaps(l,occupied,5)))continue;
        if(price<min){min=price;chosen={...rect,occupied};}
      }
      if(cost+min<best){best=cost+min;pick={points,parts,chosen,edge:e};}
    }
    const dx=mid(b)-mid(a),dy=cy(b)-cy(a);
    const sx=dx>0?1:-1,sy=dy>0?1:-1;
    const horizontal=(n,d,y)=>({x:n.x+(d>0?n.width:0),y:n.portal?cy(n):y});
    const vertical=(n,d,x)=>({x,y:n.y+(d>0?n.height:0)});
    const parallel=links.filter(t=>[t.a.owner,t.b.owner].includes(a.key)&&[t.a.owner,t.b.owner].includes(b.key));
    const rank=parallel.indexOf(e);
    if(Math.abs(dx)>(a.width+b.width)/2+24){
      const x1=horizontal(a,sx,0).x,x2=horizontal(b,-sx,0).x;
      const inset=e.pinKey?12:18;
      const lo=Math.max(a.y,b.y)+inset,hi=Math.min(a.y+a.height,b.y+b.height)-inset;

      if(hi>=lo)for(const t of parallel.length>1?[(rank+.25)/(parallel.length-.5),.5,.14,.86,0,1]:[.5,.14,.86,0,1]){let y=lo+(hi-lo)*t;tryPath([{x:x1,y},{x:x2,y}]);}
      for(const offset of [0,-22,22]){
        const p=horizontal(a,sx,cy(a)+offset),q=horizontal(b,-sx,cy(b)+offset);
        for(const t of [.5,.2,.8]){const x=x1+(x2-x1)*t;tryPath([p,{x,y:p.y},{x,y:q.y},q]);}
      }
    }
    if(Math.abs(dy)>(a.height+b.height)/2+24){
      for(const t of parallel.length>1?[(rank+.5)/parallel.length,.5,.24,.76,.12,.88]:[.5,.24,.76,.12,.88]){
        const p=vertical(a,sy,a.x+a.width*t),q=vertical(b,-sy,b.x+b.width*t);
        if(p.x===q.x)tryPath([p,q]);
        for(const u of [.5,.25,.75,.1,.9]){
          const y=p.y+(q.y-p.y)*u;
          tryPath([p,{x:p.x,y},{x:q.x,y},q]);
        }
        if(Math.abs(dx)>(a.width+b.width)/2+20){
          const h=horizontal(a,sx,cy(a)),k=horizontal(b,-sx,cy(b));
          tryPath([h,{x:q.x,y:h.y},q]);tryPath([p,{x:p.x,y:k.y},k]);
        }
      }
    }
    for(const dir of [-1,1])for(const u of [.5,.18,.82,.33,.67]){
      if(Math.abs(dx)<50)continue;
      const p=vertical(a,dir,a.x+a.width*u),q=vertical(b,dir,b.x+b.width*u);
      const y0=dir<0?Math.min(p.y,q.y):Math.max(p.y,q.y);
      for(const gap of [39,78,116,180,263,360,460,590]){const y=y0+gap*dir;tryPath([p,{x:p.x,y},{x:q.x,y},q]);if(best<400)break;}
    }
    // A converted hand-drawn link must remain routable around intermediate
    // blocks. Try a dogleg through a clear row or column before using contacts.
    if((!pick||best>(s.frames.length?900:3900))&&s.manual){
      const gaps=(axis,size)=>[...new Set(obs.flatMap(n=>[n[axis]-38,n[axis]+n[size]+38]))];
      const xs=gaps('x','width'),ys=gaps('y','height');
      for(const start of [sx,-sx])for(const end of [-sx,sx])for(const t of [.5,.21,.79]){
        const p=horizontal(a,start,a.y+a.height*t),q=horizontal(b,end,b.y+b.height*t);
        for(const x of xs)if((x-p.x)*start>13&&(x-q.x)*end>13)tryPath([p,{x,y:p.y},{x,y:q.y},q]);
        const x1=p.x+start*34,x2=q.x+end*34;
        for(const y of ys)tryPath([p,{x:x1,y:p.y},{x:x1,y},{x:x2,y},{x:x2,y:q.y},q]);
        if(start===sx&&end===-sx)for(const spread of [54,90,130]){
          for(const y of [b.y-26,b.y-42,b.y+b.height+28]){
            const x=p.x+start*spread,tip=vertical(b,y<b.y?-1:1,b.x+b.width*t);
            tryPath([p,{x,y:p.y},{x,y},{x:tip.x,y},tip]);
          }
        }
      }
    }
    if(!pick||best>3900){
      warnings.push({key:e.key,message:e.label+' · '+a.name+' / '+b.name,...(e.pinKey?{kind:'route'}:{})});
      continue;
    }
    if(!pick.chosen.empty)taken.push(pick.chosen.occupied);
    used.push(...pick.parts);routes.push(pick);
  }
  s.routes=routes;s.warnings=warnings;
}
const text=(x,y,value,size=16,fill=ink,weight=500,anchor='middle',part='',suffix='')=>{
  const label='<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-size="'+size+'" fill="'+fill+'" font-weight="'+weight+'">'+esc(value)+suffix+'</text>';
  return part?'<g data-arch-part="'+part+'">'+label+'</g>':label;
};
const rect=(x,y,w,h,fill,stroke='none',r=0,sw=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'" rx="'+r+'"/>';
const line=(x,y,x2,y2,color,w=2,pattern='')=>'<path d="M'+x+' '+y+' L'+x2+' '+y2+'" fill="none" stroke="'+color+'" stroke-width="'+w+'"'+(pattern?' stroke-dasharray="'+pattern+'"':'')+'/>';
function tip(p,q,c){
  const d=Math.sign(q.x-p.x),t=Math.sign(q.y-p.y);
  return '<path fill="'+c+'" d="M'+p.x+' '+p.y+' l'+(10*d+5*t)+' '+(10*t-5*d)+' l'+(-10*t)+' '+(10*d)+' Z"/>';
}
// In a crowded view a direct, L or Z route can be blocked on every row.
// Search the remaining orthogonal channels from all four faces of the real
// endpoint. The same exact collision and label checks still decide acceptance.
function searchBoundary({boxes,labels,traces,node,dir,consider,found}){
  const objects=boxes.concat(labels,traces);
  const x0=Math.floor(Math.min(...objects.map(b=>b.x)))-40;
  const y0=Math.floor(Math.min(...objects.map(b=>b.y)))-38;
  const w=Math.ceil(Math.max(...objects.map(b=>b.x+b.width))-x0)+40;
  const h=Math.ceil(Math.max(...objects.map(b=>b.y+b.height))-y0)+38;
  const step=Math.max(7,Math.ceil(Math.max(w,h)/540));
  const cols=Math.ceil(w/step)+1,rows=Math.ceil(h/step)+1,size=cols*rows;
  const mask=new Uint8Array(size),prev=new Int32Array(size).fill(-1),tips=new Map(),queue=[];
  function mark(b,g,bits){
    const x=Math.max(0,Math.ceil((b.x-g-x0)/step)),right=Math.min(cols,1+Math.floor((b.x+b.width+g-x0)/step));
    const y=Math.max(0,Math.ceil((b.y-g-y0)/step)),bottom=Math.min(rows,1+Math.floor((b.y+b.height+g-y0)/step));
    for(let j=y;j<bottom;j++)for(let i=x;i<right;i++)mask[j*cols+i]|=bits;
  }
  for(const b of boxes)mark(b,10,3);
  for(const b of labels)mark(b,6,3);
  for(const b of traces)mark(b,11,b.width?1:2);
  const point=i=>({x:x0+i%cols*step,y:y0+Math.floor(i/cols)*step});
  function seed(i,tip){
    if(mask[i]||prev[i]!==-1||traces.some(t=>overlaps({...tip,width:0,height:0},t,13)))return;
    tips.set(i,tip);prev[i]=i;queue.push(i);
  }
  const n=node;
  const l=Math.floor((n.x-11-x0)/step),r=Math.ceil((n.x+n.width+11-x0)/step);
  const t=Math.floor((n.y-11-y0)/step),b=Math.ceil((n.y+n.height+11-y0)/step);
  for(let j=t+1;j<b;j++){
    const y=y0+j*step;if(y<n.y+14||y>n.y+n.height-14)continue;
    seed(j*cols+l,{x:n.x,y});seed(j*cols+r,{x:n.x+n.width,y});
  }
  for(let k=l+1;k<r;k++){
    const x=x0+k*step;if(x<n.x+14||x>n.x+n.width-14)continue;
    seed(t*cols+k,{x,y:n.y});seed(b*cols+k,{x,y:n.y+n.height});
  }
  for(let head=0;head<queue.length;head++){
    const i=queue[head],col=i%cols;
    if(col===(dir===1?0:cols-1)){
      const tail=[];
      let k=i;
      for(;prev[k]!==k;k=prev[k])tail.push(point(k));
      tail.push(point(k),tips.get(k));
      const turns=tail.filter((p,j)=>!j||j===tail.length-1||
        !(tail[j-1].x===tail[j+1].x||tail[j-1].y===tail[j+1].y));
      if(turns[0].y===turns[1].y)turns.shift();
      consider(turns);
      if(found())return;
      continue;
    }
    // Within each breadth-first wave prefer continuing straight.
    const straight=i-prev[i];
    for(const delta of [straight,-dir,cols,-cols,dir]){
      const next=i+delta;
      if(prev[next]!==-1||Math.abs(delta)===1&&Math.abs(next%cols-col)!==1)continue;
      if((mask[next]|mask[i])&(Math.abs(delta)===1?1:2))continue;
      prev[next]=i;queue.push(next);
    }
  }
}

// The block-to-block routes already reserve the fabric. Connect each visible
// interface to a side of its own frame, without moving a placed block. A path
// starts at the frame in both directions, just like the single-column view.
function routeBoundary(s,bounds){
  s.boundaryRoutes=[];
  if(s.free||!s.nodes.some(n=>n.external.length))return;
  const boxes=s.nodes.concat(s.portals);
  const labels=s.routes.filter(r=>!r.chosen.empty).map(r=>r.chosen.occupied||r.chosen);
  labels.push(...s.frames.map(f=>f.titleBox));
  const traces=s.routes.flatMap(r=>r.parts);
  const minX=Math.min(...bounds.map(b=>b.x)),maxX=Math.max(...bounds.map(b=>b.x+b.width));
  const minY=Math.min(...bounds.map(b=>b.y)),maxY=Math.max(...bounds.map(b=>b.y+b.height));
  const sides=[{dir:1,x:minX-28},{dir:-1,x:maxX+28}];
  const tasks=[];
  for(const side of sides){
    for(const node of s.nodes){
      const edges=side.dir===1?node.left:node.right;
      edges.forEach((edge,i)=>{
        const label=(edge.unknownDirection?'? ':'')+edge.label+widthNote(edge);
        const ideal=cy(node)+(i-(edges.length-1)/2)*26;
        tasks.push({node,edge,side,ideal,label,width:Math.ceil(len(label,16))+12});
      });
    }
  }
  // Reserve clear short connections before searching the rows between blocks.
  const offset=t=>t.side.dir===1?t.node.x-minX:maxX-t.node.x-t.node.width;
  tasks.sort((a,b)=>offset(a)-offset(b)||a.ideal-b.ideal);
  // Count interior intersections only. A close approach still pays clearance
  // cost, but it must never outweigh a real crossing in the refinement pass.
  const crosses=(h,v)=>h.width>0&&v.height>0&&h.x<v.x&&v.x<h.x+h.width&&v.y<h.y&&h.y<v.y+v.height;
  function choose({node:n,edge,side,ideal,label,width},routes,obstacles,wires,limit){
    const refine=!!limit;
    let fewest=Infinity;
    const d=side.dir,x=d===1?n.x:n.x+n.width;
    let best=Infinity,choice=null;
    function consider(tail){
      const y=tail[0].y;
      // On a short outer run, widen only the margin needed for this label.
      const extra=Math.max(0,width+38-(tail[0].x-side.x)*d);
      // A second pass may use empty tracks, never enlarge the fitted page.
      if(refine&&(extra||y-11<limit.top||y+11>limit.bottom))return;
      const start=side.x-extra*d;
      const points=[{x:start,y},...tail],parts=segs(points);
      const spill=Math.max(0,minY-y,y-maxY);
      let cost=parts.reduce((sum,l)=>sum+l.width+l.height,0)+48*(parts.length-1)+
        Math.abs(y-ideal)*.28+spill*.6+extra*.5;
      let hits=0;
      if((!refine||fewest===0)&&cost>=best)return;
      for(const [i,line] of parts.entries()){
        if(boxes.some(b=>!(b===n&&i===parts.length-1)&&overlaps(line,b,10)))return;
        if(obstacles.some(b=>overlaps(line,b,6)))return;
        for(const t of wires){
          if(!overlaps(line,t,11))continue;
          if(!!t.width===!!line.width)return;
          // A crossing is never a connection. Keep crossings off arrowheads.
          const end=tail.at(-1);
          if(overlaps({...end,width:0,height:0},t,13))return;
          if(line.width?crosses(line,t):crosses(t,line))hits++;
          cost+=34;
        }
        if((refine&&hits>fewest)||((!refine||hits===fewest)&&cost>=best))return;
      }
      const run=parts[0].width-width;
      for(const shift of [Math.min(38,run/2),run/2,run-18]){
        const center=start+d*(shift+width/2);
        const box={x:center-width/2,y:y-11,width,height:22};
        if(boxes.some(b=>overlaps(box,b,6))||obstacles.some(b=>overlaps(box,b,5))||wires.some(t=>overlaps(box,t,5)))continue;
        fewest=hits;
        best=cost;choice={edge,node:n,points,parts,label,chosen:box,dir:d,crossings:hits};
        break;
      }
    }
    const ys=[ideal,cy(n),n.y+15,n.y+n.height-15];
    for(let k=1;k<=Math.ceil(n.height/26);k++)ys.push(ideal-k*13,ideal+k*13);
    const contacts=[...new Set(ys.filter(y=>y>=n.y+12&&y<=n.y+n.height-12))].sort((a,b)=>Math.abs(a-ideal)-Math.abs(b-ideal));
    for(const y of contacts){
      consider([{x,y}]);
      if((!refine||!fewest)&&choice&&choice.points.length===2&&y===ideal&&best<width+65)break;
    }
    if(!choice||best>width+65||refine&&fewest>0){
      const levels=new Set();
      for(const b of boxes){
        levels.add(b.y-26);levels.add(b.y+b.height+26);
      }
      for(const r of routes){
        levels.add(r.points[0].y-28);levels.add(r.points[0].y+28);
      }
      const rows=[...levels].sort((a,b)=>Math.abs(a-ideal)-Math.abs(b-ideal));
      const tryRow=y=>{
        const above=y<n.y-13,below=y>n.y+n.height+13;
        if(above||below){
          for(const t of [.5,.25,.75,.12,.88]){
            const col=n.x+n.width*t;
            consider([{x:col,y},{x:col,y:above?n.y:n.y+n.height}]);
          }
        }
        for(const gap of [26,50,82]){
          const col=x-d*gap;
          for(const target of contacts.slice(0,6)){
            if(Math.abs(y-target)<15)continue;
            consider([{x:col,y},{x:col,y:target},{x,y:target}]);
          }
        }
      };
      for(const y of rows)tryRow(y);
      if(refine&&fewest>0){
        // A label can close the vertical lane beside a stack of blocks.
        // Change lanes in the gap between rows, clear of the label's ends.
        const near=x-d*26;
        const turns=new Set(boxes.flatMap(b=>[b.y-15,b.y+b.height+15]));
        for(const b of obstacles){
          if(near<b.x-6||near>b.x+b.width+6)continue;
          const center=b.y+b.height/2;
          const gaps=[...turns].filter(mid=>(mid-ideal)*(center-mid)>0)
            .sort((a,b)=>Math.abs(a-center)-Math.abs(b-center)).slice(0,3);
          if(!gaps.length)continue;
          const exits=rows.filter(y=>(y-center)*(center-ideal)>0&&y-11>=limit.top&&y+11<=limit.bottom).slice(0,6);
          for(const far of [b.x-14,b.x+b.width+14])for(const mid of gaps){
            for(const y of exits)for(const target of contacts.slice(0,6)){
              if((mid-target)*(y-mid)<=0||Math.abs(mid-target)<15)continue;
              consider([{x:far,y},{x:far,y:mid},{x:near,y:mid},{x:near,y:target},{x,y:target}]);
            }
          }
        }
      }
      if(!choice&&!refine){
        for(const b of boxes)for(const gap of [15,40,58,79]){
          tryRow(b.y-gap);tryRow(b.y+b.height+gap);
        }
      }
      if(!choice&&!refine)for(let k=2;k<=Math.min(10,tasks.length+2)&&!choice;k++){
        tryRow(minY-28*k);tryRow(maxY+28*k);
      }
    }
    if(!choice&&!refine&&!s.warnings.some(w=>w.code==='BLOCK_OVERLAP'))
      searchBoundary({boxes,labels:obstacles,traces:wires,node:n,dir:d,consider,found:()=>!!choice});
    return choice;
  }
  function connect(limit){
    const routes=[],obstacles=labels.slice(),wires=traces.slice();
    let crossings=0;
    for(const task of tasks){
      const {side,edge,node:n}=task,choice=choose(task,routes,obstacles,wires,limit);
      if(!choice){
        if(limit)return null;
        s.warnings.push({kind:'route',key:edge.key,message:edge.label+' · Top / '+n.name});
        continue;
      }
      if(!limit)side.x=choice.points[0].x;
      crossings+=choice.crossings;
      if(limit&&crossings>=limit.crossings)return null;
      routes.push(choice);obstacles.push(choice.chosen);wires.push(...choice.parts);
    }
    return {routes,crossings,obstacles,wires};
  }
  // Establish a complete fit first. Reassign exits together so an early
  // detour cannot force a later signal off the page or add more crossings.
  let result=connect();
  if(s.active==='path'&&result.crossings&&result.routes.length===tasks.length){
    const top=Math.min(minY,...result.routes.map(r=>r.chosen.y));
    const bottom=Math.max(maxY,...result.routes.map(r=>r.chosen.y+r.chosen.height));
    result=connect({top,bottom,crossings:result.crossings})||result;
  }
  s.boundaryRoutes=result.routes;
  for(const r of s.boundaryRoutes){
    // Align captions near their own edge once all margin widths are known.
    const side=sides.find(t=>t.dir===r.dir);
    const b=r.chosen,span=Math.abs(r.points[1].x-side.x);
    const gap=Math.min(32,(span-b.width)/2);
    const moved={...b,x:side.x+(r.dir>0?gap:-gap-b.width)};
    if(!boxes.some(t=>overlaps(moved,t,7))&&!result.obstacles.some(t=>t!==b&&overlaps(moved,t,5))&&
       !result.wires.some(t=>t!==r.parts[0]&&overlaps(moved,t,5)))b.x=moved.x;
    bounds.push(b,...r.parts.slice(1));
    // draw() adds a 38-unit page margin, of which 10 is outside the frame.
    bounds.push({x:r.points[0].x+28*r.dir,y:r.points[0].y,width:0,height:0});
  }
}

// Direct contacts on the current module boundary. Keep one entry per Top
// group and direction. Pin counts must not count fan-out once per sink.
function boundary(data,p,s,width){
  const groups=new Map(),byPin=new Map(),raw=new Set();
  const placed=new Set(s.portals.map(t=>t.rtlName));
  const ids=new Map((p.nets||[]).filter(t=>t.id).map(t=>[t.name,'top:'+t.id]));
  const dirs={input:'IN',output:'OUT',inout:'INOUT'};
  const assign=new Map((p.assigns||[]).map(a=>[a.target,a.expr]));
  const put=(group,end,label,edge,member,extra=false)=>{
    const direction=dirs[end.direction]||'IO',key=JSON.stringify(['boundary',group.key,direction,label,extra]);
    if(!groups.has(key))groups.set(key,{key,direction,name:label,instanceName:'Top '+direction,contact:true,extra,keys:new Set(),members:[],bundleKeys:[]});
    const port=groups.get(key);
    port.keys.add(end.key);
    port.pinId=port.keys.size===1?ids.get(end.pin):null;
    if(edge&&!port.bundleKeys.includes(edge.key))port.bundleKeys.push(edge.key);
    if(member&&!port.members.some(m=>m.from.key===member.to.key&&m.to.key===member.from.key&&m.net===member.net))port.members.push(member);
  };
  for(const g of data.topGroups||[])for(const m of g.members)byPin.set(m.key,g);
  for(const e of data.edges)for(const m of e.members)for(const end of [m.from,m.to])if(end.top)raw.add(end.key);
  if(!s.free&&!s.system){
    for(const e of s.edges)if(e.io&&!e.pinKey)for(const m of e.members){
      const end=m.from.top?m.from:m.to,g=byPin.get(end.key);
      if(!g||!end.top)continue;
      put(g,end,g.unnamed?tr('未分組 (','Ungrouped (')+g.side+')':g.name,e,m);
    }
  }
  // Keep assignment-only or unattached ports visible without inventing wires.
  if((s.active==='all'||s.active==='path')&&!s.focus)for(const g of data.topGroups||[]){
    if(s.hide.has(g.key)||s.hide.has(g.legacyKey))continue;
    for(const m of g.members)if(!raw.has(m.key)&&!placed.has(m.pin)){
      // Size the chip using the entire signal and range. Preserve ascending
      // and non-zero ranges, including when a parameter defines the bound.
      let range=String(m.range||'').trim();
      if(range){
        const core=root.WIUCore||(typeof require==='function'&&require('./assembly-core'));
        try{
          const bits=core.parseRange(range,data.audit?.context);
          range='['+bits.msb+':'+bits.lsb+']';
        }catch{} // Retain the declaration when a parameter cannot be resolved.
      }
      const name=captionFor(p.workbook?.displayNames?.nets,ids.get(m.pin)?.slice(4))||m.pin;
      const label=(g.unnamed?'':g.name+' / ')+name+(range?' '+range:'')+(assign.has(m.pin)?' (assign)':tr(' (未接線)',' (unconnected)'));
      put(g,m,label,null,null,true);
    }
  }
  const ports=[...groups.values()];
  let row=0;
  for(const dir of ['IN','OUT','INOUT','IO']){
    let x=0;
    const list=ports.filter(t=>t.direction===dir),total=new Set(list.flatMap(t=>[...t.keys])).size;
    for(const t of list){
      t.total=total;
      if(!t.extra)continue; // Connected ports are labelled directly on the frame wires.
      const label=t.name+(t.extra?'':' · '+t.keys.size);
      const w=Math.ceil(len(label,15))+26;
      if(!x||x+w>width-35){row++;x=167;t.first=true;}
      t.x=x;t.line=row;t.width=w;t.caption=label;x+=w+6;
    }
  }
  return {ports,height:row?row*30+14:0};
}
function footer(s){
  const skipped=new Set(s.warnings.filter(w=>w.key).flatMap(w=>[...s.edges.find(e=>e.key===w.key).groups])).size;
  const info=[s.hiddenSummary,skipped?'Interfaces '+(s.count-skipped)+'/'+s.total+'  ·  '+skipped+' unrouted':'',
    s.references.length?s.references.length+tr(' 對跨圖標記',' cross-references'):''].filter(Boolean).join('  ·  ');
  // Use routed segments, not the original netlist, to build the legend.
  // An interface listed as a pin row has no line style to explain.
  const shown=s.routes.concat(s.boundaryRoutes).map(r=>r.edge);
  if(s.free)for(const n of s.nodes)shown.push(...n.left,...n.right);
  const solid=shown.filter(e=>!e.logic&&!e.unknownDirection);
  const codes=[];
  if(solid.some(e=>e.kind==='data'))codes.push([green,'≥32b']);
  if(solid.some(e=>e.kind==='bus'))codes.push([purple,'Bus']);
  if(solid.some(e=>e.type==='clock'))codes.push([amber,'CLK/RST','8 4']);
  if(shown.some(e=>e.logic&&!e.unknownDirection))codes.push([logicColor,tr('邏輯','Logic'),logicDash,2]);
  if(s.routes.some(r=>splitLine(r.edge)))codes.push([blue,tr('回傳','Return'),returnDash,1.6]);
  if(shown.some(e=>e.unknownDirection))codes.push(['#647482',tr('方向未知','Unknown direction'),'3 4']);
  const total=codes.reduce((v,c)=>v+len(c[1],15)+69,0);
  return {info,codes,total};
}
function draw(data,p,{hide=new Set(),focus,layer,system,expand,layout={},selection,interactive=false,scope='',projection=null,anchor,arrangeFrames=false}={}){
  const s=projection||project(data,p,hide,focus,layer,system,expand);
  s.anchor=anchor;
  const empty={svg:'',width:0,height:0,count:0,scene:{...s,ports:[],flow:true,map:true,viewBox:{x:0,y:0,width:1,height:1}}};
  if(!s.nodes.length){
    if(!data.topGroups?.length&&!s.portals.length)return empty;
    Object.assign(s,{routes:[],warnings:[],services:[],timing:new Set(),free:false});
    placePins(s);
  }
  // A routing conflict consumes two named contacts. Re-plan around those
  // contacts, keeping the real netlist and saved placements unchanged.
  s.references=[];
  for(const e of s.edges)delete e.reference;
  for(let round=0;s.nodes.length;round++){
    plan(s,data,layout);
    if(arrangeFrames)packFrames(s);
    route(s);
    let missing=s.warnings.filter(w=>w.key&&w.kind!=='route');
    if(s.warnings.some(w=>w.code==='BLOCK_OVERLAP')){
      // A manual coordinate is measured against the completed picture.
      // The first routing pass does not yet reserve space for paired
      // contacts and may report a false overlap. Recover that footprint
      // from an automatic pass before deciding if the drag is invalid.
      if(round||!Object.keys(layout).length)break;
      const probe=project(data,p,s.hide,s.focus,s.active,s.system,!s.collapse);
      plan(probe,data,{});route(probe);
      missing=probe.warnings.filter(w=>w.key&&w.kind!=='route');
    }
    if(!missing.length||round>=5)break;
    for(const w of missing){
      const edge=s.edges.find(e=>e.key===w.key);
      edge.reference='L'+String(s.references.length+1).padStart(2,'0');
      s.references.push({edge,id:edge.reference});
    }
  }
  const bounds=s.nodes.concat(s.portals,s.frames||[],s.routes.flatMap(r=>[r.chosen,...r.parts]));
  routeBoundary(s,bounds);
  if(!bounds.length)bounds.push({x:68,y:100,width:684,height:0});
  const pad=s.free?s.side:38;
  const left=Math.min(...bounds.map(b=>b.x))-pad;
  const contentWidth=Math.max(...bounds.map(b=>b.x+b.width))+pad-left;
  const actions=root.WIUArchitectureActions||(typeof require==='function'&&require('./architecture-actions'));
  const imported=actions?.isImported?.(p)??!!p.rtlSources?.length;
  const title=scope||(data.title&&data.title!==p.top?data.title:actions?.drawingTitle?.(p)??p.workbook?.displayNames?.title??(data.title==='wrapper_top'?'':data.title));
  const hidden=s.hiddenNodes?tr('未顯示 '+s.hiddenNodes+' 個方塊',s.hiddenNodes+' hidden blocks'):'';
  const names={path:tr('主要路徑','Main paths'),clock:'Clock / Reset',bus:tr('匯流排','Bus'),aux:tr('控制與狀態','Control / Status'),all:tr('全部介面','All interfaces')};
  const caption=[imported?(system?tr('系統','System'):'Top')+'  /  '+names[s.active]:'',hidden].filter(Boolean).join('  ·  ');
  let width=Math.ceil(Math.max(760,len(title,22)+len(caption,16)+110,contentWidth));
  const band=boundary(data,p,s,width);
  if(!s.nodes.length&&!band.ports.length&&!s.portals.length)return empty;
  for(const t of band.ports)if(t.extra)width=Math.max(width,t.x+t.width+36);
  const {info,codes,total}=footer(s);
  width=Math.max(width,Math.ceil(len(info,15))+62,Math.ceil(total)+50);
  const hasIn=s.portals.some(t=>!t.output),hasOut=s.portals.some(t=>t.output);
  const x0=left-Math.floor((width-contentWidth)*(hasIn===hasOut ? .5 : hasOut ? 1 : 0));
  const extraRow=total&&info&&total+len(info,15)+70>=width?29:0;
  const foot=info||codes.length?(s.boundaryRoutes?.length?54:60):24;
  const y0=Math.min(...bounds.map(b=>b.y))-77-band.height;
  const height=Math.ceil(Math.max(...bounds.map(b=>b.y+b.height))-y0+24+foot)+extraRow;
  const vb={x:x0,y:y0,width,height};
  const start=(role,key,title,pin)=>'<g '+(interactive?'data-arch-'+role+'="'+esc(key)+'" '+(pin?'data-arch-top="'+esc(pin)+'" ':'')+'role="button" tabindex="0" aria-label="'+esc(title)+'"':'')+'><title>'+esc(title)+'</title>';
  function hit(e){
    if(e.sketch)return start('edge',e.key,e.a.instance+(e.reverse?' ↔ ':' → ')+e.b.instance+' · '+e.label+widthNote(e)+(interactive?tr(' · 尚未接腳',' · Pins pending'):''));
    return start('edge',e.key,(e.reference?e.reference+' '+e.label+' · ':'')+e.a.instance+' '+e.a.name+' / '+e.b.instance+' '+e.b.name+' · '+e.nets.size+tr(' 條線',' wires')+(e.logic?tr(' · 邏輯 ',' · Logic ')+e.expression:'')+(e.unknownDirection?tr(' · 方向未知',' · Unknown direction'):e.inferred?tr(' · 方向推測',' · Inferred direction'):''));
  }
  const summary=s.total&&!s.hiddenSummary?' aria-description="'+s.count+'/'+s.total+tr(' 組介面"',' interfaces"'):'';
  const out=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+[x0,y0,width,height].join(' ')+'" width="'+width+'" height="'+height+'" font-family="Consolas, Microsoft JhengHei, monospace" aria-label="'+esc(title)+'"'+summary+'>',rect(x0,y0,width,height,'#fff')];
  const X=x0+10,Y=y0+9,W=width-20,H=height-foot-extraRow;
  if(interactive)out.push('<g data-arch-frame="" role="button" tabindex="0" aria-label="Top · '+esc(title)+'">');
  out.push(rect(X,Y,W,H,'#fff','#678595',3,1.6),rect(X+1,Y+1,W-2,42,'#eef4f7'),line(X,Y+43,X+W,Y+43,'#b5c9d3',1));
  if(interactive||title){
    const heading=text(X+16,Y+29,title||tr('未命名','Untitled'),22,title?ink:'#718594',title?700:500,'start');
    out.push(interactive?'<g data-arch-title="">'+heading+'</g>':heading);
  }
  if(caption)out.push(text(X+W-16,Y+28,caption,16,muted,600,'end'));
  if(interactive)out.push('</g>');
  const chosen=band.ports.find(t=>t.key===selection?.key);
  const selected=new Set(selection?.keys||[]);
  if(selection?.key)selected.add(selection.key);
  const picked=e=>selected.has(e.key)||chosen?.bundleKeys.includes(e.key);
  // Only the interactive SVG needs field-level hit targets. Keep the export
  // text and geometry identical to a drawing without the editor.
  const field=(part,x,y,value,size,fill,weight,anchor)=>text(x,y,value,size,fill,weight,anchor,interactive?part:'');
  function pinRow(x,y,label,tail,color){
    if(!tail)return text(x,y,label,15,color,600,'start');
    const name=label.slice(0,-tail.length);
    return field('label',x,y,name,15,color,600,'start')+
      field('width',x+len(name+'  ',15),y,tail.trim(),15,color,600,'start');
  }
  function withSuffix(x,y,value,size,fill,weight,anchor,tail,part){
    if(!interactive||!tail)return text(x,y,value,size,fill,weight,anchor);
    return text(x,y,value.slice(0,-tail.length),size,fill,weight,anchor,part==='width'?'label':'',
      '<tspan data-arch-part="'+part+'">'+esc(tail)+'</tspan>');
  }
  if(band.height){
    out.push(rect(X+1,Y+44,W-2,band.height,'#f8fafc'),line(X,Y+44+band.height,X+W,Y+44+band.height,'#c5d2dd',1));
    for(const t of band.ports)if(t.extra){
      const x=X+t.x,y=Y+39+30*t.line;
      const active=t===chosen||t.bundleKeys.includes(selection?.key);
      const color=active?'#963e08':t.extra?amber:t.direction==='IN'?green:t.direction==='OUT'?blue:purple;
      if(t.first)out.push(text(X+15,y+5,'TOP '+t.direction+' · '+t.total,15,ink,700,'start'));
      if(!t.extra)out.push(start('port',t.key,t.instanceName+' / '+t.name+' · '+t.keys.size+tr(' 個接腳',' pins'),t.pinId));
      else if(t.pinId)out.push(start('top',t.pinId,t.name));
      out.push(rect(x,y-13,t.width,25,active?'#ffedd6':t.extra?'#fff5e5':t.direction==='IN'?'#e1f3ef':'#e8f0fa','none',2),
        text(x+12,y+5,t.caption,15,color,600,'start'));
      if(!t.extra||t.pinId)out.push('</g>');
    }
  }
  for(const f of s.frames||[]){
    const active=selection?.kind==='frame'&&selection.key===f.id;
    out.push('<g data-wiu-enclosure=""'+(interactive?' data-arch-enclosure="'+esc(f.id)+'" role="button" tabindex="0" aria-label="'+esc(tr('外框 ','Frame ')+f.name)+'"':'')+'>',
      rect(f.x,f.y,f.width,f.height,active?'#fff7e8':'#eff8f6',active?'#b54d07':'#70a39d',4,active?2.3:1.2),
      text(f.titleBox.x+5,f.titleBox.y+18,f.name,17,active?'#93450d':'#135d59',700,'start'),'</g>');
  }
  for(const r of s.routes){
    const {points:ps,edge:e}=r,c=picked(e)?'#bd440b':e.color;
    const d='M'+ps.map(p=>p.x+' '+p.y).join(' L'),w=picked(e)?4.5:e.kind==='data'?3.2:2;
    const pattern=e.unknownDirection?'3 4':e.logic?logicDash:e.type==='clock'?'8 4':'';
    out.push(hit(e),'<path d="'+d+'" fill="none" stroke="#fff" stroke-width="'+(w+6)+'"/>',
      '<path data-group-wire="" d="'+d+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linejoin="round"'+(pattern?' stroke-dasharray="'+pattern+'"':'')+'/>');
    if(interactive)out.push('<path d="'+d+'" fill="none" stroke="transparent" stroke-width="16"/>');
    const split=splitLine(e);
    if(e.forward&&(!split||forwardLine(e)))out.push(tip(ps.at(-1),ps.at(-2),c));
    if(e.reverse&&(!split||!forwardLine(e)))out.push(tip(ps[0],ps[1],c));
    if(split){
      const q=ps.map((p,i)=>{
        const before=ps[i-1]||p,after=ps[i+1]||p;
        return {x:p.x+(before.y!==after.y?8:0),y:p.y+(before.x!==after.x?8:0)};
      });
      const arrow=forwardLine(e)?tip(q[0],q[1],blue):tip(q.at(-1),q.at(-2),blue);
      out.push('<path d="M'+q.map(p=>p.x+' '+p.y).join(' L')+'" stroke="'+blue+'" stroke-width="1.6" stroke-dasharray="'+returnDash+'" fill="none"/>',arrow);
    }
    out.push('</g>');
  }
  // Place the caption on its first horizontal segment. Export the actual
  // polyline and its label together so Visio can glue both ends to shapes.
  const contacts=new Map();
  for(const t of band.ports)for(const key of t.bundleKeys)contacts.set(key,t);
  for(const r of s.boundaryRoutes){
    const {edge:e,points:ps,chosen:b,node:n,dir,label}=r;
    const c=picked(e)?'#b44d00':e.color,weight=picked(e)?4:e.kind==='data'?3:2;
    const t=contacts.get(e.key);
    ps[0].x=dir===1?X:X+W;
    r.parts=segs(ps);
    const d='M'+ps.map(p=>p.x+' '+p.y).join(' L');
    const dash=e.unknownDirection?'3 4':e.logic?logicDash:e.type==='clock'?'8 4':'';
    const arrow=portDir(e,n);
    out.push(hit(e),'<path d="'+d+'" fill="none" stroke="#fff" stroke-width="'+(weight+5)+'"/>',
      '<path data-group-wire="" d="'+d+'" fill="none" stroke="'+c+'" stroke-width="'+weight+'" stroke-linejoin="round"'+(dash?' stroke-dasharray="'+dash+'"':'')+'/>');
    if(interactive)out.push('<path d="'+d+'" fill="none" stroke="transparent" stroke-width="16"/>');
    if(!e.unknownDirection&&arrow!=='→')out.push(tip(ps.at(-1),ps.at(-2),c));
    if(!e.unknownDirection&&arrow!=='←')out.push(tip(ps[0],ps[1],c));
    out.push(rect(b.x,b.y,b.width,b.height,picked(e)?'#ffefd2':'#fff'),
      field('label',mid(b),cy(b)+5,label,16,c,600));
    if(interactive&&widthText(e)){
      const bits=len(widthText(e),16)+6;
      out.push('<g data-arch-part="width">',rect(b.x+b.width-bits-3,b.y,bits,b.height,'transparent'),'</g>');
    }
    out.push('</g>');
    if(interactive&&t)out.push(start('port',t.key,t.instanceName+' / '+t.name+' · '+t.keys.size+tr(' 個接腳',' pins'),t.pinId),
      rect(ps[0].x+(dir===1?0:-17),ps[0].y-10,17,20,'transparent'),'</g>');
  }
  for(const {chosen:b,edge:e} of s.routes){
    if(b.empty)continue;
    if(b.flat){
      const y=cy(b),c=picked(e)?'#9d3900':e.color;
      out.push(hit(e),rect(b.x,b.y-4,b.width,b.height+8,'transparent'),
        field('label',mid(b),y-8,e.label,16,c,700));
      if(widthText(e))out.push(field('width',mid(b),y+(splitLine(e)?25:19),widthText(e),15,muted));
      out.push('</g>');continue;
    }
    out.push(hit(e),rect(b.x,b.y,b.width,b.height,picked(e)?'#fff1d9':'#fff','none',3),
      field('label',mid(b),b.y+18,e.label,16,picked(e)?'#9d3900':e.color,700));
    if(widthText(e))out.push(field('width',mid(b),b.y+37,widthText(e),15,muted));
    out.push('</g>');
  }
  for(const n of s.nodes){
    const {x,y,width:w,height:h}=n;
    const color=picked(n)?'#b54d07':n.unknownModule||n.behavior?'#647482':n.group?green:n.role==='fifo'?purple:n.support?'#4b6578':'#2c536b';
    const bg=picked(n)?'#fff3df':n.unknownModule||n.behavior?'#e9edf0':n.group?'#e0f5f0':n.role==='fifo'?'#f2effc':n.support?'#f3f5f7':'#e8f1f7';
    if(n.support){
      out.push(start('node',n.key,n.name),rect(x,y,w,h,n.behavior?'#f0f2f4':'#f8fafc',color,2,1.4),rect(x+1,y+1,n.capW,h-2,n.behavior||n.unknownModule?bg:'#e7eef4'),line(x+n.capW,y,x+n.capW,y+h,'#b0c5d2',1),text(x+15,cy(n)+6,n.serviceTitle,17,ink,700,'start'));
      if(n.behavior&&n.desc)out.push(field('note',x+n.capW+18,y+28,n.desc,15,muted,600,'start'));
      if(interactive)out.push('<path data-arch-resize="'+esc(n.key)+'" d="M'+(x+w-12)+' '+(y+h-3)+'l9 -9m0 5l-4 4" stroke="#6b8496" fill="none" stroke-width="2"/>');
      out.push('</g>');
      for(const t of n.coords)out.push(hit(t.edge),rect(x+t.dx-5,y+t.dy+10,len(t.label,15)+10,23,picked(t.edge)?'#fff1db':'transparent'),text(x+t.dx,y+t.dy+28,t.label,15,picked(t.edge)?'#ac4504':t.edge.color,600,'start'),'</g>');
      continue;
    }
    const rows=n.lines.length+n.foot.length+n.refRows.length;
    const labelHeight=rows?h-rows*(n.support?24:26)-8:h;
    out.push(start('node',n.key,n.name+' · '+n.module+(n.domain?' / '+n.domain:'')),rect(x,y,w,h,rows?'#fff':bg,color,3,picked(n)?3:1.6));
    if(rows)out.push(rect(x+1,y+1,w-2,labelHeight-1,bg),line(x,y+labelHeight,x+w,y+labelHeight,'#b9cbd4',1));
    const titleSize=Math.min(18,(w-20)/Math.max(1,len(n.title,1)));
    out.push('<g>',text(mid(n),y+labelHeight/2+(n.desc?-18:n.sub?-6:6),n.title,titleSize,ink,700));
    if(n.desc)out.push(field('note',mid(n),y+labelHeight/2+4,n.desc,15,muted));
    if(n.sub)out.push(field('note',mid(n),y+labelHeight/2+(n.desc?26:17),n.sub,15,color,500));
    if(n.group&&interactive)out.push(text(x+w-12,y+19,'+',18,green,700));
    out.push('</g>');
    if(interactive&&!n.group)out.push('<path data-arch-resize="'+esc(n.key)+'" d="M'+(x+w-12)+' '+(y+h-3)+'l9 -9m0 5l-4 4" stroke="#6b8496" fill="none" stroke-width="2"/>');
    out.push('</g>');
    if(s.free){
      for(const d of [-1,1]){
        const list=d<0?n.left:n.right;
        list.forEach((e,i)=>{
          const yy=cy(n)+(i-(list.length-1)/2)*25,k=d<0?x:x+w,j=d<0?X:X+W;
          const dir=portDir(e,n),c=picked(e)?'#b44d00':e.color;
          const label=(e.unknownDirection?'? ':'')+e.label+widthNote(e),length=len(label,16)+12;
          out.push(hit(e),line(j,yy,k,yy,c,e.kind==='data'?3:2,e.unknownDirection?'3 4':e.logic?logicDash:''),
            rect((j+k-length)/2,yy-11,length,22,picked(e)?'#ffefd2':'#fff'),
            withSuffix((j+k)/2,yy+5,label,16,c,600,'middle',widthNote(e),'width'));
          if(!e.unknownDirection&&dir!=='→')out.push(tip({x:k,y:yy},{x:j,y:yy},c));
          if(!e.unknownDirection&&dir!=='←')out.push(tip({x:j,y:yy},{x:k,y:yy},c));
          out.push('</g>');
        });
      }
    }
    n.lines.forEach((e,i)=>{
      const yy=y+labelHeight+20+26*i;
      const timing=s.timing.has(e),mixed=!timing&&compactMixed(e);
      out.push(hit(e),rect(x+2,yy-16,w-4,24,picked(e)?'#fff1dc':'white'),
        pinRow(x+12,yy,timing?timingLabel(e,n,s):portName(e,n),timing?'':rowWidth(e),picked(e)?'#ad440a':e.color),
        field(mixed?'width':'note',x+w-(mixed?7:13),yy,timing?'':mixed?tr('最大','max'):'IO',13,muted,600,'end'),'</g>');
    });
    n.refRows.forEach((e,i)=>{
      const yy=y+labelHeight+20+26*(i+n.lines.length);
      out.push(hit(e),rect(x+2,yy-16,w-4,24,picked(e)?'#ffecd7':'#edf3f8'),
        text(x+12,yy,referenceLabel(e,n),15,picked(e)?'#ad440a':e.color,600,'start'),
        compactMixed(e)?field('width',x+w-8,yy,tr('最大','max'),13,muted,600,'end'):'','</g>');
    });
    if(n.inside.length)out.push(start('node',n.key,n.name),field('note',mid(n),y+h-13,n.foot[0],15,muted),'</g>');
  }
  for(const pin of s.portals){
    const {x,y,width:w,height:h}=pin;
    const active=picked(pin)||pin.connections.some(k=>selected.has(k));
    const color=active?'#a54b13':pin.output?blue:green;
    out.push(start('top',pin.key,(pin.output?tr('輸出','Output'):tr('輸入','Input'))+' · '+pin.label),
      rect(x,y,w,h,active?'#fff3df':pin.output?'#e8f0fa':'#e1f3ef',color,3,active?2.5:1.2),
      field('note',x+9,cy(pin)+5,pin.output?'OUT':'IN',13,color,600,'start'),
      withSuffix(x+42,cy(pin)+5,pin.label,16,ink,600,'start',pin.label.slice(pin.name.length),'note'),'</g>');
  }
  const bottom=y0+height-19-extraRow;
  if(info)out.push(text(X+1,bottom,info,15,muted,500,'start'));
  if(total){
    let x=extraRow?X+(W-total)/2:X+len(info,15)+(W-total-len(info,15))/2;
    const y=bottom+extraRow;
    for(const [c,label,dash,stroke=2.3] of codes){
      out.push('<path stroke="'+c+'" d="M'+x+' '+(y-5)+'h39" stroke-width="'+stroke+'"'+(dash?' stroke-dasharray="'+dash+'"':'')+'/>',text(x+46,y,label,15,c,600,'start'));
      x+=len(label,15)+69;
    }
  }
  out.push('</svg>');
  return {svg:out.join(''),width,height,count:s.count,scene:{...s,map:true,flow:true,ports:band.ports,viewBox:vb}};
}
const api={draw,project,classify,realWidths,freeze,refreshFixed,defaultLayer,frameBoxes,frameConflicts,arrangedLayout};root.WIUArchitectureFlow=api;if(typeof module==='object')module.exports=api;
})(globalThis);

