/* Physical RTL rename. Scan unpreprocessed text so inactive branches are
 * covered too. Only splice the exact name tokens, never regenerate a body. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.WIURtlRenameRefs=api;
})(globalThis,function(){
  'use strict';
  const simple=/^[A-Za-z_][\w$]*$/, ident=s=>s&&(simple.test(s)||s[0]==='\\');
  const plain=s=>s?.[0]==='\\'?s.slice(1):s;
  const moduleWords=new Set(['module','macromodule']);
  const lifetime=new Set(['automatic','static']);
  const directive=new Set(['`ifdef','`ifndef','`elsif','`undef','`default_nettype']);
  const flags=new Set(['`else','`endif','`celldefine','`endcelldefine','`resetall','`undefineall']);
  const condition=new Set(['`ifdef','`ifndef','`elsif','`else','`endif']);
  const blockLabel=new Set(['begin','fork','end','join','join_any','join_none','endfunction','endtask']);
  const expressionOp=new Set(['or','and','iff','with','throughout','intersect','within','implies','until','until_with']);

  function lex(text,fail){
    const words=[],offsets=[];
    const token=/\s+|\/\/[^\r\n]*|\/\*|"|\\\S+|``|`?[A-Za-z_$][\w$]*|./gy;
    let m;
    while((m=token.exec(text))){
      const v=m[0];
      if(/^\s|^\/\//.test(v))continue;
      if(v==='/*'){
        const end=text.indexOf('*/',token.lastIndex);
        if(end<0)fail('區塊註解缺少結尾',m.index);
        token.lastIndex=end+2;
        continue;
      }
      if(v==='"'){
        let end=token.lastIndex;
        while(end<text.length&&text[end]!=='"')end+=text[end]==='\\'?2:1;
        if(end>=text.length)fail('字串缺少結尾',m.index);
        token.lastIndex=end+1;
      }
      words.push(v==='"'?text.slice(m.index,token.lastIndex):v);
      offsets.push(m.index);
    }
    return {words,offsets};
  }

  // Keep the original relative directory spelling. Only a matching file
  // leaf is renamed, using the same relative-first order as WIUDefines.
  function includePath(path,options){
    const {oldFile,newFile,filename='',filenames}=options;
    if(!oldFile||!newFile||oldFile===newFile)return path;
    function normalize(name){
      const parts=[];
      for(const s of name.split('/')){
        if(s==='..'){if(!parts.length)return null;parts.pop();}
        else if(s&&s!=='.')parts.push(s);
      }
      return parts.join('/');
    }
    const relative=normalize(filename.slice(0,filename.lastIndexOf('/')+1)+path);
    const target=relative===oldFile||filenames?.has(relative)?relative:normalize(path);
    return target===oldFile?path.slice(0,path.lastIndexOf('/')+1)+newFile.split('/').pop():path;
  }

  function rewrite(text,oldName,newName,options={}){
    const fail=(reason,offset)=>{
      const where=(options.filename||'RTL')+(offset==null?'':' 第 '+text.slice(0,offset).split(/\r\n?|\n/).length+' 行');
      throw Error(where+' 無法改名。'+reason+'。請先核對來源後重試。');
    };
    if(!simple.test(oldName)||!simple.test(newName))fail('請使用合法的 module 名稱');
    if(oldName===newName||(!text.includes(oldName)&&!text.includes(newName)&&!text.includes('`')))
      return {text,declarations:0,references:0};
    const {words:w,offsets}=lex(text,fail),parts=[];
    let declarations=0,references=0,last=0,owner='',macroEnd=0;
    const put=(i,s)=>{
      parts.push(text.slice(last,offsets[i]),s);
      last=offsets[i]+w[i].length;
    };
    const rename=i=>put(i,w[i][0]==='\\'?'\\'+newName:newName);
    const uncertain=i=>fail('巨集可能產生 '+oldName+' 的宣告或引用，請先將相關模組名稱寫成明確的識別字',offsets[i]);
    function skip(i,open,close){
      let depth=0;
      for(let j=i;j<w.length;j++){
        if(w[j]===open)depth++;
        if(w[j]===close&&--depth===0)return j+1;
      }
      fail('括號不完整，無法辨識實例',offsets[i]);
    }
    function lineEnd(start){
      const eol=/\r\n?|\n/g;
      eol.lastIndex=start;
      let end;
      while((end=eol.exec(text)))if(text[end.index-1]!=='\\')return end.index;
      return text.length;
    }
    for(let i=0;i<w.length;i++){
      const word=w[i],name=plain(word);
      if(i<macroEnd){
        if(name===oldName)uncertain(i);
        continue;
      }
      if(directive.has(word)){i++;continue;}
      if(flags.has(word))continue;
      if(word==='`define'||word==='`timescale'){
        const end=lineEnd(offsets[i]);
        const first=i+2; // macro name is a separate namespace
        while(offsets[i+1]<end){
          i++;
          if(i>=first&&(plain(w[i])===oldName||w[i]==='``'))uncertain(i);
        }
        continue;
      }
      if(word==='`include'){
        if(w[i+1]?.[0]==='"'){
          const path=w[++i].slice(1,-1),next=includePath(path,options);
          if(path!==next)put(i,'"'+next+'"');
        }else if(options.oldFile&&options.oldFile!==options.newFile)uncertain(i);
        continue;
      }
      if(moduleWords.has(word)){
        if(lifetime.has(w[i+1]))i++;
        if(!ident(w[i+1]))uncertain(i);
        owner=plain(w[++i]);
        if(owner===newName)fail('已有同名 module '+newName+'，請選用其他名稱',offsets[i]);
        if(owner===oldName){
          if(++declarations>1)fail(oldName+' 有多份實體宣告，請先確認條件編譯版本',offsets[i]);
          rename(i);
        }
        continue;
      }
      if(word==='endmodule'){
        if(w[i+1]===':'){
          const label=plain(w[i+2]);
          if(owner!==label&&(owner===oldName||label===oldName))fail('endmodule 標籤與 module 宣告不一致',offsets[i]);
          if(owner===oldName)rename(i+2);
          i+=2;
        }
        owner='';
        continue;
      }
      const macro=word[0]==='`';
      if(!macro&&name!==oldName)continue;
      if(macro&&w[i+1]==='('){
        macroEnd=skip(i+1,'(',')');
        if(w[macroEnd]==='#'||(ident(w[macroEnd])&&['(','['].includes(w[macroEnd+1])))uncertain(i);
        continue;
      }
      if(word==='``'||w[i+1]==='``')uncertain(i);
      const prev=w[i-1];
      if(prev==='bind'&&!macro)fail('bind 的目標 '+oldName+' 可能是模組或實例，請先核對引用',offsets[i]);
      // Member selections, return types, and calls are not module types.
      if(prev==='.'||prev==='@'||prev==='#'||prev==='function'||prev==='task'||
         (lifetime.has(prev)&&w[i-2]==='function')||
         (prev===':'&&(w[i-2]===':'||blockLabel.has(w[i-2]))))continue;
      let j=i+1;
      if(w[j]==='#'){
        if(w[j+1]!=='(')uncertain(i);
        j=skip(j+1,'(',')');
      }
      // A conditional split between the type and the instance can leave
      // a bare type on one branch. Do not mistake it for a port or net.
      for(let k=j;!macro&&condition.has(w[k]);){
        k+=directive.has(w[k])?2:1;
        if(w[k]==='#'||(ident(w[k])&&(w[k+1]==='('||w[k+1]==='[')))
          fail('條件編譯分隔了 '+oldName+' 與實例，請在各分支寫出完整實例',offsets[i]);
        if(ident(w[k]))k++;
      }
      if(!macro&&w[j]?.[0]==='`'&&!flags.has(w[j])&&!directive.has(w[j]))uncertain(i);
      if(expressionOp.has(w[j])||!ident(w[j++]))continue;
      while(w[j]==='[')j=skip(j,'[',']');
      if(w[j]!=='(')continue;
      if(macro)uncertain(i);
      rename(i);
      references++;
    }
    parts.push(text.slice(last));
    return {text:parts.join(''),declarations,references};
  }
  return {rewrite};
});
