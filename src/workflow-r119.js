/* Data-only plans. Every apply is performed by the existing project history. */
(function(root,factory){const api=factory(root);root.WIUWorkflowR119=api;if(typeof module==='object')module.exports=api;})(globalThis,function(root){
'use strict';
const dep=(key,file)=>root[key]||(typeof require==='function'?require('./'+file):null);
const C=()=>dep('WIUCore','assembly-core.js'),A=()=>dep('WIUActions','assembly-actions.js'),I=()=>dep('WIUImportReview','import-review-r118.js');
const clone=x=>JSON.parse(JSON.stringify(x));
// Only propose declarations for whole identifiers. Existing symbols, selects,
// expressions and unresolved ranges must never turn into guessed declarations.
function declarations(project){
 const view=C().projectView(project),params=Array.isArray(view.parameters)?view.parameters:Object.entries(view.parameters||{}).map(([name,value])=>({name,value})),
  top=C().resolveParameters({parameters:params},{}).context,
  reserved=new Set([...view.nets,...params,...view.instances].map(n=>n.name)),
  ids=new Set(view.nets.map(n=>n.id)),instances=new Map(view.instances.map(i=>[i.id,i])),modules=new Map(view.modules.map(m=>[m.name,m])),resolved=new Map();
 let seq=0;
 function range(pin){
  const inst=instances.get(pin.instance),mod=modules.get(inst?.module),port=mod?.ports.find(p=>p.name===pin.port);
  if(!port)throw Error('找不到接腳 '+pin.port);
  if(!resolved.has(inst.id))resolved.set(inst.id,C().resolveParameters(mod,inst.parameters||{},top));
  const ctx=resolved.get(inst.id);
  if(ctx.errors.length)throw Error(ctx.errors.map(e=>e.message).join('；'));
  const r=C().parseRange(port.range,ctx.context);
  return r.width===1?'':'['+r.msb+':'+r.lsb+']';
 }
 function make(name,pins,direction='wire'){
  const ranges=new Set(pins.map(range));
  if(ranges.size!==1)throw Error(name+' 的接腳位元範圍不一致，請先宣告正確範圍再接線。');
  if(new Set(pins.map(p=>!!p.signed)).size>1)throw Error(name+' 的 signed 屬性不一致，請先宣告線名。');
  let id;do{id='r166_net_'+(++seq);}while(ids.has(id));ids.add(id);
  return {id,name,direction,range:[...ranges][0],signed:!!pins[0].signed,group:'',comment:''};
 }
 return {top,make,isNew:name=>C().validName(name)&&!reserved.has(name)};
}
function newWire(project,name,row){
 if(!C().validName(name)||project.nets.some(n=>n.name===name))return null;
 const d=declarations(project);
 if(!d.isNew(name))return null;
 const direction=row.port.direction==='input'&&!A().netUsage(project,name).drivers?'input':row.port.direction==='inout'?'inout':'wire';
 return d.make(name,[{instance:row.instance,port:row.port.name,signed:row.port.signed}],direction);
}
// One insertion, deletion, substitution, change of case, or adjacent transpose.
function similarName(nets,name){
 const a=name.toLowerCase();
 return nets.find(n=>{
  const b=n.name.toLowerCase();
  if(Math.abs(a.length-b.length)>1)return false;
  let i=0;while(i<a.length&&a[i]===b[i])i++;
  if(a.length===b.length)return a.slice(i+1)===b.slice(i+1)||(a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
  return a.length>b.length?a.slice(i+1)===b.slice(i):a.slice(i)===b.slice(i+1);
 })?.name;
}
// Present validation results in the selected language. Keep the core issue
// codes, names, owners and bit numbers intact for export and verification.
function wiringMessage(issue,en=root.document?.documentElement?.lang==='en'){
 const t=(zh,english)=>en?english:zh,s=String(issue.message||issue),code=issue.code||'';
 let m;
 if((m=s.match(/^(.+) has undriven bits required by (.+) \(starting at bit (-?\d+)\)$/))){
   const [,net,pin,bit]=m;
   return t(net+' 的 bit '+bit+' 起缺少驅動端, '+pin+' 需要此訊號. 若由外部提供請改為 Top input, 否則請接子模組輸出或 assign.',net+' is undriven from bit '+bit+' for '+pin+'. Use Top input for an external source, or connect a module output or assign.');
 }
 if((m=s.match(/^(.+) 的驅動端為 (.+) 與 (.+?)(?:。.*)?$/))){
   const [,n,a,b]=m,tri=code==='BIDIRECTIONAL_DRIVERS';
   if(tri)return t(n+' 同時由 '+a+' 和 '+b+' 驅動. 請確認三態控制.',n+' has drivers '+a+' and '+b+'. Verify tri-state control.');
   const top=[a,b].some(owner=>owner.startsWith('top.'));
   return t(n+' 有兩個驅動端 '+a+' 和 '+b+'. '+(top?'若由內部驅動, 請將宣告改為內部 wire.':'請移除重複的輸出或改用不同線名.'),n+' has two drivers, '+a+' and '+b+'. '+(top?'Choose internal wire if driven internally.':'Remove the duplicate output or use a different net.'));
 }
 if((m=s.match(/^(.+)：目前 (.+) 為 (\d+) bits；預期 (\d+) bits（(.+)）$/))){
   const [,pin,signal,actual,width]=m;
   return t(pin+' 需要 '+width+' bit, '+signal+' 是 '+actual+' bit. 請修正宣告位寬或指定切片.',pin+' expects '+width+' bits but '+signal+' has '+actual+'. Correct the declaration or select a slice.');
 }
 if((m=s.match(/^(.+) must drive a net, slice, or net concatenation$/)))
   return t(m[1]+' 是輸出, 請指定線名、切片或串接, 不可接常數或邏輯運算.',m[1]+' is an output. Connect a net, slice or concatenation instead of a constant or logic expression.');
 if((m=s.match(/^(.+) is intentionally open;/)))return t(m[1]+' 已設為 NC, 請確認可以浮接.',m[1]+' is set to NC. Verify the floating input is intentional.');
 if((m=s.match(/^Internal net (.+) has no sinks$/)))return t('內部線 '+m[1]+' 暫無負載, 請接到輸入或設為 Top output.','Internal wire '+m[1]+' has no loads. Connect an input or declare a Top output.');
 if((m=s.match(/^Unused (\w+) (.+)$/)))return t('未使用 '+m[1]+' '+m[2]+', 請確認是否需要保留.',s+'. Check whether to keep it.');
 if(code==='UNCONFIGURED_PIN')return t('請指定接線、固定值或刻意不接 NC.','Choose a net, constant or explicit NC.');
 if(code==='UNSIZED_CONSTANT')return t('常數未指定寬度, 請明確標示位寬.',"Give the constant an explicit width, such as 1'b0.");
 if((m=s.match(/^(.+?) is (\d+) bits; expression is (\d+) bits$/)))return t(m[1]+' 需要 '+m[2]+' bit, 運算式是 '+m[3]+' bit. 請修正右側運算式.',s+'. Correct the right hand expression.');
 const owner=/^([^\s:]+): (.+)$/.exec(s);
 const prefix=owner?owner[1]+' · ':'',detail=owner?owner[2]:s;
 if((m=detail.match(/^找不到線名 (.+)$/)))return prefix+t('找不到線名 '+m[1]+', 請先宣告線名或修正拼字.','Unknown net '+m[1]+'. Declare the net first or correct its spelling.');
 if((m=detail.match(/^(.+) selection is outside (.+)$/)))return prefix+t(m[1]+' 的切片超出 '+m[2]+'. 請縮小範圍.',detail+'. Select bits inside the declared range.');
 if((m=detail.match(/^(.+) part-select direction is reversed$/)))return prefix+t(m[1]+' 切片方向相反. 請依宣告的方向選取位元.',detail+'. Match the declared bit order.');
 if((m=detail.match(/Unresolved parameter (\w+)/)))return prefix+t('無法解析參數 '+m[1]+', 請先指定參數值.','Unresolved parameter '+m[1]+'. Set its value first.');
 if((m=detail.match(/^(.+) 的 (signed 屬性|接腳位元範圍)不一致/)))return prefix+t(detail,m[1]+' has different '+(m[2].startsWith('signed')?'signedness':'bit ranges')+' across pins. Declare the correct range or use separate nets.');
 if((m=detail.match(/^(?:Expected|Unexpected token|Unsupported expression near) “(.+)”/)))return prefix+t((detail.startsWith('Expected')?'缺少 ':'請檢查 ')+'「'+m[1]+'」, 請修正括號或運算式語法.',detail+'. Check syntax and matching brackets.');
 if((m=detail.match(/^Invalid digits in literal (.+)$/)))return prefix+t('常數 '+m[1]+' 的數字與進位不符, 請修正常數.',detail+'. Check the radix and digits.');
 if(code==='PORT_RANGE'||code==='NET_RANGE'||code==='PARAMETER_VALUE'||code==='PASTE_RANGE')
   return prefix+t('無法解析位寬, 請檢查參數與位元範圍, 例如 [7:0].','Cannot resolve the width. Check parameters and packed ranges, e.g. [7:0].');
 if(code==='CONNECTION_EXPRESSION'||code==='ASSIGN_EXPRESSION'||code==='PASTE_EXPRESSION')
   return prefix+t('連線運算式無法解析, 請檢查線名、常數位寬、括號與切片.','Cannot parse the expression. Check names, constant widths, brackets and slices.');
 return null;
}

// Parse against the exact declarations that the pending change will use.
function connectionInfo(project,expr,nets=project.nets,top=declarations(project).top){
 return C().expressionInfo(C().expandDefines(expr,project),nets,top);
}
function pastedConnections(project,text,{create=false,directions=new Map(),en=root.document?.documentElement?.lang==='en'}={}){
 const t=(zh,english)=>en?english:zh;
 const pins=I().pinMap(project),byName=new Map(),seen=new Map(),changes=[],rows=[],errors=[];
 const pinIds=new Map(A().pinRows(project).map(pin=>[pin.key,pin.port.id]));
 for(const p of pins.values()){
  const name=p.instanceName+'.'+p.port;
  byName.set(name,byName.has(name)?null:p);
 }
 const d=declarations(project),top=d.top,pending=new Map(),valid=[],nets=[],proposals=[],updates=[];
 let formatErrors=0;
 // Parallel edits arrive as locked endpoints. Only pasted text is resolved by name.
 const input=Array.isArray(text)?text:String(text).replace(/^\uFEFF/,'').split(/\r?\n/);
 input.forEach((entry,index)=>{
  const lock=Array.isArray(text)?entry.pin:null;
  if(!lock&&!entry.trim())return;
  const cols=lock?[lock.instanceName+'.'+lock.port,entry.raw]:
   entry.includes('\t')?entry.split('\t'):entry.trim().split(/\s+(.+)/s).slice(0,2);
  if(!lock&&!rows.length&&cols.length===2&&/^(instance\.?pin|pin|接腳)$/i.test(cols[0].trim()))return;
  const name=cols[0].trim(),raw=cols.length>2?cols.slice(1).join('\t'):String(cols[1]??'').trim();
  const pin=lock?pins.get(lock.instance+'::'+lock.port):byName.get(name);
  const row={line:index+1,name,raw,errors:[],source:'',destination:name};rows.push(row);
  if(cols.length!==2||/[\r\n\t]/.test(raw)){
   row.errors.push(cols.length>2?t('超過兩欄, 請移除多餘欄位.','Extra columns. Keep only block.pin and expression.'):
     t('請用 Tab 分隔方塊.接腳和連線.','Separate block.pin and connection with a tab.'));
   formatErrors++;return;
  }
  if(!pin){row.errors.push(t('找不到唯一接腳 '+name+', 請核對方塊及接腳名稱.','Unknown or ambiguous pin '+name+'. Check block and pin names.'));return;}
  const key=pin.instance+'::'+pin.port;
  row.key=key;row.portId=pinIds.get(key);
  if(lock?.portId!==undefined&&lock.portId!==row.portId){row.errors.push(t('接腳已變更, 請重新選取.','Pin changed. Select it again.'));return;}
  if(seen.has(key)){
   const message=t('重複目標 '+name+', 請刪除重複列或修改接腳.','Duplicate target '+name+'. Remove the duplicate or change the pin.');
   row.errors.push(message);
   const first=seen.get(key);if(!first.errors.includes(message))first.errors.push(message);
   return;
  }
  seen.set(key,row);
  if(!raw){row.errors.push(t('請填線名、NC 或 UNSET, 不可留空.','Enter a net, NC or UNSET. A blank is ambiguous.'));return;}
  const expr=/^(NC|"")$/i.test(raw)?'':/^UNSET$/i.test(raw)?null:raw;
  valid.push({row,pin,expr});
  if(create&&d.isNew(expr)){
   if(!pending.has(expr))pending.set(expr,[]);
   pending.get(expr).push({pin,row});
  }
 });
 const legal=new Set(['input','output','inout','wire']);
 for(const [name,refs] of pending){
  const entries=refs.filter(e=>!e.row.errors.length);if(!entries.length)continue;
  const members=entries.map(e=>e.pin),types=new Set(members.map(p=>p.direction));
  const inferred=types.has('inout')?'inout':types.size===1?members[0].direction:'wire';
  const direction=directions.get(name)||inferred;
  if(!legal.has(direction)){for(const {row} of entries)row.errors.push(t('請選擇有效宣告方向.','Choose a valid declaration.'));continue;}
  try{
   const net=d.make(name,members,direction);
   nets.push(net);proposals.push({net,count:entries.length,similar:similarName(project.nets,name),inferred});
  }catch(e){for(const {row} of entries)row.errors.push(wiringMessage({code:'PASTE_RANGE',message:e.message},en));}
 }
 const touched=new Map(),affected=new Set(),references=new Map();
 const netsByName=new Map([...project.nets,...nets].map(n=>[n.name,{...n}]));
 function track(name,row){
  affected.add(name);if(!references.has(name))references.set(name,new Set());
  references.get(name).add(row);
 }
 for(const {row,pin,expr} of valid){
  if(row.errors.length)continue;
  if(expr)try{
    const info=connectionInfo(project,expr,netsByName,top);
    for(const name of new Set(info.refs.map(r=>r.name))){touched.set(name,(touched.get(name)||0)+1);track(name,row);}
  }catch(e){row.errors.push(create?wiringMessage({code:'PASTE_EXPRESSION',message:e.message},en):e.message);continue;}
  if(create&&pin.expr&&pin.expr!==expr)for(const name of A().identifierSet(pin.expr))track(name,row);
  const name=row.name;row.previous=pin.expr;row.replaces=pin.expr!=null&&pin.expr!==expr;
  row.source=pin.direction==='output'?name:(expr===null?t('未設定','Unset'):expr===''?'NC':expr);row.destination=pin.direction==='output'?(expr||'NC'):name;row.direction=pin.direction;
  changes.push({instance:pin.instance,port:pin.port,portId:row.portId,expr});
 }
 if(formatErrors)errors.push(t(formatErrors+' 列格式不完整, 請用 Tab 分隔 instance.pin 與連線.',formatErrors+' malformed rows. Use a tab between instance.pin and connection.'));
 const command=dep('WIUCommands','commands/connection').connection;
 const build=()=>command.apply(project,changes,{nets,updates}).project;
 let trial=build();
 const issueKey=x=>x.code+'|'+JSON.stringify(x.ref)+'|'+x.message,existing=new Set(C().validate(project).filter(x=>x.severity==='error').map(issueKey));
 let checks=C().validate(trial);
 const touchedIds=new Set();
 if(create){
  // Re-evaluate the whole candidate including assignments, old connections and
  // untouched pins. A partially driven bus must not gain another driver.
  const problems=new Map();
  for(const issue of checks)if(issue.ref?.type==='net'&&issue.severity==='error'&&['UNDRIVEN_NET','MULTIPLE_DRIVERS'].includes(issue.code))problems.set(issue.ref.id,issue);
  const existingProposals=[];
  for(const old of project.nets){
    if(!affected.has(old.name))continue;
    touchedIds.add(old.id);
    const issue=problems.get(old.id);
    if(!issue&&!directions.has(old.name))continue;
    const net=netsByName.get(old.name),usage=A().netUsage(trial,old.name);
    // Suggest changing an existing internal declaration only when the user
    // actually pasted a load, never when simply disconnecting the last source.
    const external=issue?.code==='UNDRIVEN_NET'&&old.direction==='wire'&&touched.has(old.name)&&!usage.drivers;
    const inferred=external?'input':old.direction,direction=directions.get(old.name)||inferred;
    if(!legal.has(direction)){
     const message=old.name+' · '+t('請選擇有效宣告方向.','Choose a valid declaration.');
     errors.push(message);for(const row of references.get(old.name)||[])row.errors.push(message);continue;
    }
    net.direction=direction;
    const proposal={net,count:usage.driverPins.length+usage.sinkPins.length,previous:old.direction,inferred,external};
    existingProposals.push(proposal);
    if(direction!==old.direction)updates.push({id:old.id,name:old.name,from:old.direction,direction});
  }
  proposals.unshift(...existingProposals);
  if(updates.length){trial=build();checks=C().validate(trial);}
 }
 const targets=new Map(valid.map(({row,pin})=>[pin.instance+'::'+pin.port,row]));
 const netNames=new Map(trial.nets.map(n=>[n.id,n.name]));
 const bindings=new Map(trial.connections.map(c=>[c.id,targets.get(c.instance+'::'+c.port)]));
 const declarationsById=new Map(proposals.map(p=>[p.net.id,p]));
 for(const issue of checks){
  if(issue.severity!=='error'||issue.code==='UNCONFIGURED_PIN')continue;
  const row=issue.ref?.type==='connection'?bindings.get(issue.ref.id):null;
  const net=issue.ref?.type==='net'&&declarationsById.get(issue.ref.id);
  if(existing.has(issueKey(issue))&&!(create&&(row||issue.ref?.type==='net'&&touchedIds.has(issue.ref.id))))continue;
  const message=create?wiringMessage(issue,en)||t('請檢查本次修改的宣告與接線, 再重新預覽.','Check modified declarations and connections, then preview again.')+' ('+issue.code+')':issue.message;
  if(row)row.errors.push(message);
  else {
   if(!net||!net.error)errors.push(message);
   if(net&&!net.error)net.error=message;
   if(issue.ref?.type==='net'){
    const refs=references.get(netNames.get(issue.ref.id))||[];
    for(const target of refs){
     if(issue.code==='UNDRIVEN_NET'&&!issue.message.includes('required by '+target.name+' '))continue;
     if(issue.code==='MULTIPLE_DRIVERS'&&target.direction==='input')continue;
     if(!target.errors.includes(message))target.errors.push(message);
    }
   }
  }
 }
 const bad=rows.filter(r=>r.errors.length);if(bad.length&&!errors.length)errors.unshift(t(bad.length+' 列待修正, 請直接修改紅色列後重新檢查.',bad.length+' rows need correction. Edit the highlighted rows and recheck.'));
 return {changes,rows,nets,updates,proposals,errors:[...new Set(errors)],project:errors.length?project:trial};
}

function slices(project,keys,{name,start=0,direction='up',reverse=false}={}){
 if(!C().validName(name)||!Number.isSafeInteger(start)||start<0)throw Error('Bus 名稱與起始 bit 必須有效。');
 const map=I().pinMap(project),rows=keys.map(k=>map.get(k));if(!rows.length||rows.some(x=>!x))throw Error('接腳已變更，請重新選取。');
 if(reverse)rows.reverse();let cursor=start;const ranges=[],changes=[];
 for(const row of rows){if(row.error||!Number.isSafeInteger(row.width)||row.width<1)throw Error(row.instanceName+'.'+row.port+' 的位寬無法解析。');
  const lo=direction==='down'?cursor-row.width+1:cursor,hi=direction==='down'?cursor:cursor+row.width-1;if(lo<0)throw Error('分配到負 bit；請提高起始 bit。');cursor+=direction==='down'?-row.width:row.width;
  ranges.push({lo,hi,label:row.instanceName+'.'+row.port});changes.push({instance:row.instance,port:row.port,expr:name+'['+hi+(hi===lo?'':':'+lo)+']'});
 }
 const existing=project.nets.find(n=>n.name===name),max=Math.max(...ranges.map(r=>r.hi));
 if(existing){const params=C().resolveParameters({parameters:C().projectView(project).parameters||[]},{});const r=C().parseRange(C().expandDefines(existing.range,project),params.context);const min=Math.min(r.msb??0,r.lsb??0),upper=Math.max(r.msb??0,r.lsb??0);if(ranges.some(x=>x.lo<min||x.hi>upper))throw Error('切片超出 '+name+(existing.range||'（純量）')+' 的宣告範圍。');}
 const nets=existing?[]:[{id:'r119_bus_'+Date.now(),name,range:'['+max+':0]',direction:'wire',signed:false,group:'',comment:''}];
 return {changes,nets,ranges};
}
function netCandidates(project,key){
 const row=I().pinMap(project).get(key);if(!row)return [];
 return project.nets.map(n=>{const candidate=clone(project);A().applyConnections(candidate,[{instance:row.instance,port:row.port,expr:n.name}]);
  const connection=candidate.connections.find(c=>c.instance===row.instance&&c.port===row.port),errors=C().validate(candidate).filter(e=>e.severity==='error'&&((e.ref?.type==='connection'&&e.ref.id===connection?.id)||(e.ref?.type==='net'&&e.ref.id===n.id)));
  const drivers=[...(n.direction==='input'?['Top input']:[]),...[...I().pinMap(project).values()].filter(p=>p.direction==='output'&&p.expr===n.name&&p.instance+'::'+p.port!==key).map(p=>p.instanceName+'.'+p.port)];
  return {name:n.name,range:n.range||'1 bit',direction:n.direction,drivers,errors:errors.map(e=>wiringMessage(e)||e.message)};
 });
}
function groupPairs(project,sourceKeys,targetId,stripPrefix=''){
 const pins=[...I().pinMap(project).values()],source=sourceKeys.map(k=>pins.find(p=>p.instance+'::'+p.port===k)).filter(Boolean),targets=pins.filter(p=>p.instance===targetId),used=new Set(),pairs=[],skipped=[];
 const normalize=name=>stripPrefix&&name.startsWith(stripPrefix)?name.slice(stripPrefix.length):name;
 for(const a of source){const matches=targets.filter(b=>b.instance!==a.instance&&normalize(a.port)===normalize(b.port));
  if(matches.length!==1){skipped.push({name:a.instanceName+'.'+a.port,reason:matches.length?'同名目標不唯一':'沒有同名目標'});continue;}const b=matches[0],key=b.instance+'::'+b.port;
  if(used.has(key)){skipped.push({name:a.instanceName+'.'+a.port,reason:'目標已被其他成員配對'});continue;}
  if(a.error||b.error||a.width!==b.width||!['input/output','output/input'].includes(a.direction+'/'+b.direction)){skipped.push({name:a.instanceName+'.'+a.port,reason:'方向或位寬不相容'});continue;}
  if(a.expr!=null||b.expr!=null){skipped.push({name:a.instanceName+'.'+a.port,reason:'已有設定，請個別核對後再配對'});continue;}
  used.add(key);pairs.push({source:a,target:b});
 }
 return {pairs,skipped};
}
function dirtyField(field){return !!(field&&field.isConnected&&typeof field.value==='string'&&field.value!==field.defaultValue);}
function namedParameters(project,instances,values){const p=clone(project);for(const i of instances){const row=p.instances.find(x=>x.id===i.id);if(!row)throw Error('找不到 instance '+i.name);row.parameters=Object.fromEntries(Object.entries(values[i.id]||{}).filter(([,v])=>String(v).trim()).map(([k,v])=>[k,String(v).trim()]));const params=C().instanceParameterRows(p,row);if(params.some(x=>x.error))throw Error(row.name+'：'+params.filter(x=>x.error).map(x=>x.error).join('；'));}const ids=new Set(instances.map(i=>i.id));const bad=[...I().pinMap(p).values()].filter(row=>ids.has(row.instance)&&row.error);if(bad.length)throw Error(bad.map(row=>row.instanceName+'.'+row.port+'：'+row.error).join('；'));return p;}
function saveProfile(project,name){name=String(name).trim();if(!name)throw Error('請輸入組態名稱。');const p=clone(project),D=dep('WIUDefines','assembly-defines.js');p.workbook=p.workbook||{};const profiles=p.workbook.defineProfiles||p.bundleConfig?.profiles||[];if(profiles.some(x=>x.name===name))throw Error('組態名稱已存在。');p.workbook.defineProfiles=[...profiles,{name,defineConfig:D.normalize(p.defineConfig)}];return p;}
function executionFiles(project){const K=dep('WIUCompany','assembly-company.js'),plan=K.scriptPlan(project),list=[{path:plan.filename,text:K.script(project),description:'公司 C-shell 執行腳本；從解壓目錄執行 csh '+plan.filename+'。'}];try{const config=K.files(project).find(f=>f.path==='delivery-config.json');if(!config)throw Error('工作包未提供設定檔');list.push({...config,description:'與工作包相同的完整設定檔，含 inputs 與驗證設定。'});}catch(e){list.push({path:'execution-plan.preview.json',text:JSON.stringify(plan,null,2)+'\n',description:'設定草稿，尚非可執行的 delivery-config.json。工作包仍待修正：'+e.message});}return list;}
return {wiringMessage,pastedConnections,connectionInfo,newWire,similarName,slices,netCandidates,groupPairs,dirtyField,namedParameters,saveProfile,executionFiles};
});
