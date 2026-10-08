import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { readJsonBody } from './m2-panel-http.mjs';
import { readRetagJson, retagInstruction, validateRetagAnswer } from './archive-navigation-retag.mjs';

export async function createRetagPanel({root,panelFile}){
  const manifest=await readRetagJson(path.join(root,'manifest.json'));
  if(manifest.format!=='archive403-navigation-retag-intake-v1'||manifest.target_count!==403||manifest.batches.flatMap(b=>b.segments).length!==403)throw Error('prepared 403 manifest required');
  const panel=await readFile(panelFile,'utf8');
  const modelFor=batch=>batch.model??manifest.model;
  let pending=Promise.resolve();
  async function saved(batch){
    try{const answer=await readRetagJson(path.join(root,'answers',`${batch.batch_id}.json`));validateRetagAnswer(answer.raw,batch);return answer;}
    catch(e){if(e.code==='ENOENT')return null;throw e;}
  }
  function send(res,status,value,type='application/json; charset=utf-8'){
    res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'"});
    res.end(type.startsWith('application/json')?JSON.stringify(value):value);
  }
  const server=createServer(async(req,res)=>{
    try{
      const base=`http://${req.headers.host}`,url=new URL(req.url,base);
      if(req.method==='GET'&&url.pathname==='/')return send(res,200,panel,'text/html; charset=utf-8');
      if(req.method==='GET'&&url.pathname==='/api/state'){
        const batches=[];for(const b of manifest.batches)batches.push({batch_id:b.batch_id,model:modelFor(b),count:b.segments.length,input_bytes:b.input_bytes,saved:!!await saved(b)});
        return send(res,200,{model:manifest.model,total:403,saved_segments:batches.filter(b=>b.saved).reduce((s,b)=>s+b.count,0),batches,formal_navigation_updated:false});
      }
      const match=/^\/api\/batch\/(RET-B\d{3})(?:\/(input))?$/.exec(url.pathname);
      const batch=match&&manifest.batches.find(b=>b.batch_id===match[1]);
      if(!batch)return send(res,404,{error:'未找到批次'});
      if(req.method==='GET'&&match[2]){
        const content=await readFile(path.join(root,'inputs',batch.filename));
        res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(batch.filename)}`,'Content-Length':content.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(content);
      }
      if(req.method==='GET')return send(res,200,{batch_id:batch.batch_id,model:modelFor(batch),count:batch.segments.length,instruction:batch.model?retagInstruction(batch):batch.instruction,filename:batch.filename,local_path:path.join(root,'inputs',batch.filename),saved:!!await saved(batch)});
      if(req.method!=='POST'||req.headers.origin!==base)throw Error('请从本机面板提交');
      const input=await readJsonBody(req,2*1024*1024);
      const task=async()=>{
        const navigation=validateRetagAnswer(input.raw,batch),old=await saved(batch);
        if(old){if(old.raw!==input.raw)throw Error('这批已经保存了另一份有效回答，请告诉栖迟，不要覆盖');return {status:'already_saved',count:navigation.length};}
        await writeFile(path.join(root,'answers',`${batch.batch_id}.json`),JSON.stringify({batch_id:batch.batch_id,model:modelFor(batch),saved_at:new Date().toISOString(),raw:input.raw,navigation},null,2)+'\n',{encoding:'utf8',flag:'wx'});
        return {status:'saved_locally_only',count:navigation.length,formal_navigation_updated:false};
      };
      const result=pending.then(task,task);pending=result.catch(()=>{});return send(res,200,await result);
    }catch(e){send(res,400,{error:e.message});}
  });
  return server;
}
