import 'dotenv/config';
import pg from 'pg';
import {repairSnapshotTimestamps} from '../ops/snapshotTimestampRepair.js';

const args=process.argv.slice(2),apply=args.includes('--apply');
const value=name=>args.find(arg=>arg.startsWith(`${name}=`))?.slice(name.length+1);
if(args.some(arg=>arg!=='--apply'&&!arg.startsWith('--expected-count=')&&!arg.startsWith('--backup=')))throw new Error('Unknown repair option.');
const connectionString=process.env.DATABASE_URL_UNPOOLED||process.env.DATABASE_URL;
if(!connectionString)throw new Error('A direct database connection is required.');
const url=new URL(connectionString);
if(url.hostname.includes('-pooler'))throw new Error('Use DATABASE_URL_UNPOOLED for timestamp maintenance.');
const client=new pg.Client({connectionString,options:'-c timezone=UTC'});
try{
  await client.connect();
  const result=await repairSnapshotTimestamps({client,schema:url.searchParams.get('schema')||'public',apply,expectedCount:value('--expected-count')===undefined?undefined:Number(value('--expected-count')),backupPath:value('--backup')});
  console.log(JSON.stringify({mode:apply?'apply':'dry-run',verifiedSnapshots:result.verified,legacyWithoutSnapshots:result.legacy,affectedVersions:result.updates.length,repairedVersions:result.applied}));
}catch(error){console.error(JSON.stringify({repair:'failed',code:error.code||'snapshot_repair_failed'}));process.exitCode=1;}
finally{await client.end();}
