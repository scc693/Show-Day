import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {full} from '../public/fair.js'
import {pack} from '../public/package.js'
import {fixture} from '../tools/fixture.js'
import {replaceOffline} from '../tools/replacement.js'

function target(t){
  const dir=mkdtempSync(join(tmpdir(),'showday-recovery-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return join(dir,'isolated')
}
test('full recovery survives interrupted decisions and repeated completion',async t=>{
  const path=target(t),bytes=await pack(full(fixture(2500)))
  let batches=0
  function afterBatch({key,size,records}){
    batches++
    assert.ok(records<=100 && size<=128*1024)
    if(key==='decisions')throw Error('interruption')
  }
  await assert.rejects(replaceOffline(bytes,path,{afterBatch}),/interruption/)
  await assert.rejects(replaceOffline(bytes,path),/EEXIST/)
  await assert.rejects(replaceOffline(await pack(full(fixture(20))),path,{resume:true}),/original package/)
  const result=await replaceOffline(bytes,path,{resume:true,afterBatch:batch=>{
    assert.ok(batch.records<=100 && batch.size<=128*1024)
    batches++
  }})
  assert.equal(result.entries,2500)
  assert.equal(result.decisions,10000)
  assert.equal(result.ready,true)
  assert.ok(batches>=225)
  assert.deepEqual(await replaceOffline(bytes,path,{resume:true}),result)
  t.diagnostic(batches+' batches including interrupted run')
})
test('reconciliation refuses changed rows before ready',async t=>{
  const path=target(t),bytes=await pack(full(fixture(20)))
  await assert.rejects(replaceOffline(bytes,path,{afterBatch:({key})=>{
    if(key==='rows')throw Error('pause')
  }}),/pause/)
  const db=new DatabaseSync(join(path,'replacement.sqlite'))
  t.after(()=>db.close())
  db.exec("UPDATE entries SET description='changed'")
  await assert.rejects(replaceOffline(bytes,path,{resume:true}),/Reconciliation/)
  assert.equal(db.prepare('SELECT ready FROM recovery_progress').get().ready,0)
  assert.equal(db.prepare('SELECT count(*) n FROM events').get().n,0)
})

test('a mismatched SQLite key must not pass reconciliation even if the JSON matches',async t=>{
  const path=target(t),bytes=await pack(full(fixture(20)))
  await assert.rejects(replaceOffline(bytes,path,{afterBatch:({key})=>{
    if(key==='decisions')throw Error('pause')
  }}),/pause/)
  const db=new DatabaseSync(join(path,'replacement.sqlite'))
  t.after(()=>db.close())
  db.exec("UPDATE decisions SET id='changed' WHERE rowid=1")
  await assert.rejects(replaceOffline(bytes,path,{resume:true}),/Reconciliation/)
  assert.equal(db.prepare('SELECT ready FROM recovery_progress').get().ready,0)
})
