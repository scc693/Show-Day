// Import/export a reconciled browser rehearsal into an isolated SQLite file.
// Refuse to replace files and re-verify the replay before reporting success.
import {openSync,closeSync,readFileSync,writeFileSync} from 'node:fs'
import {sqlite,repository} from './store.mjs'
import {snapshot,restoreCopy} from '../src/backup.ts'
import {install} from '../src/replica.ts'
import {profiles} from '../src/catalog.ts'
import {provision} from '../src/domain.ts'
import assert from 'node:assert/strict'
const [action,path,source,zone,edition]=process.argv.slice(2)
if(!path||!source||!['create','export','recover'].includes(action))throw Error(
  'Usage: node lab/package.mjs create new.sqlite "Fair name" zone edition | recover new.sqlite archive.json | export existing.sqlite new.json')
if(action==='export'){
  closeSync(openSync(path,'r'))
  const db=sqlite(path)
  try{
    const [row]=await db.all('SELECT initial FROM organization')
    const state=await repository(db,JSON.parse(row.initial).id).read()
    const pair=install(state.base)
    pair.cloud=state
    pair.site=structuredClone(state)
    pair.review=(await db.all('SELECT request FROM review ORDER BY rowid')).map(r=>JSON.parse(r.request))
    const file=await snapshot(pair)
    await restoreCopy(file)
    writeFileSync(source,JSON.stringify(file),{flag:'wx',mode:0o600})
  }finally{db.close()}
}else{
  const pair=action==='create'?install(provision(source,zone,edition,'practice',profiles.Enterprise)):
    await restoreCopy(JSON.parse(readFileSync(source,'utf8')))
  closeSync(openSync(path,'wx',0o600))
  const db=sqlite(path)
  try{
    const store=repository(db,pair.cloud.base.id)
    await db.run('BEGIN IMMEDIATE')
    await store.create(pair.cloud.base)
    for(const entry of pair.cloud.journal)await db.run('INSERT INTO journal VALUES(?,?,?)',
      entry.cmd.revision+1,entry.cmd.operation,JSON.stringify(entry))
    for(const entry of pair.review)await db.run('INSERT INTO review VALUES(?)',JSON.stringify(entry))
    assert.deepEqual((await store.read()).head,pair.cloud.head)
    await db.run('COMMIT')
  }finally{db.close()}
}
console.log('Verified',action)
