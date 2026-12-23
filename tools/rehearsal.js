// Synthetic, offline sizing and recovery check. No URL, login, or remote binding.
import assert from 'node:assert/strict'
import {database} from '../tests/database.js'
import {change,snapshot} from '../server/db.js'
import {initial,transition,full,recover,visible} from '../public/fair.js'
import {admin,id,fixture} from './fixture.js'
import {maxBytes} from '../public/backup.js'
import {validate} from '../public/rules.js'
import {reconcile} from '../public/reports.js'

const bytes=data=>Buffer.byteLength(JSON.stringify(data))

if(process.argv[2]==='--browser-fixture'){
  process.stdout.write(JSON.stringify(full(fixture(2500))))
}else for(const size of [20,500,2500]){
  const state=fixture(size)
  const {classes,people}=reconcile(state.rows)
  assert.equal(people.length,Math.min(size,150))
  assert.equal(classes.length,6)
  assert.equal(people.reduce((sum,p)=>sum+p.winners,0),18)
  assert.equal(classes.reduce((sum,c)=>sum+c.noAward,0),size-18)
  assert.equal(people.reduce((sum,p)=>sum+p.potentialUSD,0),36)
  if(size===2500)assert.throws(()=>validate([...state.rows,{...state.rows[0],tag:'99999'}]),/2,500/)
  const archive=full(state)
  const stats={entries:size,decisions:state.decisions.length,archiveBytes:bytes(archive),
    adminBytes:bytes(visible(state,admin)),deskBytes:bytes(visible(state,{role:'desk',id:id(2)})),
    recorderBytes:bytes(visible(state,{role:'judge',id:id(10)}))}
  if(stats.archiveBytes<=maxBytes){
    const db=database(),start=performance.now()
    await change(db,admin,{action:'recover',revision:0,archive})
    const restored=await snapshot(db)
    stats.localRestoreAndReadMs=Math.round(performance.now()-start)
    for(const [key,expected] of Object.entries(archive.data)){
      // A successful restore appends a new history event.
      const actual=key==='history'?restored[key].slice(0,-1):restored[key]
      assert.deepEqual(actual,JSON.parse(JSON.stringify(expected)))
    }
    db.d.close()
    stats.recovery='verified'
  }else{
    assert.throws(()=>recover(archive),/6 MiB/)
    const start=performance.now()
    const local=transition(initial(),admin,{action:'recover',archive},{local:true})
    stats.localRestoreAndReadMs=Math.round(performance.now()-start)
    local.history.pop()
    assert.deepEqual(full(local).data,archive.data)
    stats.recovery='verified locally only, exceeds shared 6 MiB'
  }
  console.log(JSON.stringify(stats))
}
