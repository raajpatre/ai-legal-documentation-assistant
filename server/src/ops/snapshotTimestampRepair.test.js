import test from 'node:test';
import assert from 'node:assert/strict';
import {planSnapshotTimestampRepair} from './snapshotTimestampRepair.js';
import {generateDocumentVersion} from '../services/documentExportService.js';
import {hashSnapshot} from '../services/agreementSnapshot.js';
import {memoryDatabase,draftId,ownerId} from '../services/fixtures/agreementFixture.js';

export async function repairFixture(){
  const {db,state}=memoryDatabase();await generateDocumentVersion(draftId,ownerId,{db});
  const original=state.versions[0],snapshot=structuredClone(original.contentJson);
  snapshot.generatedAt='2026-11-20T08:40:09.956Z';
  return {version_id:1,draft_id:draftId,version_no:1,generated_at:new Date('2026-11-20T03:10:09.956Z'),content_json:snapshot,content_hash:hashSnapshot(snapshot),content_text:snapshot.contentText,template_id:snapshot.template.templateId,template_version_no:snapshot.template.versionNo,generated_by_user_id:ownerId};
}
test('repair plans only the known legacy timezone offset and preserves hashed document content',async()=>{
  const row=await repairFixture(),before=structuredClone(row),plan=planSnapshotTimestampRepair([row]);
  assert.equal(plan.updates.length,1);assert.equal(plan.updates[0].after,row.content_json.generatedAt);assert.deepEqual(row,before);
  row.generated_at=new Date(row.content_json.generatedAt);assert.equal(planSnapshotTimestampRepair([row]).updates.length,0);
});
test('repair refuses content corruption, unrelated metadata errors, recent timestamps and partial snapshots',async()=>{
  const saved=await repairFixture();
  for(const change of [row=>{row.content_json.contentText+='changed';},row=>{row.content_text+='changed';},row=>{row.template_id=999;},row=>{row.draft_id='33333333-3333-4333-8333-333333333333';},row=>{row.generated_at=new Date('2026-11-20T04:10:09.956Z');},row=>{row.content_json.generatedAt='2026-12-01T08:40:09.956Z';row.generated_at=new Date('2026-12-01T03:10:09.956Z');row.content_hash=hashSnapshot(row.content_json);},row=>{row.content_hash=null;}]){
    const row=structuredClone(saved);change(row);assert.throws(()=>planSnapshotTimestampRepair([row]),{code:'snapshot_repair_refused'});
  }
  assert.deepEqual(planSnapshotTimestampRepair([{content_json:null,content_text:null,content_hash:null}]),{verified:0,legacy:1,updates:[]});
});
