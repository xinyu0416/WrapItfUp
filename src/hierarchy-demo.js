/* Four independent byte paths sharing the same structural definitions. */
(function(root){
  'use strict';
  const C=root.WIUCore||require('./assembly-core'),W=root.WIUWorkbook||require('./workbook'),H=root.WIUHierarchy||require('./hierarchy');
  function create(){
    let p=C.newProject();
    p.top='quad_bytes';p.hierarchy={version:1,bodies:[]};
    const port=(name,width=1,direction='input')=>({name,id:'pin_'+name,range:width>1?'['+(width-1)+':0]':'',direction,group:width===2?'Select':'Data'});
    const module=(name,ports,logic='')=>{
      const m={id:'d_'+name,name,ports,parameters:[],issues:[],interfaceOnly:!logic};
      m.source=W.skeleton(m);
      if(logic){
        m.source=m.source.replace('endmodule',logic+'\nendmodule');
        m.filename=m.sourceFilename=name+'.v';p.rtlSources.push({name:m.filename,text:m.source});
      }else p.hierarchy.bodies.push({moduleId:m.id,instances:[],connections:[],nets:[],assigns:[]});
      p.modules.push(m);return m;
    };
    const cmd=()=>[port('normal',2),port('alternate',2),port('mode'),port('index',2,'output')];
    const lane=module('port_path',[port('word_in',32),...cmd().slice(0,3),port('byte_out',8,'output')]);
    const ctrl=module('read_ctrl',cmd()),slot=module('command_slot',cmd());
    const pick=module('byte_pick',[port('word_in',32),port('index',2),port('byte_out',8,'output')],
      '  assign byte_out = word_in[index*8 +: 8];');
    const mux=module('index_mux',[port('a',2),port('b',2),port('sel'),port('y',2,'output')],
      '  assign y = sel ? b : a;');
    const attach=(scope,m,name,names)=>{
      const s=scope===p?p:H.body(p,scope.id);
      const i={id:name,name,module:m.name,parameters:{}};
      s.instances.push(i);
      m.ports.forEach((pin,k)=>s.connections.push({id:name+'_'+pin.name,instance:name,port:pin.name,expr:names[k]}));
      if(s!==p)H.tag(p,s);
    };
    for(let k=0;k<4;k++){
      const nets=lane.ports.map(pin=>port(pin.name+'_'+k,pin.range?Number(pin.range.slice(1).split(':')[0])+1:1,pin.direction));
      p.nets.push(...nets);attach(p,lane,'p'+k,nets.map(n=>n.name));
    }
    H.body(p,lane.id).nets.push(port('index',2,'wire'));
    attach(lane,ctrl,'u_ctrl',['normal','alternate','mode','index']);
    attach(lane,pick,'u_pick',['word_in','index','byte_out']);
    attach(ctrl,slot,'u_slot',['normal','alternate','mode','index']);
    attach(slot,mux,'u_select',['normal','alternate','mode','index']);
    p=W.normalize(p);H.assertTree(p);return p;
  }
  root.WIUHierarchyDemo={create};if(typeof module==='object')module.exports={create};
})(globalThis);
