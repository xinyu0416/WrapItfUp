/* Architecture commands prepare a single transaction for the existing undo stack.
   Display aliases and sketches stay outside the electrical model. */
(function(root,factory){
  'use strict';
  const api=factory(root.WIUCore||require('./assembly-core'),root.WIUWorkbook||require('./workbook'),
    root.WIUActions||require('./assembly-actions'),root.WIUGraphWiring||require('./graph-wiring'));
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.WIUArchitectureActions=api;
})(globalThis,function(C,W,A,G){
  'use strict';
  const uid=()=> 'arch_'+Math.random().toString(36).slice(2,12);
  const text=x=>String(x??'').trim();
  const title=i=>i.name===i.module+'_inst'?i.module:i.name;
  const range=width=>width===1?'':'['+(width-1)+':0]';
  const symbols=p=>[...p.nets,...(p.parameters||[]),...p.instances];
  const definition=(p,i)=>p.modules.find(m=>m.name===i.module);
  function editable(p){
    if(p.readOnlyDiagram)throw Error('唯讀圖無法修改接線，請匯入完整的 RTL。');
    if(p.hierarchy)throw Error('請在階層工程的對應模組內編輯。');
    return W.normalize(p);
  }
  function instance(p,id){
    const i=p.instances.find(i=>i.id===id);
    if(!i)throw Error('找不到方塊，請重新選取。');
    return i;
  }
  function checkName(p,name,skip){
    if(!C.validName(name))throw Error('請使用有效的 Verilog 名稱，避開保留字。');
    if(name===p.top||symbols(p).some(x=>x!==skip&&x.name===name)||p.instances.some(i=>i!==skip&&title(i)===name))
      throw Error(name+' 已使用，請換一個名稱。');
  }
  // Never replace an imported source or a physical file shared by multiple modules.
  function ownedSource(p,m){
    if(!m?.placeholder||!m.interfaceOnly||m.source!==W.skeleton(m))return;
    return p.rtlSources.find(f=>f.name===(m.sourceFilename||m.filename)&&f.text===m.source);
  }
  function isImported(p){
    return !!(p.readOnlyDiagram||p.archivedRtlSources?.length||
      p.modules?.some(m=>!m.placeholder&&!m.interfaceOnly)||
      p.rtlSources?.some(f=>!p.modules?.some(m=>m.placeholder&&m.interfaceOnly&&
        (m.sourceFilename||m.filename)===f.name&&m.source===f.text)));
  }
  function drawingTitle(p){
    const saved=p.workbook?.displayNames?.title;
    if(typeof saved==='string')return saved;
    return p.top==='wrapper_top'&&!isImported(p)?'':text(p.top);
  }
  function filename(p){
    // Keep Unicode names intact and reserve room for the file type and suffix.
    const name=Array.from(drawingTitle(p).replace(/[<>:"/\\|?*\x00-\x1f\x7f]+/g,'_').trim())
      .slice(0,100).join('').replace(/[. ]+$/g,'')||p.top||'diagram';
    return /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)?'_'+name:name;
  }
  function setTitle(project,value){
    let p=W.normalize(project);
    const label=text(value);
    // Explicit RTL names and original sources win over subsequent display edits.
    // Remember an auto-generated name so the next title edit may still update it.
    const generated=p.workbook.autoTopName;
    if(!p.hierarchy&&!isImported(p)&&!p.workbook.manualTopName&&
       (p.top==='wrapper_top'||p.top===generated)){
      const fallback='wrapper_top',raw=shortName(label);
      const base=C.validName(raw)?raw:fallback;
      const used=new Set([...p.modules.map(m=>m.name),...symbols(p).map(x=>x.name),
        ...(p.workbook.sketchLinks||[]).map(s=>s.name)]);
      let rtl=base,n=2;
      while(used.has(rtl))rtl=base+'_'+n++;
      if(rtl!==p.top)p=W.renameModule(p,'top',rtl);
      p.workbook.autoTopName=rtl;
    }
    (p.workbook.displayNames||={}).title=label;
    return {project:p,id:null};
  }
  function place(p,name){
    checkName(p,name);
    checkName(p,name+'_inst');
    if(!p.modules.some(m=>m.name===name))p=W.createModule(p,name).project;
    const id=uid();
    p.instances.push({id,name:name+'_inst',module:name,parameters:{}});
    p.orgEdited=true;
    return {project:W.normalize(p),id};
  }
  function add(project,value){
    const p=editable(project);
    const used=new Set([p.top,...symbols(p).map(x=>x.name),...p.modules.map(m=>m.name),
      ...p.rtlSources.map(f=>f.name.toLowerCase().replace(/\.v$/,''))]);
    let n=1;
    while(used.has('block'+n)||used.has('block'+n+'_inst'))n++;
    const out=place(p,'block'+n);
    return text(value)?label(out.project,out.id,value):out;
  }
  function copy(project,instId){
    const p=editable(project),i=instance(p,instId),id=uid();
    const used=new Set([p.top,...symbols(p).map(x=>x.name),...p.instances.map(title)]);
    const base=i.nameBinding.mode==='module'?i.module+'_inst':i.name;
    let n=1;
    while(used.has(base+'_'+n))n++;
    // A copy inherits parameters but not connections or identity. Its pins stay
    // unconfigured for the normal wiring checks, never silently tied off.
    p.instances.push({id,name:base+'_'+n,module:i.module,parameters:{...i.parameters},archCopy:true});
    const alias=p.workbook.displayNames?.blocks?.[i.id];
    if(alias!=null)display(p,'blocks',id,alias+' '+(n+1));
    p.orgEdited=true;
    return {project:W.normalize(p),id};
  }
  // Frames describe membership only. Layout, aliases and RTL still belong to
  // the original blocks, so removing a frame cannot remove or move a block.
  function addFrame(project,blocks,name){
    const p=editable(project),members=[...new Set(Array.isArray(blocks)?blocks:[])];
    if(members.length<2)throw Error('請選取至少兩個方塊。');
    const label=text(name);
    if(!label)throw Error('請輸入外框名稱。');
    const ids=new Set(p.instances.map(i=>i.id));
    if(members.some(id=>!ids.has(id)))throw Error('找不到選取的方塊。');
    const frames=p.workbook.frames||=[],taken=new Set(frames.flatMap(f=>f.blocks));
    if(members.some(id=>taken.has(id)))throw Error('方塊已在其他外框內，請先移除原外框。');
    const id=uid();
    frames.push({id,name:label,blocks:members});
    return {project:p,id};
  }
  function removeFrame(project,id){
    const p=editable(project),frames=p.workbook.frames||[],index=frames.findIndex(f=>f.id===id);
    if(index<0)throw Error('找不到外框。');
    frames.splice(index,1);
    return {project:p,id};
  }
  function rename(project,id,value){
    let p=editable(project);
    const i=instance(p,id),name=text(value),m=definition(p,i);
    if(/[^\w$]/.test(name)||(!m?.placeholder&&!i.archCopy))return label(p,id,name);
    if(name===title(i)||name===i.name)return {project:p,id};
    checkName(p,name,i);
    if(ownedSource(p,m)&&i.nameBinding.mode==='module'&&p.instances.filter(x=>x.module===m.name).length===1){
      checkName(p,name+'_inst',i);
      p=W.renameModule(p,m.id,name);
    }else{
      i.name=name;
      i.nameBinding={mode:'custom',lastGenerated:name};
      p.orgEdited=true;
      p=W.normalize(p);
    }
    return {project:p,id};
  }
  function display(p,kind,id,value){
    const all=p.workbook.displayNames||={};
    all[kind]={...all[kind],[id]:text(value)};
  }
  function netById(p,id){
    const key=String(id).replace(/^top:/,'');
    const net=p.nets.find(n=>n.id===key);
    if(!net)throw Error('找不到這條線或接腳，請重新選取。');
    return net;
  }
  const external=id=>String(id).startsWith('top:');
  const shortName=s=>C.validName(s)?s:s.normalize('NFKD').toLowerCase()
    .replace(/[^a-z0-9_]+/g,'_').replace(/^_+|_+$/g,'').replace(/^(?=\d)/,'n_');
  function identifier(p,value,fallback,block,skip){
    const label=shortName(text(value));
    const stem=C.validName(label)?label:fallback;
    const taken=new Set([p.top,...symbols(p).filter(v=>v!==skip).map(x=>x.name),...p.instances.filter(i=>i!==skip).map(title)]);
    if(block){
      for(const mod of p.modules)if(mod.name!==skip?.module)taken.add(mod.name);
      for(const f of p.rtlSources)if(f.name!==skip?.module+'.v')taken.add(f.name.toLowerCase().replace(/\.v$/i,''));
    }else{
      for(const s of p.workbook.sketchLinks||[])if(s!==skip)taken.add(s.name);
    }
    const used=s=>taken.has(s)||block&&(taken.has(s+'_inst')||taken.has(s.toLowerCase()));
    if(!used(stem))return stem;
    let n=2;while(used(stem+'_'+n))n++;
    return stem+'_'+n;
  }
  function unused(p,prefix){
    const taken=new Set([p.top,...symbols(p).map(x=>x.name),...(p.workbook.sketchLinks||[]).map(s=>s.name)]);
    let n=1;while(taken.has(prefix+n))n++;
    return prefix+n;
  }
  // The first name of an owned, unshared block can seed the module name.
  // Imported modules and later aliases never rewrite source or instance IDs.
  function label(project,id,value){
    let p=editable(project);
    const name=text(value),i=instance(p,id),m=definition(p,i);
    if(!name)throw Error('請輸入方塊名稱。');
    if(name===(p.workbook.displayNames?.blocks?.[id]??title(i)))return {project:p,id};
    if(!Object.hasOwn(p.workbook.displayNames?.blocks||{},id)&&i.nameBinding.mode==='module'
        &&ownedSource(p,m)&&p.instances.filter(j=>j.module===m.name).length===1){
      const generated=identifier(p,name,m.name,true,i);
      if(generated!==m.name)p=W.renameModule(p,m.id,generated);
    }
    display(p,'blocks',id,name);
    return {project:p,id};
  }
  function renameNet(project,id,value){
    const p=editable(project),n=netById(p,id);
    display(p,'nets',n.id,value);
    return {project:p,id:n.id};
  }
  function renameEdge(project,key,value){
    const p=editable(project);
    display(p,'edges',key,value);
    return {project:p,id:key};
  }
  function rtl(project,kind,id,value){
    const p=editable(project),name=text(value);
    if(!C.validName(name))throw Error('請使用有效的 Verilog 名稱，避開保留字。');
    if(kind==='block'){
      const i=instance(p,id);
      checkName(p,name,i);
      display(p,'blocks',id,p.workbook.displayNames?.blocks?.[id]??title(i));
      i.name=name;i.nameBinding={mode:'custom',lastGenerated:name};p.orgEdited=true;
    }else if(kind==='net'){
      const n=netById(p,id),before=n.name;
      display(p,'nets',n.id,p.workbook.displayNames?.nets?.[n.id]??before);
      try{A.renameNet(p,n.id,name);}
      catch(error){throw Error(error.message.replace(/\bnet\b/gi,'線').replace(/\binstance\b/gi,'方塊'));}
      for(const s of p.workbook.sketchLinks||[])if(s.from==='top:'+n.id||s.to==='top:'+n.id){
        s.label??=s.name;
        s.name=name;
      }
      p.orgEdited=true;
    }else if(kind==='sketch'){
      const s=p.workbook.sketchLinks?.find(t=>t.id===id);
      if(!s)throw Error('找不到原本的草圖線，請重新選取。');
      const endpoint=[s.from,s.to].find(external);
      if(endpoint)return rtl(p,'net',endpoint,name);
      if(p.workbook.sketchLinks.some(t=>t!==s&&t.name===name)||symbols(p).some(t=>t.name===name&&t.direction!=='wire'))throw Error(name+' 已使用，請換一個名稱。');
      s.label??=s.name;s.name=name;s.manualName=true;
      reconcile(p);
    }else throw Error('找不到要更改的 RTL 名稱。');
    return {project:W.normalize(p),id};
  }
  function parseLabel(raw,initial=1,legacy=false){
    const value=text(raw);
    // Keep a bare integer suffix for the original "signal 32" shorthand.
    const bracket=/(?:^|\s+)\[\s*(\d+)\s*:\s*(\d+)\s*\]$/.exec(value);
    const unit=/(?:^|\s+)(\d+)\s*(?:b|bits?)$/i.exec(value);
    const bare=legacy&&/^\S+\s+\d+$/.test(value)&&/\s+(\d+)$/.exec(value);
    const part=bracket||unit||bare;
    const name=part?value.slice(0,part.index).trim():value;
    const width=bracket?Math.abs(Number(bracket[1])-Number(bracket[2]))+1:part?Number(part[1]):initial;
    if(width===null)return {name,width};
    if(!Number.isSafeInteger(width)||width<1)throw Error('位寬請填入正整數。');
    try{C.parseRange(range(width),{});}
    catch{throw Error('位寬超出 RTL 可表示的範圍，請確認數字。');}
    return {name,width};
  }
  function top(project,value,direction='input'){
    const p=editable(project),part=parseLabel(value);
    if(!['input','output','inout'].includes(direction))throw Error('請選擇對外接腳方向。');
    if(!part.name)throw Error('請輸入對外接腳名稱，例如 data 32b。');
    const name=identifier(p,part.name,unused(p,'pin')),id=uid();
    const span=part.name===text(value)?'':text(value).slice(part.name.length).trim();
    p.nets.push({id,name,direction,range:span.startsWith('[')?span:range(part.width),signed:false,diagramPin:true});
    display(p,'nets',id,part.name);
    p.orgEdited=true;
    return {project:W.normalize(p),id:'top:'+id};
  }
  function sketchPin(p,from,to,sketchId){
    const links=p.workbook.sketchLinks;
    if(from===to)throw Error('請選另一個目的方塊。');
    if(external(from)&&external(to))throw Error('請在方塊和對外接腳之間連線。');
    const a=external(from),b=external(to),endpoint=a?from:b?to:null;
    if(!a)instance(p,from);
    if(!b)instance(p,to);
    const pin=endpoint?netById(p,endpoint):null;
    if(pin){
      const direction=a?'input':'output';
      if(pin.direction!==direction&&pin.direction!=='inout'){
        const used=A.netUsage(p,pin.name);
        if(!pin.diagramPin||used.drivers||used.sinks||links.some(s=>s.id!==sketchId&&(s.from===endpoint||s.to===endpoint)))throw Error('對外接腳方向不符，請交換連線順序。');
        pin.direction=direction;p.orgEdited=true;
      }
    }
    return pin;
  }
  function setBidirectional(link,enabled){
    if(enabled===undefined)return;
    if(typeof enabled!=='boolean')throw Error('雙向箭頭請指定 true 或 false。');
    if(enabled)link.bidirectional=true;
    else delete link.bidirectional;
  }
  function sketch(project,from,to,value,sketchId,displayOnly=false,bidirectional){
    const p=editable(project),links=p.workbook.sketchLinks||(p.workbook.sketchLinks=[]);
    const pin=sketchPin(p,from,to,sketchId);
    const id=sketchId||uid(),old=links.find(s=>s.id===id);
    if(sketchId&&!old)throw Error('找不到原本的草圖線，請重新選取。');
    const bits=pin?widthReader(p)(pin):null;
    if(pin&&!bits)throw Error('對外接腳位寬未知，請先核對接腳。');
    const part=parseLabel(value,bits??old?.width??null,!displayOnly),width=part.width;
    if(pin&&width!==bits)throw Error('此對外接腳為 '+bits+' bit，請使用相同位寬。');
    const label=part.name;
    const keep=old&&(displayOnly||old.manualName||old.label!==undefined||label===old.name);
    const symbol=shortName(label);
    const reuse=C.validName(label)&&p.nets.some(n=>n.name===label);
    const name=pin?.name||(keep?old.name:reuse?symbol:identifier(p,label,unused(p,'wire_'),false,old));
    if(links.some(l=>l.id!==id&&l.from===from&&l.to===to&&(pin||label!==''&&(l.label??l.name)===label)))
      throw Error(label+' 已在兩個方塊之間，請選取原本的線改字。');
    const next={id,from,to,name,width};
    if(label!==name||old?.manualName)next.label=label;
    if(old?.manualName)next.manualName=true;
    setBidirectional(next,bidirectional===undefined?old?.bidirectional:bidirectional);
    if(old)links[links.indexOf(old)]=next;
    else links.push(next);
    reconcile(p);
    if(!p.workbook.sketchLinks.some(l=>l.id===id))throw Error(name+' 已經接通。');
    return {project:p,id};
  }
  function normalizeWidth(raw){
    if(raw==null||!text(raw))return null;
    const t=text(raw),bare=/^\d+$/.test(t);
    const parsed=parseLabel(bare?t+'b':t,null);
    if(parsed.name||!parsed.width)throw Error('位寬請填入正整數。');
    return parsed.width;
  }
  function updateSketch(project,id,patch){
    const p=editable(project),links=p.workbook.sketchLinks||[],s=links.find(l=>l.id===id);
    if(!s)throw Error('找不到原本的草圖線，請重新選取。');
    setBidirectional(s,patch.bidirectional);
    if(patch.width!==undefined){
      const width=normalizeWidth(patch.width);
      const endpoint=[s.from,s.to].find(external);
      if(endpoint){
        const bits=widthReader(p)(netById(p,endpoint));
        if(bits!==width)throw Error('此對外接腳為 '+bits+' bit，請使用相同位寬。');
      }
      s.width=width;
    }
    if(patch.label!==undefined){
      const label=text(patch.label);
      if(label&&links.some(l=>l!==s&&l.from===s.from&&l.to===s.to&&(l.label??l.name)===label))
        throw Error(label+' 已在兩個方塊之間，請使用不同的名稱。');
      s.label=label;
    }
    return {project:reconcile(p),id};
  }
  // A drawing arrow is not an electrical direction. Keep metadata off RTL
  // declarations and assignments, even when a sketch becomes a physical wire.
  function wireData(p,e){
    if(e?.sketch){
      const s=p.workbook.sketchLinks?.find(l=>l.id===e.sketch);
      if(!s)throw Error('找不到草圖線，請重新選取。');
      return {id:s.id,label:s.label??s.name,width:s.width,bidirectional:!!s.bidirectional};
    }
    if(!e?.key)throw Error('找不到這條線或接腳，請重新選取。');
    const net=e.nets?.size===1&&p.nets.find(n=>n.name===[...e.nets][0]);
    const id=e.key,inherited=net?p.workbook.wireStyles?.[net.id]:undefined;
    const style=p.workbook.wireStyles?.[id]??inherited;
    const label=p.workbook.displayNames?.edges?.[e.key]??(net&&!e.logic?p.workbook.displayNames?.nets?.[net.id]:undefined)??e.label??'';
    return {id,label,width:style?.width??e.width,bidirectional:!!style?.bidirectional,
      reverse:!!style?.reverse,inherited};
  }
  function wireStyle(p,id,patch,inherited){
    const styles=p.workbook.wireStyles||={},style={...(styles[id]??inherited),...patch};
    for(const key of Object.keys(patch))if(!style[key])delete style[key];
    // A completed sketch may supply a two-headed default for this signal.
    // An empty branch style explicitly restores a single arrow on that branch.
    if(Object.keys(style).length||inherited)styles[id]=style;
    else delete styles[id];
    if(!Object.keys(styles).length)delete p.workbook.wireStyles;
  }
  function wireEdit(project,e,patch){
    if(e.sketch)return updateSketch(project,e.sketch,patch);
    const p=editable(project),{id,inherited}=wireData(p,e);
    if(patch.label!==undefined)display(p,'edges',id,patch.label);
    if(patch.width!==undefined)wireStyle(p,id,{width:normalizeWidth(patch.width)},inherited);
    return {project:p,id};
  }
  function wireBoth(project,e){
    const p=editable(project),{id,bidirectional,inherited}=wireData(p,e);
    if(e.sketch){
      const s=p.workbook.sketchLinks.find(l=>l.id===id);
      if(bidirectional)delete s.bidirectional;
      else s.bidirectional=true;
    }else wireStyle(p,id,{bidirectional:!bidirectional},inherited);
    return {project:p,id};
  }
  function wireReverse(project,e){
    const p=editable(project),{id,reverse,inherited}=wireData(p,e);
    if(e.sketch){
      const links=p.workbook.sketchLinks,s=links.find(l=>l.id===id),label=s.label??s.name;
      const pin=sketchPin(p,s.to,s.from,id);
      if(links.some(l=>l.id!==id&&l.to===s.from&&l.from===s.to&&(pin||label&&(l.label??l.name)===label)))
        throw Error(label+' 已在兩個方塊之間，請使用不同的名稱。');
      [s.from,s.to]=[s.to,s.from];
      delete s.bidirectional;
      return {project:reconcile(p),id};
    }
    wireStyle(p,id,{reverse:!reverse,bidirectional:false},inherited);
    return {project:p,id};
  }
  function widthReader(p){
    const pv=C.projectView(p),top=C.resolveParameters({parameters:pv.parameters||[]},{});
    return n=>{
      try{return C.parseRange(C.expandDefines(n.range||'',p),top.context).width;}
      catch{return null;}
    };
  }
  // Called in-place before commit, including edits in the connection table.
  // A same-name expression, a slice, or a mismatched pin is not proof of a wire.
  function reconcile(p){
    const links=p.workbook?.sketchLinks;
    if(!links?.length)return p;
    const ids=new Set(p.instances.map(i=>i.id)),nets=new Map(p.nets.map(n=>[n.name,n]));
    const externalPins=new Map(p.nets.filter(n=>n.direction!=='wire').map(n=>['top:'+n.id,n]));
    for(const id of externalPins.keys())ids.add(id);
    let ends,readWidth;
    p.workbook.sketchLinks=links.filter(l=>{
      if(!ids.has(l.from)||!ids.has(l.to))return false;
      const pin=externalPins.get(l.from)||externalPins.get(l.to);
      if(pin&&pin.name!==l.name){l.label??=l.name;l.name=pin.name;}
      const n=nets.get(l.name);
      if(!n)return true;
      if(!readWidth)readWidth=widthReader(p);
      if(readWidth(n)!==l.width)return true;
      if(!ends){
        ends=new Set();
        for(const e of G.endpoints(p)){
          if(!e.top&&e.expr)ends.add(JSON.stringify([e.instance,e.role,e.width,text(e.expr)]));
        }
      }
      const has=(id,role)=>external(id)?(n.direction==='inout'||n.direction===(role==='source'?'input':'output')):ends.has(JSON.stringify([id,role,l.width,l.name]));
      if(!has(l.from,'source')||!has(l.to,'sink'))return true;
      if(!pin)display(p,'nets',n.id,l.label??l.name);
      if(l.bidirectional)wireStyle(p,n.id,{bidirectional:true});
      return false;
    });
    return p;
  }
  function ensurePin(p,i,pin,direction,wire){
    const m=definition(p,i);
    if(!m)throw Error('缺少 '+i.module+' 的定義，請先匯入 RTL。');
    if(!C.validName(pin)||m.parameters.some(x=>x.name===pin))throw Error('請使用有效且未與參數重名的接腳名稱。');
    const port=m.ports.find(x=>x.name===pin);
    if(port){
      if(port.direction!==direction)throw Error(i.name+'.'+pin+' 方向不符，請選擇'+(direction==='output'?'輸出':'輸入')+'接腳。');
      return;
    }
    const file=ownedSource(p,m);
    if(!file)throw Error(i.name+' 沒有 '+pin+' 接腳。請選擇既有接腳，或先更新 RTL。');
    m.ports.push({id:uid(),name:pin,direction,range:range(wire.width),signed:false,group:wire.name});
    m.source=file.text=W.skeleton(m);
  }
  function wireUp(p,link,sourcePin,destPin){
    const {from,to,name,width}=link;
    const a=external(from)?null:instance(p,from),b=external(to)?null:instance(p,to);
    if(from===to||(!a&&!b))throw Error('請選另一個目的方塊。');
    const source=text(sourcePin)||(a?.module===b?.module?name+'_o':name);
    const sink=text(destPin)||(a?.module===b?.module?name+'_i':name);
    let net=p.nets.find(n=>n.name===name);
    if(!a||!b){
      if(!net||net.id!==String(a?to:from).slice(4)||![a?'output':'input','inout'].includes(net.direction))
        throw Error('請核對對外接腳名稱與方向。');
    }
    if(net){
      if(a&&b&&net.direction!=='wire'&&net.direction!=='output')throw Error(name+' 由 Top 驅動，請換一個線名。');
      if(widthReader(p)(net)!==width)throw Error(name+' 與既有線的位寬不同，請改名或調整位寬。');
    }else{
      if(!C.validName(name)||symbols(p).some(x=>x.name===name))throw Error('請使用合法且未與方塊或參數重名的線名。');
      net={id:uid(),name,direction:'wire',range:range(width),signed:false};
      p.nets.push(net);
    }
    if(a)ensurePin(p,a,source,'output',link);
    if(b)ensurePin(p,b,sink,'input',link);
    const ends=G.endpoints(p);
    const changes=[[from,source],[to,sink]].filter(([id])=>!external(id)).map(([instance,port])=>{
      const e=ends.find(e=>e.instance===instance&&e.port?.name===port);
      if(!e||e.width!==width)throw Error((e?.label||port)+' 的位寬不符，請選擇 '+width+' bit 接腳。');
      if(text(e.expr)&&text(e.expr)!==name)throw Error(e.label+' 已接到 '+e.expr+'，請選擇其他接腳。');
      return {instance,port,expr:name};
    });
    A.applyConnections(p,changes);
    const conflict=C.validate(p).find(i=>['MULTIPLE_DRIVERS','BIDIRECTIONAL_DRIVERS'].includes(i.code)&&i.ref?.id===net.id);
    if(conflict)throw Error(name+' 已有其他驅動端，請換一個線名。');
    p.orgEdited=true;
    return {project:reconcile(W.normalize(p)),id:b?to:from};
  }
  function connect(project,sketchId,sourcePin,destPin,confirmedWidth){
    const p=editable(project),link=p.workbook.sketchLinks?.find(l=>l.id===sketchId);
    if(!link)throw Error('找不到草圖線，請重新選取。');
    if(link.width==null){
      link.width=normalizeWidth(confirmedWidth);
      if(link.width==null)throw Error('位寬未填。請確認位寬後再補上接腳。');
    }
    return wireUp(p,link,sourcePin,destPin);
  }
  function connectMany(project,ids){
    const pending=new Set(ids),links=project.workbook?.sketchLinks||[];
    if(!pending.size)throw Error('請先選取草圖線。');
    if(links.filter(l=>pending.has(l.id)).length!==pending.size)throw Error('找不到草圖線，請重新選取。');
    if(links.some(l=>pending.has(l.id)&&l.width==null))throw Error('位寬未填。請先填入標示的位寬。');
    // Work on an isolated projection. Only the complete plan reaches commit().
    let p=editable(project);
    for(const id of pending){
      const link=p.workbook.sketchLinks.find(l=>l.id===id);
      if(!link)continue; // Another link already connected these exact endpoints.
      try{p=wireUp(p,link).project;}
      catch(error){error.linkId=id;throw error;}
    }
    return {project:p,id:null,count:pending.size};
  }
  function findOrPlace(p,name){
    const existing=p.instances.find(i=>i.name===name||title(i)===name);
    if(existing)return {project:p,id:existing.id};
    const byLabel=p.instances.filter(i=>p.workbook.displayNames?.blocks?.[i.id]===name);
    if(byLabel.length===1)return {project:p,id:byLabel[0].id};
    if(byLabel.length>1)throw Error('有多個方塊都叫 '+name+'，請使用不同的 RTL 名稱。');
    const others=p.instances.filter(i=>i.module===name);
    if(others.length>1)throw Error(name+' 有多個方塊，請輸入圖中的方塊名稱。');
    return others.length?{project:p,id:others[0].id}:place(p,name);
  }
  function quick(project,expr){
    const [a,wire,b,...bits]=text(expr).split(/\s+/);
    if(![a,wire,b].every(C.validName))throw Error('請輸入來源、訊號、目的和位寬，例如 cpu irq intc 1。');
    const label=parseLabel([wire,...bits].join(' '),1,true);
    if(label.name!==wire)throw Error('請輸入正整數位寬。');
    const src=findOrPlace(editable(project),a),dst=findOrPlace(src.project,b);
    return wireUp(dst.project,{from:src.id,to:dst.id,...label});
  }
  // A Top output can double as a wire between two children. Disconnecting
  // the external branch must keep that internal path electrically intact.
  function retainInternalWire(p,n){
    const port={...n},name=identifier(p,n.name+'_internal','internal');
    A.renameNet(p,n.id,name);
    p.nets[p.nets.indexOf(n)]=port;
    p.nets.push({id:uid(),name,direction:'wire',range:port.range,signed:port.signed,group:port.group});
    for(const s of p.workbook.sketchLinks||[])if(s.name===port.name&&!external(s.from)&&!external(s.to)){
      s.label??=s.name;s.name=name;
    }
    p.orgEdited=true;
  }
  function outputAssignments(p,port,source){
    // Trace aliases to the assignment feeding this particular output, including
    // individual slices. Never disconnect a driver shared with another branch.
    const names=A.identifierSet(source);
    const assignments=p.assigns.map(a=>({a,targets:A.identifierSet(a.target),refs:A.identifierSet(a.expr)}));
    const supplied=t=>[...t.refs].some(n=>names.has(n));
    let before;
    do{
      before=names.size;
      for(const t of assignments)if(!t.targets.has(port.name)&&supplied(t))
        for(const n of t.targets)names.add(n);
    }while(before!==names.size);
    return assignments.filter(t=>t.targets.has(port.name)&&supplied(t)).map(t=>t.a);
  }
  // Remove only the selected branch. Other loads on a shared signal must
  // keep their source. A compound destination is one indivisible binding.
  function remove(project,selection={}){
    let p=editable(project);
    const blocks=new Set(selection.blocks||[]),sketches=new Set(selection.sketches||[]);
    const pins=new Set(Array.from(selection.pins||[],id=>netById(p,id).id));
    const edges=Array.from(selection.edges||[]),members=edges.flatMap(e=>e.members||[]);
    const modules=new Set(Array.from(blocks,id=>instance(p,id).module));
    const toOpen=new Set(),affected=new Set(),hits=new Set(),netNames=new Set(p.nets.map(n=>n.name));
    const split=new Set(),dropAssignments=new Set();
    const signal=e=>e?.port?.name||e?.pin||e?.net?.name;
    const key=e=>e.instance+'::'+signal(e);
    const remember=expr=>{for(const n of A.identifierSet(expr))if(netNames.has(n))affected.add(n);};
    for(const row of p.connections)if(blocks.has(row.instance))remember(row.expr);
    for(const e of edges){
      if(e.sketch)sketches.add(e.sketch);
      else if(e.members?.length)hits.add(e.key??e);
    }
    for(const end of [...members.map(m=>m.to?.top&&m.to.net?.id),...pins]){
      if(!end||split.has(end))continue;
      const n=p.nets.find(t=>t.id===end);
      if(n?.direction!=='output')continue;
      const usage=A.netUsage(p,n.name);
      if(usage.sinks&&(pins.has(end)||usage.drivers===1)){
        retainInternalWire(p,n);
        split.add(end);
      }
    }
    for(const m of members){
      if(m.to?.top&&m.to.net?.direction==='output'){
        if(split.has(m.to.net.id)||pins.has(m.to.net.id))continue;
        const cuts=outputAssignments(p,m.to.net,m.from.top?m.from.net?.name:m.from.expr);
        if(cuts.length){
          for(const a of cuts){dropAssignments.add(a.id);remember(a.expr);}
          continue;
        }
      }
      const sink=m.to?.top?m.from:m.to;
      if(sink&&!sink.top&&sink.instance&&signal(sink)){
        toOpen.add(key(sink));
        remember(sink.expr);
      }
      if(m.net&&netNames.has(m.net))affected.add(m.net);
    }
    const links=p.workbook.sketchLinks||[];
    const incident=id=>blocks.has(id)||external(id)&&pins.has(id.slice(4));
    for(const s of links)if(incident(s.from)||incident(s.to))sketches.add(s.id);
    const sketchCount=links.filter(s=>sketches.has(s.id)).length;
    if(sketchCount)p.workbook.sketchLinks=links.filter(s=>!sketches.has(s.id));
    for(const n of p.nets)if(pins.has(n.id)){
      const usage=A.netUsage(p,n.name);
      if(usage.drivers||usage.sinks)affected.add(n.name);
    }
    const all=Array.from(selection.allEdges||[]);
    for(const e of all){
      if(!e.sketch&&e.members?.some(m=>[m.from,m.to].some(end=>end&&(blocks.has(end.instance)||end.top&&pins.has(end.net?.id)||!end.top&&toOpen.has(key(end))))))hits.add(e.key??e);
    }
    const lineCount=sketchCount+(all.length||edges.length?hits.size:affected.size);
    if(dropAssignments.size){
      p.assigns=p.assigns.filter(a=>!dropAssignments.has(a.id));
      p.orgEdited=true;
    }
    if(toOpen.size){
      p.connections=p.connections.filter(c=>!toOpen.has(c.instance+'::'+c.port));
      p.orgEdited=true;
    }
    for(const id of blocks)W.removeInstanceWithLayout(p,id);
    if(pins.size)A.removeNets(p,[...pins]);
    // Clear the last orphan of an ordinary wire, but do not touch authored
    // expressions, assigns, other loads or top-level ports.
    const retire=[];
    for(const name of affected){
      const n=p.nets.find(n=>n.name===name);
      if(!n||n.direction!=='wire')continue;
      const usage=A.netUsage(p,name);
      if(usage.sinks||usage.drivers>1||usage.driverPins.some(k=>k.kind!=='pin'))continue;
      const plan=A.planRemoveNets(p,[n.id]);
      if(plan.blockers.length||plan.assigns.length||plan.ties.length||plan.connections.some(c=>text(c.expr)!==name))continue;
      retire.push(n.id);
    }
    if(retire.length)A.removeNets(p,retire);
    for(const name of modules){
      const m=p.modules.find(m=>m.name===name);
      if(ownedSource(p,m)&&!p.instances.some(i=>i.module===name))p=W.retireModule(p,m.id).project;
    }
    const names=p.workbook.displayNames;
    if(names){
      for(const id of blocks)if(names.blocks)delete names.blocks[id];
      if(names.nets)for(const id of Object.keys(names.nets))if(!p.nets.some(n=>n.id===id))delete names.nets[id];
      if(names.edges)for(const key of hits)delete names.edges[key];
    }
    const styles=p.workbook.wireStyles;
    if(styles){
      for(const key of hits)delete styles[key];
      for(const n of project.nets)if(styles[n.id]&&!p.nets.some(t=>t.id===n.id))delete styles[n.id];
      if(!Object.keys(styles).length)delete p.workbook.wireStyles;
    }
    return {project:reconcile(W.normalize(p)),id:null,blockCount:blocks.size,lineCount};
  }
  return {add,copy,addFrame,removeFrame,rename,label,renameNet,renameEdge,rtl,top,remove,quick,sketch,connect,reconcile,
    title:setTitle,isImported,drawingTitle,filename,updateSketch,connectMany,wireData,wireEdit,wireBoth,wireReverse};
});
