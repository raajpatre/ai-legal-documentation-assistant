import {writeFile} from 'node:fs/promises';
import {agreementSnapshotSchema,hashSnapshot} from '../services/agreementSnapshot.js';

const legacyCutoff=Date.parse('2026-12-01T00:00:00.000Z');
const legacyOffsetMs=-330*60*1000;
function refuse(message){throw Object.assign(new Error(message),{code:'snapshot_repair_refused'});}

// The hashed snapshot is authoritative. Never alter or rehash document content.
export function planSnapshotTimestampRepair(rows){
  const updates=[];let verified=0,legacy=0;
  for(const row of rows){
    if(row.content_json===null&&row.content_hash===null&&row.content_text===null){legacy++;continue;}
    const snapshot=row.content_json;
    if(!agreementSnapshotSchema.safeParse(snapshot).success||hashSnapshot(snapshot)!==row.content_hash
      ||row.content_text!==snapshot.contentText||row.draft_id!==snapshot.draftId
      ||row.template_id!==snapshot.template.templateId||row.template_version_no!==snapshot.template.versionNo){
      refuse('A saved document failed content verification. No timestamps were repaired.');
    }
    verified++;
    const timestamp=new Date(snapshot.generatedAt),metadata=new Date(row.generated_at);
    if(metadata.toISOString()===snapshot.generatedAt)continue;
    if(timestamp.getTime()>=legacyCutoff||metadata-timestamp!==legacyOffsetMs){
      refuse('A timestamp mismatch does not match the verified legacy timezone issue.');
    }
    updates.push({id:row.version_id,before:metadata.toISOString(),after:snapshot.generatedAt,contentHash:row.content_hash});
  }
  return {verified,legacy,updates};
}

/** Privileged maintenance only. There is deliberately no application API for this. */
export async function repairSnapshotTimestamps({client,schema='public',apply=false,expectedCount,backupPath}){
  if(!/^[a-z_][a-z0-9_]{0,62}$/.test(schema))refuse('Invalid database schema.');
  if(apply&&(!Number.isSafeInteger(expectedCount)||expectedCount<0||!backupPath))refuse('Apply requires an explicit expected count and a private backup path.');
  const table=`"${schema}"."document_versions"`;
  await client.query('BEGIN');
  try{
    await client.query("SET LOCAL lock_timeout='5s'");
    await client.query("SET LOCAL statement_timeout='30s'");
    await client.query("SET LOCAL TIME ZONE 'UTC'");
    if(apply)await client.query(`LOCK TABLE ${table} IN ACCESS EXCLUSIVE MODE`);
    const rows=(await client.query(`SELECT v.*,md5((to_jsonb(v)-'generated_at')::text) AS preserved_fingerprint FROM ${table} v ORDER BY version_id`)).rows;
    const plan=planSnapshotTimestampRepair(rows);
    if(!apply){await client.query('ROLLBACK');return {...plan,applied:0};}
    if(plan.updates.length!==expectedCount)refuse('The affected row count changed. Review a fresh dry run.');
    if(plan.updates.length){
      const trigger=(await client.query("SELECT tgenabled FROM pg_trigger WHERE tgrelid=$1::regclass AND tgname='document_snapshot_immutable' AND NOT tgisinternal",[`${schema}.document_versions`])).rows[0];
      if(trigger?.tgenabled!=='O')refuse('The expected snapshot immutability guard is not enabled.');
      // Contains identifiers, original/replacement timestamps and hashes, never legal text.
      await writeFile(backupPath,JSON.stringify({reason:'legacy_timezone_timestamp_metadata',schema,createdAt:new Date().toISOString(),updates:plan.updates},null,2)+'\n',{mode:0o600,flag:'wx'});
      // An exclusive lock prevents concurrent readers/writers seeing an unguarded state.
      // DDL is transactional: any failure restores both the rows and original guard.
      await client.query(`ALTER TABLE ${table} DISABLE TRIGGER document_snapshot_immutable`);
      for(const item of plan.updates){
        const result=await client.query(`UPDATE ${table} SET generated_at=($4::text)::timestamptz WHERE version_id=$1 AND generated_at=$2::timestamptz AND content_hash=$3 AND content_json->>'generatedAt'=$4::text`,[item.id,item.before,item.contentHash,item.after]);
        if(result.rowCount!==1)refuse('A saved version changed while preparing its timestamp repair.');
      }
      await client.query(`ALTER TABLE ${table} ENABLE TRIGGER document_snapshot_immutable`);
      const after=(await client.query(`SELECT v.*,md5((to_jsonb(v)-'generated_at')::text) AS preserved_fingerprint FROM ${table} v ORDER BY version_id`)).rows;
      if(after.length!==rows.length||after.some((row,index)=>row.version_id!==rows[index].version_id||row.preserved_fingerprint!==rows[index].preserved_fingerprint))refuse('A field other than generated_at changed.');
      if(planSnapshotTimestampRepair(after).updates.length)refuse('Timestamp verification failed after repair.');
      for(const item of plan.updates)await client.query(`INSERT INTO "${schema}".audit_logs(action,entity_type,entity_id) VALUES('DOCUMENT_TIMESTAMP_METADATA_REPAIRED','DocumentVersion',$1)`,[String(item.id)]);
    }
    await client.query('COMMIT');
    return {...plan,applied:plan.updates.length};
  }catch(error){await client.query('ROLLBACK');throw error;}
}
