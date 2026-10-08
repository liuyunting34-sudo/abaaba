import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { collectRetagTargets, readRetagJson, retagInstruction } from '../src/memory/archive-navigation-retag.mjs';
import { normalizeVisibleMainlineRecord } from '../src/memory/contracts.mjs';

const option=name=>{const v=process.argv.find(a=>a.startsWith(`--${name}=`))?.slice(name.length+3);if(!v||!path.isAbsolute(v))throw Error(`--${name} requires an absolute path`);return v;};
const archiveRoot=option('archive-root'),statesRoot=option('states-root'),outputRoot=option('output-root');
const manifestFile=path.join(outputRoot,'manifest.json');
// Resume an existing export without re-expanding or duplicating private bodies.
try{
  const old=await readRetagJson(manifestFile);
  console.log(JSON.stringify({status:'PREPARED_ALREADY',manifest:manifestFile,total:old.total,targets:old.target_count,batches:old.batches.length}));
  process.exit(0);
}catch(e){if(e.code!=='ENOENT')throw e;}
const population=await collectRetagTargets({archiveRoot,statesRoot});
// Count/range proof is complete before any private-body export.
const materials=new Map(),batches=[];
for(const [sourceIndex,source] of population.sources.entries()){
  const canonical=await readRetagJson(path.join(archiveRoot,'canonical/archive',source.depends_on.object_id,`r${source.depends_on.revision}.json`));
  const all=canonical.payload.content,positions=new Map(all.map((m,i)=>[m.id,i]));
  const locator=await readRetagJson(path.join(archiveRoot,'derived/sealed_locator',source.locator_file));
  for(const target of population.segments.filter(s=>s.target&&s.source_index===sourceIndex)){
    const start=positions.get(target.start_id),end=positions.get(target.end_id);
    if(start===undefined||end===undefined||end<start)throw Error('STOP: selected final source range missing');
    const selected=all.slice(start,end+1);
    if(JSON.stringify(selected.map(m=>m.id))!==JSON.stringify(locator.payload.navigation[target.ordinal].message_ids))throw Error('STOP: selected source range differs from frozen locator');
    const messages=selected.map(m=>{
      const visible=normalizeVisibleMainlineRecord(m);
      return {id:m.id,role:visible.role,text:visible.text,visible_multimodal_text:visible.visible_multimodal_text,attachments:visible.attachments};
    });
    materials.set(target.locator_id,JSON.stringify({locator_id:target.locator_id,start_id:target.start_id,end_id:target.end_id,messages},null,2));
  }
}
// Soft 60k-character/20-segment batches; a long complete segment is never split.
let group=[],chars=0;
const flush=()=>{if(!group.length)return;batches.push({batch_id:`RET-B${String(batches.length+1).padStart(3,'0')}`,segments:group});group=[];chars=0;};
for(const target of population.segments.filter(s=>s.target)){
  const size=materials.get(target.locator_id).length;
  if(group.length&&(chars+size>60000||group.length>=20))flush();
  group.push(target);chars+=size;
}
flush();
await mkdir(path.join(outputRoot,'inputs'),{recursive:true});
await mkdir(path.join(outputRoot,'answers'),{recursive:true});
for(const batch of batches){
  const content=`{"batch_id":${JSON.stringify(batch.batch_id)},"segments":[\n${batch.segments.map(s=>materials.get(s.locator_id)).join(',\n')}\n]}\n`;
  batch.filename=`${batch.batch_id}_最终分段正文.txt`;
  batch.input_bytes=Buffer.byteLength(content,'utf8');
  batch.input_sha256=createHash('sha256').update(content).digest('hex');
  batch.instruction=retagInstruction(batch);
  await writeFile(path.join(outputRoot,'inputs',batch.filename),content,{encoding:'utf8',flag:'wx'});
}
const manifest={format:'archive403-navigation-retag-intake-v1',run_id:'archive403-retag-20261008',model:'GLM 5.3 extreme',build_id:'m7.build.20261004.final.001',prepared_at:new Date().toISOString(),archive_root:archiveRoot,states_root:statesRoot,...population,batches,formal_navigation_updated:false,private_body_in_manifest:false};
await writeFile(manifestFile,JSON.stringify(manifest,null,2)+'\n',{encoding:'utf8',flag:'wx'});
console.log(JSON.stringify({status:'PREPARED_FOR_MANUAL_GLM',manifest:manifestFile,total:manifest.total,targets:manifest.target_count,unchanged:manifest.unchanged_count,counts:manifest.counts,batches:batches.length,max_segments:Math.max(...batches.map(b=>b.segments.length)),max_input_bytes:Math.max(...batches.map(b=>b.input_bytes)),model_calls:0,source_writes:0},null,2));
