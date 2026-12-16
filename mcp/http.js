/* Optional, loopback-only Streamable HTTP with JSON responses and no SSE feed.
   One trusted local user per workspace. Each session has its own editor. */
'use strict';
const http=require('node:http'),path=require('node:path'),fs=require('node:fs');
const {randomBytes,timingSafeEqual}=require('node:crypto');
const {protocol,parseError,versions}=require('./protocol'),{storage}=require('./session');
const secret=()=>randomBytes(32).toString('hex');
function create(store,token){
 if(!token||token.length<32)throw Error('Use a long random bearer key');
 const expected=Buffer.from('Bearer '+token),sessions=new Map();
 const server=http.createServer(async(req,res)=>{
   const h=req.headers;
   function end(code,data){
     res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});
     res.end(data?JSON.stringify(data):undefined);
   }
   const host='127.0.0.1:'+server.address().port;
   if(h.host!==host||h.origin&&h.origin!=='http://'+host)return end(403);
   if(req.url!=='/mcp')return end(404);
   const provided=Buffer.from(h.authorization||'');
   if(provided.length!==expected.length||!timingSafeEqual(provided,expected)){
     res.setHeader('WWW-Authenticate','Bearer');return end(401);
   }
   if(h['mcp-protocol-version']&&!versions.includes(h['mcp-protocol-version']))return end(400);
   const sid=h['mcp-session-id'];
   if(sid&&!sessions.has(sid))return end(404);
   if(req.method==='DELETE'){
     if(!sid)return end(400);
     sessions.delete(sid);return end(204);
   }
   if(req.method!=='POST'){res.setHeader('Allow','POST, DELETE');return end(405);}
   if(!/^application\/json(?:\s*;|$)/i.test(h['content-type']||''))return end(415);
   if(!h.accept?.includes('application/json')||!h.accept.includes('text/event-stream'))return end(406);
   let length=0,msg;
   try{
     const chunks=[];
     for await(const b of req){
       length+=b.length;
       if(length>4*1024*1024)return end(413);
       chunks.push(b);
     }
     msg=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   }catch{return end(400,parseError());}
   let entry=sessions.get(sid);
   if(!entry){
     if(sid)return end(404);
     if(msg?.method!=='initialize')return end(400);
     if(sessions.size>=8)return end(429);
     entry={api:protocol(store)};
   }
   if(sid&&h['mcp-protocol-version']&&entry.api.version!==h['mcp-protocol-version'])return end(400);
   const reply=entry.api.handle(msg);
   if(!sid&&reply?.result?.protocolVersion){
     const key=secret();sessions.set(key,entry);res.setHeader('Mcp-Session-Id',key);
   }
   entry.at=Date.now();return end(reply?200:202,reply);
 });
 const cleanup=setInterval(()=>{for(const [sid,e] of sessions)if(Date.now()-e.at>3600000)sessions.delete(sid);},60000);
 cleanup.unref();server.on('close',()=>clearInterval(cleanup));
 return server;
}
if(require.main===module){
 const dir=path.resolve(__dirname,'../.local-config');
 fs.mkdirSync(dir,{recursive:true,mode:0o700});
 const token=secret(),server=create(storage(process.env.WIU_WORKSPACE),token);
 server.listen(Number(process.env.WIU_PORT||8790),'127.0.0.1',()=>{
   const url='http://127.0.0.1:'+server.address().port+'/mcp';
   const file=path.join(dir,'http-mcp-config.json');
   fs.writeFileSync(file,JSON.stringify({mcpServers:{wrapitfup:{type:'http',url,headers:{Authorization:'Bearer '+token}}}},null,2),{mode:0o600});
   console.error('WrapItfUp listening at '+url+'\nPrivate client settings: '+file+'\nNew key each start. Press Ctrl+C to stop.');
 });
}
module.exports={create};
