import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRetagPanel } from '../src/memory/archive-navigation-retag-panel.mjs';
import { retagInstruction, validateRetagAnswer } from '../src/memory/archive-navigation-retag.mjs';

function batch(count=2){return {batch_id:'RET-B001',filename:'fixture.txt',segments:Array.from({length:count},(_,i)=>({locator_id:`m3.locator.fixture.${i}`,start_id:`fixture-start-${i}`,end_id:`fixture-end-${i}`})),instruction:'fixture instruction'};}
function answer(b){return JSON.stringify({batch_id:b.batch_id,slices:b.segments.map(s=>({locator_id:s.locator_id,start:s.start_id,end:s.end_id,tags:['新导航'],entities:[],anchor:null}))});}
test('answer intake reuses thin tags/entities/anchor mapping and rejects range/extra-field changes',()=>{
  const b=batch(),raw=answer(b),accepted=validateRetagAnswer(raw,b);
  assert.equal(accepted.length,2);assert.deepEqual(accepted[0].navigation_labels,['新导航']);
  assert.deepEqual(validateRetagAnswer('```json\n'+raw+'\n```',b),accepted);
  const wrong=JSON.parse(raw);wrong.slices[0].end='other-end';
  assert.throws(()=>validateRetagAnswer(JSON.stringify(wrong),b),/起止/);
  const cuts=JSON.parse(raw);cuts.slices[0].suggested_cuts=[];
  assert.throws(()=>validateRetagAnswer(JSON.stringify(cuts),b),/非导航字段/);
  const missing=JSON.parse(raw);missing.slices.pop();
  assert.throws(()=>validateRetagAnswer(JSON.stringify(missing),b),/段数不符/);
  const limits=JSON.parse(raw);limits.slices[0].tags=['一'.repeat(17)];
  assert.throws(()=>validateRetagAnswer(JSON.stringify(limits),b),/原导航合同/);
});
test('boundary field aliases preserve exact bounds and reject conflicting or incorrect identities',()=>{
  const b=batch(),raw=answer(b),expected=validateRetagAnswer(raw,b);
  const aliased=JSON.parse(raw);
  for(const s of aliased.slices){s.start_id=s.start;s.end_id=s.end;delete s.start;delete s.end;}
  assert.deepEqual(validateRetagAnswer(JSON.stringify(aliased),b),expected);
  const wrong=structuredClone(aliased);wrong.slices[0].end_id='wrong-end';
  assert.throws(()=>validateRetagAnswer(JSON.stringify(wrong),b),/起止/);
  const conflict=structuredClone(aliased);conflict.slices[0].start='wrong-start';
  assert.throws(()=>validateRetagAnswer(JSON.stringify(conflict),b),/互相冲突/);
  const duplicated=structuredClone(aliased);duplicated.slices[0].start=duplicated.slices[0].start_id;
  assert.deepEqual(validateRetagAnswer(JSON.stringify(duplicated),b),expected);
  const missing=structuredClone(aliased);delete missing.slices[0].start_id;
  assert.throws(()=>validateRetagAnswer(JSON.stringify(missing),b),/起止/);
});
test('batch model exception preserves instructions and receipts without relabeling GLM',async()=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'archive-retag-model-fixture-'));
  let server;
  try{
    const grok={...batch(2),batch_id:'RET-B027',model:'Grok'},glm={...batch(401),batch_id:'RET-B001'};
    glm.instruction=retagInstruction(glm);
    assert.equal(retagInstruction(grok),retagInstruction({...grok,model:undefined}).replace('GLM 5.3 extreme','Grok'));
    await mkdir(path.join(root,'answers'));
    await writeFile(path.join(root,'manifest.json'),JSON.stringify({format:'archive403-navigation-retag-intake-v1',target_count:403,model:'GLM 5.3 extreme',batches:[grok,glm]}));
    const panelFile=fileURLToPath(new URL('../public/archive-navigation-retag-panel.html',import.meta.url));
    server=await createRetagPanel({root,panelFile});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base=`http://127.0.0.1:${server.address().port}`;
    for(const b of [grok,glm]){
      const info=await (await fetch(base+'/api/batch/'+b.batch_id)).json();
      assert.equal(info.model,b.model??'GLM 5.3 extreme');
      assert.equal(info.instruction,retagInstruction(b));
      const raw=answer(b);
      const response=await fetch(base+'/api/batch/'+b.batch_id,{method:'POST',headers:{'Content-Type':'application/json','Origin':base},body:JSON.stringify({raw})});
      assert.equal(response.status,200);
      const receipt=JSON.parse(await readFile(path.join(root,'answers',b.batch_id+'.json'),'utf8'));
      assert.equal(receipt.model,info.model);assert.equal(receipt.raw,raw);
      assert.equal(receipt.navigation.length,b.segments.length);
    }
    const state=await (await fetch(base+'/api/state')).json();
    assert.equal(state.saved_segments,403);assert.equal(state.formal_navigation_updated,false);
    assert.deepEqual(state.batches.map(b=>b.model),['Grok','GLM 5.3 extreme']);
  }finally{
    if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
    await rm(root,{recursive:true,force:true});
  }
});
test('panel only saves local answers: download, validation failure, receipt and idempotent replay',async()=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'archive-retag-panel-fixture-'));
  let server;
  try{
    const b=batch(403);
    await mkdir(path.join(root,'inputs'));await mkdir(path.join(root,'answers'));
    await writeFile(path.join(root,'inputs',b.filename),'Synthetic private-body-free fixture');
    await writeFile(path.join(root,'manifest.json'),JSON.stringify({format:'archive403-navigation-retag-intake-v1',target_count:403,model:'GLM 5.3 extreme',batches:[b]}));
    const panelFile=fileURLToPath(new URL('../public/archive-navigation-retag-panel.html',import.meta.url));
    server=await createRetagPanel({root,panelFile});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base=`http://127.0.0.1:${server.address().port}`;
    assert.match(await (await fetch(base)).text(),/只重贴导航/);
    assert.equal((await (await fetch(base+'/api/state')).json()).saved_segments,0);
    assert.equal(await (await fetch(base+'/api/batch/RET-B001/input')).text(),'Synthetic private-body-free fixture');
    const submit=raw=>fetch(base+'/api/batch/RET-B001',{method:'POST',headers:{'Content-Type':'application/json','Origin':base},body:JSON.stringify({raw})});
    assert.equal((await submit('{}')).status,400);
    assert.equal((await (await fetch(base+'/api/state')).json()).saved_segments,0);
    const raw=answer(b),response=await (await submit(raw)).json();
    assert.equal(response.count,403);assert.equal(response.formal_navigation_updated,false);
    assert.equal((await (await fetch(base+'/api/state')).json()).saved_segments,403);
    const saved=JSON.parse(await readFile(path.join(root,'answers','RET-B001.json'),'utf8'));
    assert.equal(saved.raw,raw);assert.equal(saved.navigation.length,403);
    assert.equal((await (await submit(raw)).json()).status,'already_saved');
  }finally{
    if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
    await rm(root,{recursive:true,force:true});
  }
});
