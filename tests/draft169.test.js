'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/draft-shelf.js'),'utf8');
const storage=()=>{
 const map=new Map();
 return {get length(){return map.size},getItem:k=>map.get(k)||null,
         setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k),key:i=>[...map.keys()][i]};
};
function open(localStorage,sessionStorage){
 const tab=vm.createContext({localStorage,sessionStorage});
 vm.runInContext(source,tab);
 return tab.WIUDraftShelf.create('r168');
}
const body=name=>({workbook:{projectId:'one'},instances:[{name}],modules:[]});
test('read r168 without rewriting it and protect the previous picture on refresh',async()=>{
 const local=storage(),session=storage();
 const old=JSON.stringify({project:body('old'),workspace:{},at:new Date(1000).toISOString()});
 local.setItem('r168',old);
 const a=open(local,session);a.adopt(await a.start());await a.save(body('first'),{});
 const next=open(local,session);next.adopt(await next.start());await next.save(body('new'),{});
 assert.equal(local.getItem('r168'),old);
 assert.deepEqual(Array.from(await next.recent(),r=>r.project.instances[0].name),['new','first','old']);
});
test('two tabs from one project do not share writes and can both reload their own work',async()=>{
 const local=storage(),a=storage(),b=storage(),left=open(local,a),right=open(local,b);
 await left.save(body('shared'),{});right.adopt(await right.start());
 await right.save(body('right'),{});await left.save(body('left'),{});
 assert.equal((await open(local,a).start()).project.instances[0].name,'left');
 assert.equal((await open(local,b).start()).project.instances[0].name,'right');
 assert.notEqual(left.current(),right.current());
 for(let i=0;i<7;i++){left.rotate();await left.save(body('snapshot'+i),{});}
 assert.ok((await left.recent()).length>=9);
});
test('a storage failure must not be acknowledged as a successful save',async()=>{
 const local=storage();local.setItem=()=>{throw Error('quota')};
 const shelf=open(local,storage());await assert.rejects(shelf.save(body('x'),{}),/儲存空間/);
});

