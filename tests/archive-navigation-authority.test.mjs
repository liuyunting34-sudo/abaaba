import test from 'node:test';
import assert from 'node:assert/strict';
import { integrityHash } from '../src/memory/contracts.mjs';
import { buildM3Locator, M3Recall } from '../src/memory/m3-locator.mjs';

const aliases={version:'fixture-navigation-v1',entries:[]};
function fixture(){
  const depends_on={object_id:'archive.fixture.navigation',revision:1};
  const provenance={source_era:'chat',source_type:'archive',source_range:'synthetic-navigation-only',historical_read_only:true,date:'2026-10-08'};
  const content=Array.from({length:4},(_,i)=>({id:`fixture-nav-msg-${i}`,role:i%2?'assistant':'user',visible:true,mainline:true,source_era:'chat',text:'Synthetic fixture only',attachments:[],visible_multimodal_text:[]}));
  const canonical={object_id:depends_on.object_id,revision:1,payload:{content,provenance}};
  const segments=content.map(m=>({start_id:m.id,end_id:m.id,navigation_labels:['old fixture label']}));
  const handoff={artifact_id:'m2.handoff.fixture.navigation',kind:'sealed_archive_handoff',status:'SEALED',depends_on,source_range:{start_id:content[0].id,end_id:content.at(-1).id},payload:{state:'SEALED',depends_on,segments}};
  handoff.payload.source_range=handoff.source_range;
  const artifacts=new Map([[handoff.artifact_id,handoff]]);
  const store={
    readCanonical:async()=>structuredClone(canonical),eligibility:async()=>({r1_auto:true}),
    readDerived:async(_,id)=>structuredClone(artifacts.get(id)??null),
    beginOperation:async()=>({operation_id:'fixture-operation',status:'completed'}),
    completeOperation:async()=>{},
    writeDerived:async({kind,artifactId,payload,dependsOn,sourceRange,status})=>{
      const a={kind,artifact_id:artifactId,payload,depends_on:dependsOn,source_range:sourceRange,status};artifacts.set(artifactId,a);return structuredClone(a);
    },
  };
  const build=(currentNavigation)=>buildM3Locator({store,canonicalObjectId:canonical.object_id,sealedHandoffId:handoff.artifact_id,aliases,currentNavigation});
  return {store,artifacts,handoff,build,current:segments.map((s,i)=>({...s,navigation_labels:[`new fixture ${i}`]}))};
}
function fingerprint(payload){
  const keys=['schema_version','search_version','alias_version','alias_config_integrity','sealed_handoff_id','depends_on','source_range','navigation'];
  return integrityHash(Object.fromEntries(keys.map(k=>[k,payload[k]])));
}
function rehashEntry(entry){const {integrity,...body}=entry;entry.integrity=integrityHash(body);}
const recall=(f,a)=>new M3Recall({store:f.store,locatorArtifactId:a.artifact_id,aliases});

test('current labels load independently of frozen handoff; stable IDs and other metadata stay unchanged',async()=>{
  const f=fixture(),before=structuredClone(f.handoff),old=await f.build(),next=await f.build(f.current);
  assert.notEqual(old.artifact.artifact_id,next.artifact.artifact_id);
  assert.deepEqual(f.handoff,before);
  for(let i=0;i<f.current.length;i++){
    const {navigation_labels:oldLabels,integrity:oldIntegrity,...oldBody}=old.artifact.payload.navigation[i];
    const {navigation_labels:newLabels,integrity:newIntegrity,...newBody}=next.artifact.payload.navigation[i];
    assert.deepEqual(oldBody,newBody);assert.deepEqual(newLabels,f.current[i].navigation_labels);
  }
  assert.deepEqual((await recall(f,next.artifact).load()).payload.navigation.map(n=>n.navigation_labels),f.current.map(n=>n.navigation_labels));
  assert.equal((await f.build(f.current)).idempotent_replay,true);
});
test('current-navigation refuses partial input, changed boundary/order and empty labels',async()=>{
  const f=fixture();
  await assert.rejects(()=>f.build(f.current.slice(1)),/every SEALED segment/);
  const wrong=structuredClone(f.current);wrong[0].end_id=wrong[1].end_id;
  await assert.rejects(()=>f.build(wrong),/boundary or order/);
  await assert.rejects(()=>f.build([...f.current].reverse()),/boundary or order/);
  const empty=structuredClone(f.current);empty[0].navigation_labels=[];
  await assert.rejects(()=>f.build(empty),/navigation labels/);
});
test('start/end mismatch still fails even with internally correct entry and index fingerprints',async()=>{
  const f=fixture(),{artifact}=await f.build(f.current),a=f.artifacts.get(artifact.artifact_id);
  a.payload.navigation[0].segment_end_id=a.payload.navigation[1].segment_end_id;
  rehashEntry(a.payload.navigation[0]);a.payload.index_fingerprint=fingerprint(a.payload);
  await assert.rejects(()=>recall(f,artifact).load(),/boundary start\/end/);
});
test('new labels remain protected by entry and index integrity',async()=>{
  const f=fixture(),{artifact}=await f.build(f.current),a=f.artifacts.get(artifact.artifact_id);
  a.payload.navigation[0].navigation_labels=['tampered fixture'];
  await assert.rejects(()=>recall(f,artifact).load(),/index integrity failed/);
  a.payload.index_fingerprint=fingerprint(a.payload);
  await assert.rejects(()=>recall(f,artifact).load(),/entry integrity failed/);
});
