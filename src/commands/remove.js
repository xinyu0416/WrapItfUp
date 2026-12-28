/* Removal has two distinct scopes: a drawn branch opens just its receiver,
   while deleting an RTL declaration retires every reference to that net. */
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const commands=node?require('./rtl-width'):root.WIUCommands;
  const dep=(name,file)=>root[name]||(node&&require('../'+file));
  const text=x=>String(x??'').trim();
  const segment=k=>String(k).replace(/~/g,'~0').replace(/\//g,'~1');
  const uniq=values=>[...new Set(values||[])];

  // A selection can outlive a filter, a layer switch, a zoom or a repaint.
  // Resolve only keys shared by this scene and the visible drawing.
  function visibleRemoval(scene,selection,visible){
    if(!scene||!selection)return null;
    const keys=new Set((selection.keys||[selection.key]).filter(k=>visible.has(k)));
    if(selection.kind==='frame')return keys.has(selection.key)&&scene.frames?.some(f=>f.id===selection.key)?{frame:selection.key}:null;
    const blocks=scene.nodes.filter(n=>keys.has(n.key)&&!n.group&&n.instanceId).map(n=>n.instanceId);
    const links=scene.edges.filter(e=>keys.has(e.key));
    const sketches=links.filter(e=>e.sketch).map(e=>e.sketch),edges=links.filter(e=>!e.sketch);
    const pins=[...keys].filter(k=>k.startsWith('top:')).map(k=>k.slice(4));
    return blocks.length||links.length||pins.length?{blocks,sketches,edges,pins,allEdges:scene.edges}:null;
  }

  function createRemoval(W,A,{identifier,ownedSource,external,instance}){
    const flow=()=>dep('WIUArchitectureFlow','architecture-flow');
    const memberKey=m=>JSON.stringify([m.from?.key,m.to?.key,m.net,m.span]);
    function check(project,input={}){
      if(project.readOnlyDiagram)throw Error('唯讀圖無法修改接線，請匯入完整的 RTL。');
      if(project.hierarchy)throw Error('請在階層工程的對應模組內編輯。');
      const blocks=uniq(input.blocks),sketches=uniq(input.sketches);
      const nets=uniq(input.nets),pins=uniq(input.pins).map(id=>String(id).replace(/^top:/,''));
      const edges=[],requested=Array.from(input.edges||[]);
      const missing=()=>{throw Error('找不到這條線或接腳，請重新選取。');};
      const one=(items,id)=>{
        const found=(items||[]).filter(x=>x.id===id);
        if(!id||found.length!==1)missing();
        return found[0];
      };
      for(const id of blocks)one(project.instances,id);
      for(const id of nets)one(project.nets,id);
      for(const id of pins)if(one(project.nets,id).direction==='wire')missing();
      for(const e of requested)if(e.sketch)sketches.push(e.sketch);
      for(const id of sketches)one(project.workbook.sketchLinks,id);
      // Never take a caller-supplied endpoint, expression or net as the
      // receiver to clear. Match the branch against current electrical data.
      if(requested.some(e=>!e.sketch)){
        const D=dep('WIUGroupDiagram','group-diagram'),N=dep('WIUNetReview','net-review-r132');
        const model=D.model(project,N.index(project));
        const hidden=new Set(project.workbook.groupDiagram?.hiddenGroups);
        const view=expand=>flow().project(model,project,hidden,'','all',false,expand);
        const drawing=view(false);
        let expanded;
        for(const hit of requested){
          if(hit.sketch)continue;
          let edge=drawing.edges.find(e=>e.key===hit.key);
          if(!edge&&drawing.collapse)edge=(expanded||=view(true)).edges.find(e=>e.key===hit.key);
          if(!edge||!hit.members?.length)missing();
          const ids=new Set(hit.members.map(memberKey));
          const members=edge.members.filter(m=>ids.has(memberKey(m)));
          if(members.length!==hit.members.length)missing();
          edges.push({...edge,members});
        }
      }
      if(!blocks.length&&!nets.length&&!pins.length&&!edges.length&&!sketches.length)missing();
      return {blocks,nets,pins,edges,sketches:uniq(sketches),allEdges:input.allEdges,
        keepDefinitions:input.keepDefinitions===true,layer:input.layer};
    }
    // Array deletions shift later indices. Check stable identities as well
    // as the paths so "instances" never permits a write into a surviving copy.
    function writes(p,plan){
      const paths=new Set(['workbook/sketchLinks']);
      if(plan.blocks.length||plan.nets.length||plan.pins.length||plan.edges.length){
        for(const path of ['orgEdited','connections','assigns','nets','bundleConfig/outputTies',
          'workbook/wireRoutes','workbook/wireLabels','workbook/wireStyles','workbook/displayNames/edges',
          'workbook/displayNames/nets','workbook/graphAutoR99/routes','workbook/graphAutoR99/inputManualRoutes'])
          paths.add(path);
        if(plan.pins.length||plan.nets.length)paths.add('workbook/diagrams/top');
      }
      if(plan.blocks.length){
        paths.add('instances');paths.add('workbook/frames');
        for(const id of plan.blocks){
          for(const field of ['displayNames/blocks','graphPositions','instanceLayouts'])
            paths.add('workbook/'+field+'/'+segment(id));
          const mod=p.modules.find(m=>m.name===instance(p,id).module);
          if(!plan.keepDefinitions&&ownedSource(p,mod)&&!p.instances.some(i=>i.module===mod.name&&!plan.blocks.includes(i.id))){
            paths.add('modules');paths.add('rtlSources');paths.add('companyConfig/sources');
            paths.add('workbook/diagrams/'+segment(mod.id));
          }
        }
        if(p.workbook.graphAutoR99)paths.add('workbook/graphAutoR99');
        if(p.workbook.groupDiagram)for(const field of ['nodes','ports','compactNodes','architecture','bundleLayouts','hiddenGroups','labels'])
          paths.add('workbook/groupDiagram/'+field);
      }
      if(plan.blocks.length||plan.edges.length||plan.pins.length)
        paths.add('workbook/groupDiagram/bundleLayouts');
      return paths;
    }
    function audit(before,after,plan,paths){
      commands.verify(before,after,paths);
      const deleted=new Set(plan.blocks);
      const survivors=before.instances.filter(i=>!deleted.has(i.id));
      const retired=before.modules.filter(m=>!plan.keepDefinitions&&ownedSource(before,m)&&
        before.instances.some(i=>deleted.has(i.id)&&i.module===m.name)&&!survivors.some(i=>i.module===m.name));
      const retained=before.modules.filter(m=>!retired.includes(m));
      const sources=before.rtlSources.filter(f=>!retired.some(m=>ownedSource(before,m)===f));
      const endpoints=new Set([...plan.pins,...plan.nets].map(id=>'top:'+id));
      const sketches=(before.workbook.sketchLinks||[]).filter(s=>!plan.sketches.includes(s.id)&&
        ![s.from,s.to].some(id=>deleted.has(id)||endpoints.has(id)));
      const expected={instances:survivors,modules:retained,rtlSources:sources};
      const actual={instances:after.instances,modules:after.modules,rtlSources:after.rtlSources};
      if(!plan.edges.length&&!plan.pins.length){
        expected.sketchLinks=sketches;actual.sketchLinks=after.workbook.sketchLinks||[];
      }
      // For row arrays, path ownership is not enough. Only the selected
      // declarations, branches, and their electrical dependants can disappear.
      const names=new Set(before.nets.filter(n=>endpoints.has('top:'+n.id)||
        deleted.has(n.nameBinding?.instanceId)).map(n=>n.name));
      const note=expr=>{for(const name of A.identifierSet(expr))names.add(name)};
      for(const c of before.connections)if(deleted.has(c.instance))note(c.expr);
      for(const e of plan.edges)for(const m of e.members){
        names.add(m.net);
        for(const pin of [m.from,m.to])if(pin.top)names.add(pin.net?.name);else note(pin.expr);
      }
      const touches=expr=>[...A.identifierSet(expr)].some(n=>names.has(n));
      const priorIds=new Set(before.nets.map(n=>n.id));
      const independent={
        nets:n=>priorIds.has(n.id)&&!names.has(n.name),
        connections:c=>!deleted.has(c.instance)&&!touches(c.expr),
        assigns:a=>!touches(a.target)&&!touches(a.expr)
      };
      const splitCandidates=new Set(before.nets.filter(n=>names.has(n.name)&&n.direction==='output').map(n=>'arch_'+n.id+'_internal'));
      for(const n of after.nets)if(!priorIds.has(n.id)&&![...splitCandidates].some(key=>n.id.startsWith(key)&&/^_*$/.test(n.id.slice(key.length))))
        throw Error('命令超出允許範圍 / Unexpected command write: nets');
      for(const n of after.nets)if(!priorIds.has(n.id))names.add(n.name);
      for(const [field,independentRow] of Object.entries(independent)){
        expected[field]=before[field].filter(independentRow);
        actual[field]=after[field].filter(independentRow);
      }
      const old=before.workbook.graphAutoR99,current=after.workbook.graphAutoR99;
      if(old&&current){
        expected.auto={active:old.autoSize?.active,manual:old.autoSize?.manual};
        actual.auto={active:current.autoSize?.active,manual:current.autoSize?.manual};
      }
      commands.verify(expected,actual,new Set());
    }

    // A Top output can double as a wire between two children. Disconnecting
    // the external branch must keep that internal path electrically intact.
    function retainInternalWire(p,n){
      const port={...n},name=identifier(p,n.name+'_internal','internal');
      A.renameNet(p,n.id,name);
      p.nets[p.nets.indexOf(n)]=port;
      let id='arch_'+n.id+'_internal';while(p.nets.some(t=>t.id===id))id+='_';
      p.nets.push({id,name,direction:'wire',range:port.range,signed:port.signed,group:port.group});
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
    function execute(project,selection){
      let p=commands.copy(project);
      const blocks=new Set(selection.blocks||[]),sketches=new Set(selection.sketches||[]);
      const pins=new Set(selection.pins);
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
      if(selection.nets.length)A.removeNets(p,selection.nets);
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
        if(!selection.keepDefinitions&&ownedSource(p,m)&&!p.instances.some(i=>i.module===name))p=W.retireModule(p,m.id).project;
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
      return {project:W.normalize(p,project),id:null,blockCount:blocks.size,lineCount};
    }
    function apply(project,input){
      const plan=check(project,input),paths=writes(project,plan);
      // Match the browser's snapshot cleanup when running in a Node session.
      if(node&&project.workbook.graphAutoR99)require('../graph-scene');
      const result=execute(project,plan);
      const p=result.project;
      audit(project,p,plan,paths);
      // On the first removal after RTL import there are no stored anchors.
      // Capture the old origins as part of that edit, never during viewing.
      if(p.instances.length&&(plan.blocks.length||plan.edges.length||plan.pins.length)){
        flow().refreshFixed(p,project,{layer:plan.layer});
        audit(project,p,plan,paths);
      }
      return result;
    }
    return Object.freeze({check,writes,apply});
  }
  commands.visibleRemoval=visibleRemoval;
  commands.createRemoval=createRemoval;
  if(node)module.exports=commands;
})(globalThis);
