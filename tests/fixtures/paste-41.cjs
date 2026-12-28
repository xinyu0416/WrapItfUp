// Four public Verilog interface stubs, 41 bindings, 11 links, 13 Top ports.
const C=require('../../src/assembly-core'),P=require('../../src/assembly-parser'),W=require('../../src/workbook');
function fixture(){
 const stages=['ingress','decode_pkt','elastic','egress'];
 const stubs=stages.map(()=>[]),rows=[];
 function bind(i,direction,pin,net,width=1){
   stubs[i].push(direction+' wire '+(width>1?'['+(width-1)+':0] ':'')+pin);
   rows.push(stages[i]+'_inst.'+pin+'\t'+net);
 }
 for(let i=0;i<4;i++){
   bind(i,'input','clk_axi','clk_axi');bind(i,'input','rst_n','rst_n');
 }
 for(let i=0;i<3;i++)for(const term of i===2?['valid','ready','data']:['valid','ready','data','last']){
   const net='path_'+i+'_'+term,w=term==='data'?64:1;
   bind(i,term==='ready'?'input':'output','m_'+term,net,w);
   bind(i+1,term==='ready'?'output':'input','s_'+term,net,w);
 }
 for(const [i,dir,pin,w] of [
   [0,'input','in_valid'],[0,'input','in_data',64],[0,'output','in_ready'],[0,'input','in_last'],
   [1,'input','enable'],[1,'input','mask',8],[2,'output','level',4],[2,'input','threshold',4],
   [3,'output','out_data',64],[3,'output','out_valid'],[3,'input','out_ready']
 ])bind(i,dir,pin,pin,w);
 const rtl=stages.map((name,i)=>'module '+name+' (\n  '+stubs[i].join(',\n  ')+'\n);\nendmodule\n').join('\n');
 const p=C.newProject();
 p.top='stream_top';p.modules=P.parseRtl(rtl).modules;
 p.instances=stages.map(name=>({id:name,module:name,name:name+'_inst',parameters:{}}));
 p.connections=[];p.nets=[];p.assigns=[];p.rtlSources=[];
 return {project:W.normalize(p),rtl,tsv:rows.join('\n')};
}
module.exports=fixture;

