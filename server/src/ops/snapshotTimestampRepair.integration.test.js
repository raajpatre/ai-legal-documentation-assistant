import 'dotenv/config';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,mkdtemp,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import pg from 'pg';
import {PrismaClient} from '@prisma/client';
import {PrismaPg} from '@prisma/adapter-pg';
import {repairSnapshotTimestamps} from './snapshotTimestampRepair.js';
import {hashSnapshot} from '../services/agreementSnapshot.js';
import {generateDocumentVersion,getDocumentVersionSnapshot,generatePdfBuffer} from '../services/documentExportService.js';
import {memoryDatabase,draftId,ownerId} from '../services/fixtures/agreementFixture.js';

test('legacy timestamp maintenance preserves content, restores reads and retains database immutability',{
  skip:process.env.RUN_DATABASE_TESTS!=='true'&&'Enable RUN_DATABASE_TESTS',
},async t=>{
  const schema=`timestamp_repair_${randomUUID().replaceAll('-','')}`,client=new pg.Client({connectionString:process.env.DATABASE_URL,options:'-c timezone=UTC'}),folder=await mkdtemp(join(tmpdir(),'saraldocs-timestamp-test-'));
  let db;
  try{
    await client.connect();await client.query(`CREATE SCHEMA "${schema}"`);await client.query(`SET search_path TO "${schema}"`);
    for(const name of ['0_init','202611170001_document_snapshots'])await client.query(await readFile(new URL(`../../prisma/migrations/${name}/migration.sql`,import.meta.url),'utf8'));
    await client.query(`INSERT INTO languages VALUES('en','English');INSERT INTO users(user_id,full_name,email,password_hash) VALUES('${ownerId}','Synthetic Owner','owner@synthetic.invalid','not-a-login-hash');INSERT INTO specializations VALUES(1,'Synthetic');INSERT INTO document_types VALUES(1,'Synthetic Agreement','Fixture',1);INSERT INTO templates(template_id,document_type_id,version_no,status) VALUES(1,1,1,'APPROVED');INSERT INTO drafts(draft_id,user_id,template_id) VALUES('${draftId}','${ownerId}',1);`);
    const memory=memoryDatabase();await generateDocumentVersion(draftId,ownerId,{db:memory.db});const snapshot=memory.state.versions[0].contentJson;snapshot.generatedAt='2026-11-20T08:40:09.956Z';const hash=hashSnapshot(snapshot),old='2026-11-20T03:10:09.956Z';
    await client.query(`INSERT INTO document_versions(draft_id,version_no,generated_at,content_text,content_json,content_hash,template_id,template_version_no,generated_by_user_id) VALUES($1,1,$2,$3,$4,$5,1,1,$6)`,[draftId,old,snapshot.contentText,snapshot,hash,ownerId]);
    db=new PrismaClient({adapter:new PrismaPg({connectionString:process.env.DATABASE_URL,options:'-c timezone=UTC'},{schema})});
    const options={client,schema},guard=async()=>assert.equal((await client.query("SELECT tgenabled FROM pg_trigger WHERE tgrelid=$1::regclass AND tgname='document_snapshot_immutable'",[`${schema}.document_versions`])).rows[0].tgenabled,'O');
    await t.test('dry run diagnoses the historical error without modifying records',async()=>{
      await assert.rejects(getDocumentVersionSnapshot(draftId,1,ownerId,{db}),{code:'snapshot_integrity_error'});
      assert.equal((await repairSnapshotTimestamps(options)).updates.length,1);await guard();assert.equal((await client.query('SELECT generated_at FROM document_versions')).rows[0].generated_at.toISOString(),old);
    });
    await t.test('incorrect expected counts prevent all writes',async()=>{
      await assert.rejects(repairSnapshotTimestamps({...options,apply:true,expectedCount:2,backupPath:join(folder,'wrong.json')}),{code:'snapshot_repair_refused'});await guard();
    });
    await t.test('audit failure rolls back the metadata correction and restores the guard',async()=>{
      await client.query("CREATE FUNCTION fail_repair_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Synthetic audit failure'; END $$;CREATE TRIGGER fail_repair_audit BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION fail_repair_audit();");
      try{await assert.rejects(repairSnapshotTimestamps({...options,apply:true,expectedCount:1,backupPath:join(folder,'rollback.json')}),/Synthetic audit failure/);await guard();assert.equal((await client.query('SELECT generated_at FROM document_versions')).rows[0].generated_at.toISOString(),old);}
      finally{await client.query('DROP TRIGGER fail_repair_audit ON audit_logs');}
    });
    await t.test('repair changes only the timestamp, restores historical reads, and audits the correction',async()=>{
      const backupPath=join(folder,'repair.json'),result=await repairSnapshotTimestamps({...options,apply:true,expectedCount:1,backupPath});assert.equal(result.applied,1);assert.equal((await stat(backupPath)).mode&0o777,0o600);
      const saved=await getDocumentVersionSnapshot(draftId,1,ownerId,{db});assert.equal(saved.contentHash,hash);assert.deepEqual(saved.contentJson,snapshot);assert.equal(saved.contentText,snapshot.contentText);assert.equal(saved.generatedAt.toISOString(),snapshot.generatedAt);assert.equal((await generatePdfBuffer(draftId,1,ownerId,{db})).subarray(0,5).toString(),'%PDF-');
      assert.equal((await client.query("SELECT COUNT(*)::int AS count FROM audit_logs WHERE action='DOCUMENT_TIMESTAMP_METADATA_REPAIRED'")).rows[0].count,1);await guard();
      await assert.rejects(client.query("UPDATE document_versions SET content_text='Tampered'"),/immutable/);await assert.rejects(client.query("UPDATE document_versions SET generated_at=now()"),/immutable/);
      assert.equal((await repairSnapshotTimestamps(options)).updates.length,0);
    });
  }finally{if(db)await db.$disconnect();await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);await client.end();await rm(folder,{recursive:true,force:true});}
});
