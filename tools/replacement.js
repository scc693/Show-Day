// Offline replacement rehearsal. Never connects to an existing application DB.
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,mkdirSync,openSync,closeSync,lstatSync} from 'node:fs'
import {join} from 'node:path'
import {sharedArchiveLimit} from '../public/fair.js'
import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {recover,tables} from '../public/fair.js'
import {unpack} from '../public/package.js'
import {snapshot} from '../server/db.js'

const order=['locations','rows',...tables.slice(1)]
const migrations=['0001_fair','0002_operations','0003_decisions','0004_vendors','0005_receipts']
function atomic(db,run){
  db.exec('BEGIN IMMEDIATE')
  try{
    const result=run()
    db.exec('COMMIT')
    return result
  }catch(e){db.exec('ROLLBACK');throw e}
}
function writer(db,key){
  if(key!=='rows'){
    const insert=db.prepare('INSERT INTO '+key+'(id,data) VALUES(?,?)')
    return item=>insert.run(item.id,JSON.stringify(item))
  }
  const person=db.prepare('INSERT INTO exhibitors VALUES(?,?,?) ON CONFLICT(person) DO NOTHING')
  const entry=db.prepare(`INSERT INTO entries(tag,person,division,dept,class_name,lot,entry,description,
    award,position,id,station,status,reason,origin) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
  return (r,i)=>{
    person.run(r.person,r.fullname,r.address)
    entry.run(r.tag,r.person,r.division,r.group,r.section,r.lot,r.entry,r.description,
      r.award,-i,r.id,r.station,r.status,r.reason,r.origin)
  }
}
async function verify(db,expected,generation,ready){
  const adapter={batch:ops=>ops.map(stmt=>({results:stmt.all().map(row=>({...row}))}))}
  // snapshot also binds an absent receipt ID. Keep the adapter read only.
  adapter.prepare=sql=>({all:()=>db.prepare(sql).all(),bind:(...args)=>({all:()=>db.prepare(sql).all(...args)})})
  const state=await snapshot(adapter)
  const count=table=>db.prepare('SELECT count(*) n FROM '+table).get().n
  const revision=ready?1:0
  if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok' ||
    db.prepare('PRAGMA foreign_key_check').get() || count('receipts') || count('events')!==revision ||
    state.revision!==revision || count('exhibitors')!==new Set(expected.rows.map(r=>r.person)).size ||
    db.prepare('SELECT generation FROM fair_generation WHERE singleton=1').get()?.generation!==generation)
    throw Error('Replacement integrity mismatch.')
  if(ready){
    const event=state.history.pop()
    const audit=db.prepare('SELECT actor,action,summary FROM events WHERE revision=1').get()
    const hash=db.prepare('SELECT hash FROM recovery_progress').get().hash
    if(event?.action!=='recover' || event.actor!=='isolated-recovery' || event.affected!==hash ||
      audit.actor!==event.actor || audit.action!==event.action || JSON.parse(audit.summary).affected!==hash)
      throw Error('Missing recovery event.')
  }
  for(const key of order){
    if(!isDeepStrictEqual(state[key],expected[key]))throw Error('Reconciliation failed for '+key)
  }
}

export async function replaceOffline(bytes,directory,{resume=false,afterBatch=()=>{}}={}){
  const archive=await unpack(bytes)
  const data=recover(archive,{local:true})
  const hash=createHash('sha256').update(bytes).digest('hex')
  const path=join(directory,'replacement.sqlite')
  if(!resume){
    mkdirSync(directory,{mode:0o700})
    closeSync(openSync(path,'wx',0o600))
  }else if(!lstatSync(directory).isDirectory() || !lstatSync(path).isFile())throw Error('Invalid recovery path.')
  const db=new DatabaseSync(path)
  try{
    db.exec('PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL')
    if(!resume)atomic(db,()=>{
      for(const name of migrations)db.exec(readFileSync(new URL('../migrations/'+name+'.sql',import.meta.url),'utf8'))
      db.exec('CREATE TABLE recovery_progress(hash TEXT PRIMARY KEY,generation TEXT,step INTEGER,offset INTEGER,ready INTEGER) STRICT')
      db.prepare('INSERT INTO recovery_progress SELECT ?,generation,0,0,0 FROM fair_generation').run(hash)
    })
    const progress=db.prepare('SELECT * FROM recovery_progress WHERE hash=?')
    for(;;){
      const batch=atomic(db,()=>{
        const checkpoint=progress.get(hash)
        if(!checkpoint)throw Error('Resume requires the original package.')
        const {step,offset}=checkpoint
        if(step===order.length)return
        const key=order[step],list=data[key],write=writer(db,key)
        let end=offset,size=0
        while(end<list.length && end-offset<100){
          const n=Buffer.byteLength(JSON.stringify(list[end]))
          if(n>128*1024)throw Error('Recovery record too large.')
          if(size+n>128*1024)break
          write(list[end],end)
          size+=n
          end++
        }
        const done=end===list.length
        db.prepare('UPDATE recovery_progress SET step=?,offset=? WHERE hash=?').run(done?step+1:step,done?0:end,hash)
        return {key,records:end-offset,size}
      })
      if(!batch)break
      afterBatch(batch)
    }
    db.exec('BEGIN IMMEDIATE')
    try{
      const {generation,ready}=progress.get(hash)
      await verify(db,data,generation,ready)
      if(!ready){
        const event={id:crypto.randomUUID(),actor:'isolated-recovery',action:'recover',
          time:new Date().toISOString(),affected:hash,reason:''}
        writer(db,'history')(event)
        db.prepare('INSERT INTO events(revision,actor,action,summary) VALUES(1,?,?,?)')
          .run(event.actor,event.action,JSON.stringify({affected:hash,reason:''}))
        db.exec('UPDATE recovery_progress SET ready=1')
        await verify(db,data,generation,true)
      }
      db.exec('COMMIT')
      return {generation,entries:data.rows.length,decisions:data.decisions.length,ready:true}
    }catch(e){db.exec('ROLLBACK');throw e}
  }finally{db.close()}
}

// Explicit command-line entry point. No live database URL or activation option.
if(import.meta.main){
  const [mode,file,directory,...other]=process.argv.slice(2)
  if(!['start','resume'].includes(mode) || !directory || other.length)
    throw Error('Usage: node tools/replacement.js start|resume package.sdz isolated-directory')
  const source=lstatSync(file)
  if(!source.isFile() || source.size>sharedArchiveLimit)throw Error('Invalid package file.')
  const result=await replaceOffline(readFileSync(file),directory,{resume:mode==='resume'})
  console.log(JSON.stringify(result))
}
