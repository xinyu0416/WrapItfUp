/* Compact projection of the detailed Top layout. Coordinates are view data;
 * group identities, physical sides and ordering remain electrical-independent. */
(function(root){'use strict';
  const width=(s,size=16)=>Array.from(String(s)).reduce((n,c)=>n+size*(c.codePointAt(0)>255?1:.62),0);
  const pitch=32,owner=id=>JSON.stringify(['instance',id]);
  // The position belongs to an electrical source bundle, not to each of
  // its consumers. Allocate before filtering so a hidden branch cannot move
  // the common pad. Mixed-direction interfaces keep their individual pads.
  function attachments(group,edges){
    const slots=new Map();
    for(const e of edges){
      const share=e.a===group&&e.a!==e.b&&e.sourceBundle;
      const key=share||e.key;
      if(!slots.has(key))slots.set(key,[]);
      slots.get(key).push(e.key);
    }
    return [...slots.values()];
  }
  function project(data,state={}){
    const original=data.layout,scale=Math.max(1,Math.min(3,Number(state.compactSpacing)||1));
    const records=new Map(),nodes=original.placed.map(b=>({key:owner(b.instance.id),instanceId:b.instance.id,instance:b.instance,name:b.instance.name,module:b.module.name,shape:b.shape||'box',original:b}));
    const edgeIndex=new Map();for(const e of data.edges)for(const g of new Set([e.a,e.b])){if(!edgeIndex.has(g))edgeIndex.set(g,[]);edgeIndex.get(g).push(e);}
    for(const g of data.groups){
      const refs=g.members.map(m=>original.points[m.key]).filter(Boolean);if(!refs.length)continue;
      const horizontal=['top','bottom'].includes(g.side),axis=horizontal?'x':'y';
      const bundles=(edgeIndex.get(g)||[]).sort((a,b)=>a.key.localeCompare(b.key));
      const peers=attachments(g,bundles);
      records.set(g.key,{g,refs,peers,position:Math.min(...refs.map(p=>p[axis])),size:horizontal?Math.max(width(g.name)+28,(peers.length-1)*pitch+32):peers.length*pitch});
    }
    const sideGroups=(key,side)=>[...records.values()].filter(r=>r.g.owner===key&&r.g.side===side).sort((a,b)=>a.position-b.position||a.g.key.localeCompare(b.g.key));
    const extent=list=>list.reduce((n,r)=>n+r.size,0);
    for(const n of nodes){
      n.sides=Object.fromEntries(['left','right','top','bottom'].map(s=>[s,sideGroups(n.key,s)]));
      const left=Math.max(0,...n.sides.left.map(r=>width(r.g.name))),right=Math.max(0,...n.sides.right.map(r=>width(r.g.name)));
      n.headerOffset=n.sides.top.length?36:0;
      n.width=Math.ceil(Math.max(210,width(n.module,17)+32,width(n.name,12)+32,left+right+64,extent(n.sides.top)+48,extent(n.sides.bottom)+48));
      n.height=Math.max(110,n.headerOffset+82+Math.max(extent(n.sides.left),extent(n.sides.right))+12+(n.sides.bottom.length?24:0));
    }
    const topLeft=sideGroups(JSON.stringify(['top']),'left'),topRight=sideGroups(JSON.stringify(['top']),'right');
    const left=Math.max(24,...topLeft.map(r=>width(r.g.name)+28)),headerBottom=66;
    const maxSide=Math.max(1,...nodes.flatMap(n=>['left','right'].map(s=>n.sides[s].reduce((v,r)=>v+r.peers.length,0))));
    const gapX=Math.round((120+Math.min(8,maxSide)*16)*scale),gapY=Math.round((96+Math.min(6,maxSide)*12)*scale);
    const margin=Math.round((80+Math.min(6,data.edges.length)*8)*scale);
    const startX=left+margin+topLeft.reduce((v,r)=>v+r.peers.length,0)*pitch,startY=headerBottom+margin;
    // Each axis keeps the detailed layout's separation constraints. Empty pin
    // rows and wide corridors disappear; original columns/rows remain aligned.
    function pack(axis,size,gap,start){
      const ordered=nodes.slice().sort((a,b)=>a.original[axis]-b.original[axis]||a.key.localeCompare(b.key));
      for(const n of ordered){
        // A bar facing upwards needs room for both arms of a shared trunk.
        const fanout=n.sides.top.some(r=>r.peers.some(keys=>keys.length>1));
        const lanes=axis!=='y'||!n.sides.top.length?0:fanout?3:1;
        n[axis]=start;
        for(const before of ordered){
          if(before===n)break;
          if(before.original[axis]+before.original[size]<=n.original[axis]+1)n[axis]=Math.max(n[axis],before[axis]+before[size]+gap+lanes*pitch);
        }
      }
    }
    pack('x','width',gapX,startX);pack('y','height',gapY,startY);
    // Preserve explicit edits only in this projection, so changing detail level
    // never converts compact coordinates into full-pin drawing positions.
    for(const n of nodes){const saved=state.compactNodes?.[n.key];if(saved&&Number.isFinite(saved.x)&&Number.isFinite(saved.y)){n.x=Math.max(left+48,saved.x);n.y=Math.max(headerBottom+48,saved.y);}}
    const right=Math.max(left+400,...nodes.map(n=>n.x+n.width+margin),left+extent(topLeft)+extent(topRight)+200);
    const bottom=Math.max(headerBottom+240,...nodes.map(n=>n.y+n.height+margin),startY+Math.max(extent(topLeft),extent(topRight))+margin);
    const boundary={left,right,headerBottom,bottom,lanes:null},ports=[];
    function attach(list,node,side){
      const horizontal=['top','bottom'].includes(side),total=extent(list);
      let cursor=node?(horizontal?node.x+(node.width-total)/2:node.y+node.headerOffset+82):startY;
      for(const r of list){
        const center=horizontal?cursor+r.size/2:cursor+(r.peers.length-1)*pitch/2;
        for(const [i,bundleKeys]of r.peers.entries()){
          const position=center+(i-(r.peers.length-1)/2)*pitch,ref=r.refs[0];
          const x=horizontal?position:node?(side==='left'?node.x:node.x+node.width):(side==='left'?left:right);
          const y=horizontal?(side==='top'?node.y:node.y+node.height):position;
          const endpointKey=r.g.key+'::'+bundleKeys[0];
          const p={...r.g,...ref,x,y,padX:x,instance:ref.instance,owner:r.g.owner,instanceName:r.g.instance,groupCenter:center,key:r.g.key,endpointKey,bundleKeys,bundleKey:bundleKeys[0],physicalSide:side,side:node?side:(side==='left'?'right':'left')};
          // Detailed coordinates carry lane reservations for individual pins.
          // They are not applicable to compact group attachments.
          delete p.trackX;delete p.escapeLength;
          ports.push(p);
        }
        cursor+=r.size;
      }
    }
    for(const n of nodes)for(const side of ['left','right','top','bottom'])attach(n.sides[side],n,side);
    attach(topLeft,null,'left');attach(topRight,null,'right');
    for(const n of nodes){delete n.sides;delete n.original;}
    return {nodes,ports,boundary,width:right+Math.max(24,...topRight.map(r=>width(r.g.name)+28)),height:bottom+24,gapX,gapY};
  }
  const api={project,pitch};root.WIUGroupCompact=api;if(typeof module==='object')module.exports=api;
})(globalThis);
