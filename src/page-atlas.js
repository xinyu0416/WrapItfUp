/* A Visio sheet belongs to a path. Its page-level links are *not* part
   of the reusable per-definition geometry. */
(function(root){
 'use strict';
 const H=root.WIUHierarchy||require('./hierarchy'),G=root.WIUTopScene||require('./graph-scene');
 const D=root.WIUDiagramScene||require('./diagram-scene');
 const quote=x=>'"'+String(x).replace(/[\x00-\x1f\u2028\u2029]/g,' ').replace(/"/g,'""')+'"';
 const safe=x=>String(x).replace(/[^a-zA-Z0-9_]/g,'_').slice(0,22)||'module';
 function plan(p){
  H.assertTree(p);
  const pages=[],ids=new Map();
  function visit(scope,path,names,parent,definition,inst){
   if(pages.length>=512)throw Error('超過 512 頁, 請縮小工程後再匯出. 未建立不完整圖冊.');
   if(!ids.has(definition))ids.set(definition,ids.size);
   const index=pages.length,caption='P'+String(index+1).padStart(3,'0')+'_'+safe(names.at(-1));
   const page={index,path,names,parent,caption,inst,children:[],drawing:ids.get(definition)};
   pages.push(page);
   for(const i of scope.instances){
    const m=H.definition(p,i),child=m&&H.body(p,m.id);
    if(child)page.children.push(visit(child,path.concat(i.id),names.concat(i.name),index,m.id,i.id));
   }
   return index;
  }
  visit(p,[],[p.top],null,null,null);
  return pages;
 }
 function build(p){
  const pages=plan(p),sheets=new Map(),subroutines=[];
  const name='WrapItfUp_'+safe(p.top)+'_hierarchy.vsdx';
  const v=["' WrapItfUp | structural drawings with internal page links | fixed geometry",
   G.metadata(p,{view:'assembly',tab:'system',scopePath:[],railOpen:true}),
   'Option Explicit','Dim app, doc, page, fso, outPath, shp, chars, phase, idx, n, parentDir',
   'Dim book('+String(pages.length-1)+')','Set fso = CreateObject("Scripting.FileSystemObject")',
   'parentDir = fso.GetParentFolderName(WScript.ScriptFullName)',
   'outPath = fso.BuildPath(parentDir, '+quote(name)+')',
   'n = 1','Do While fso.FileExists(outPath)',
   '  outPath = fso.BuildPath(parentDir, '+quote(name.slice(0,-5)+'_')+' & n & ".vsdx")','  n = n + 1','Loop',
   'Set app = CreateObject("Visio.Application")','app.Visible = True','Set doc = app.Documents.Add("")'];
  // Allocate all pages before assigning links so every forward target exists.
  for(const r of pages){
   v.push('Set book('+r.index+') = '+(r.index===0?'doc.Pages.Item(1)':'doc.Pages.Add'),
      'book('+r.index+').Name = '+quote(r.caption),'book('+r.index+').NameU = '+quote(r.caption));
  }
  let shapes=0,links=0;
  function draw(r){
   if(sheets.has(r.drawing))return sheets.get(r.drawing);
   const model=H.view(p,r.path);
   const scene=G.create(model,{fast:true}),hits=new Map();
   const width=Math.max(scene.bounds.width/D.unit,14);
   // Move the top of the drawing bounds up as well as adding height.
   // Visio uses a bottom-left origin. This reserves a header above the shapes.
   const lines=D.vbs({...scene,bounds:{...scene.bounds,y:scene.bounds.y-2.1*D.unit,width:width*D.unit,height:scene.bounds.height+2.1*D.unit}},{pageOnly:true});
   // Keep the VBScript procedures small even when one page has many pins.
   const calls=[];
   let chunk=[],ix=0;
   function flush(){
    if(!chunk.length)return;
    const proc='Sheet'+r.drawing+'Part'+ix++;
    calls.push('Call '+proc+'()');
    subroutines.push('Sub '+proc+'()',...chunk,'End Sub');chunk=[];
   }
   for(const line of lines){
    if(chunk.length>=680&&line.startsWith('phase = '))flush();
    if(line.length>990)throw Error('圖面文字過長, 請縮短標籤後再試. '+r.caption);
    chunk.push(line);
   }
   flush();
   for(const [i,s] of scene.items.entries()){
    if(!s.ownerInstance||!['instance','instance-header','module-name','instance-name'].includes(s.role))continue;
    if(!hits.has(s.ownerInstance))hits.set(s.ownerInstance,[]);
    hits.get(s.ownerInstance).push('WIU_'+i);
   }
   const sheet={hits,calls,shapes:scene.items.length,top:Number((scene.bounds.height/D.unit+.22).toFixed(5)),width};
   sheets.set(r.drawing,sheet);return sheet;
  }
  for(const r of pages){
   root.WIURouteProgress?.({phase:'建立階層頁面',done:r.index+1,total:pages.length});
   const sheet=draw(r),y=sheet.top;
   shapes+=sheet.shapes;
   if(shapes>200000)throw Error('圖形數量超過 200,000. 請縮小工程後再匯出.');
   const title=r.names.join('  /  '),cap=Math.max(28,Math.min(160,Math.floor((sheet.width-6)*7)));
   const text=title.length>cap?'... '+title.slice(-cap+4):title;
   v.push("' WIU_PAGE "+r.index+' '+r.caption,'Set page = book('+r.index+')',...sheet.calls,
    'Call Banner(0.3, '+y+', 2.25, '+quote((r.index+1)+' / '+pages.length)+', -1)');
   let left=2.72;
   if(r.parent!==null){
    v.push('Call Banner('+left+', '+y+', 2.2, "↑ 上一層", '+r.parent+')');left=5.1;links++;
    if(r.parent!==0){v.push('Call Banner('+left+', '+y+', 1.6, "Top", 0)');left=6.9;links++;}
   }
   v.push('Call Banner('+left+', '+y+', '+Number((sheet.width-left-.32).toFixed(5))+', '+quote(text)+', -1)');
   for(const j of r.children){
    const child=pages[j],hit=sheet.hits.get(child.inst);
    if(!hit?.length)throw Error('找不到對應的實例標題 '+child.caption);
    for(const shape of hit){
     v.push('Call Jump(page.Shapes.ItemU('+quote(shape)+'), '+j+')');links++;
    }
   }
  }
  v.push('app.ActiveWindow.Page = book(0).Name','app.ActiveWindow.ViewFit = 1',
   'doc.SaveAs outPath','MsgBox "已建立 " & doc.Pages.Count & " 頁" & vbCrLf & outPath, vbInformation, "WrapItfUp"',
   'Sub Jump(ByVal obj, ByVal dest)','  Dim hl','  Set hl = obj.AddHyperlink',
   '  hl.Address = ""','  hl.SubAddress = book(dest).Name','  hl.Description = book(dest).Name','End Sub',
   'Sub Banner(ByVal x, ByVal y, ByVal w, ByVal label, ByVal target)',
   '  Dim box','  Set box = page.DrawRectangle(x, y, x+w, y+1.52)',
   '  box.CellsU("LinePattern").FormulaU = "0"','  box.CellsU("FillPattern").FormulaU = "1"',
   '  box.CellsU("Char.Size").FormulaU = "18 pt"','  box.CellsU("Char.Style").FormulaU = "1"',
   '  box.CellsU("Char.Color").FormulaU = "RGB(255,255,255)"','  box.Text = label',
   '  If target >= 0 Then','    box.CellsU("FillForegnd").FormulaU = "RGB(0,111,101)"',
   '    Call Jump(box, target)','  Else','    box.CellsU("FillForegnd").FormulaU = "RGB(35,55,78)"','  End If',
   'End Sub',
   // No On Error Resume Next. COM errors stop execution before any success message.
   'Sub CheckError(ByVal stepName)','  If Err.Number <> 0 Then Err.Raise Err.Number, "WrapItfUp", stepName & " " & Err.Description','End Sub');
  const vbs=v.concat(subroutines).join('\r\n')+'\r\n';
  return {vbs,pages:pages.length,drawings:sheets.size,shapes,links};
 }
 const api={plan,build};root.WIUPageAtlas=api;if(typeof module==='object')module.exports=api;
})(globalThis);
