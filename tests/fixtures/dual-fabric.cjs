// Synthetic dual-fabric SoC. Each AXI and APB link has separate request and
// response groups. Four secondary blocks carry status and interrupts.
'use strict';
const C=require('../../src/assembly-core'),W=require('../../src/workbook');
const axi=[
  ['awaddr',32],['awvalid',1],['wdata',256],['wvalid',1],['bready',1],
  ['araddr',32],['arvalid',1],['rready',1],['awready',1,true],['wready',1,true],
  ['bresp',2,true],['bvalid',1,true],['arready',1,true],['rvalid',1,true],['rdata',256,true]
];
const apb=[
  ['paddr',12],['psel',1],['pwrite',1],['penable',1],['pwdata',32],['prdata',32,true],['pready',1,true]
];
module.exports=function dualFabric(){
  const p=Object.assign(C.newProject(),{
    top:'demo_cluster',nets:[],connections:[],assigns:[],instances:[],modules:[],rtlSources:[]
  });
  const modules={};
  for(const id of 'npu0 npu1 npu2 npu3 noc ddr0 ddr1 apb_xbar irq crg sync0 sync1 sync2 sync3'.split(' ')){
    p.instances.push({name:'u_'+id,id,module:id,parameters:{}});
    modules[id]={name:id,id,ports:[],parameters:[],interfaceOnly:true,placeholder:true};
    p.modules.push(modules[id]);
  }
  function wire(a,b,net,width,group,pinA=net,pinB=net){
    const range=width>1?'['+(width-1)+':0]':'';
    p.nets.push({name:net,id:net,range,signed:false,direction:'wire'});
    for(const [instance,port,direction] of [[a,pinA,'output'],[b,pinB,'input']]){
      modules[instance].ports.push({id:port,name:port,range,direction,group,signed:false});
      p.connections.push({id:'c'+p.connections.length,instance,port,expr:net});
    }
  }
  function bus(a,b,tag,pins){
    for(const [name,width,rev] of pins){
      const net=tag+'_'+name;
      wire(rev?b:a,rev?a:b,net,width,(pins===axi?'Memory ':'Regs ')+tag,
        (rev?'s_':'m_')+net,(rev?'m_':'s_')+net);
    }
  }
  for(let i=0;i<4;i++)bus('npu'+i,'noc','engine'+i,axi);
  for(let i=0;i<2;i++)bus('noc','ddr'+i,'bank'+i,axi);
  bus('noc','irq','irq_b',axi);
  bus('noc','apb_xbar','bridge',axi);
  for(const id of ['npu0','npu1','npu2','npu3','ddr0','ddr1','irq','noc'])bus('apb_xbar',id,'cfg_'+id,apb);
  for(const id of Object.keys(modules))if(id!=='crg'){
    wire('crg',id,'clk_'+id,1,'Clock');
    wire('crg',id,'rst_'+id,1,'Reset');
  }
  for(let i=0;i<4;i++){
    wire('npu'+i,'sync'+i,'err'+i,1,'Interrupt '+i);
    wire('sync'+i,'irq','done'+i,1,'Interrupt '+i);
    wire('sync'+i,'irq','busy'+i,1,'Control '+i);
    if(i<3)wire('irq','sync'+i,'clear'+i,1,'Global '+i);
  }
  return W.normalize(p);
};
