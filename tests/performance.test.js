import test from 'node:test'
import assert from 'node:assert/strict'
import {sharedDesk} from '../server/db.js'
import {admin,id} from '../tools/fixture.js'
import {sizedDatabase} from './sizing.js'

const origin='https://test.example'
const judge={id:id(10),role:'judge'}
test('shared desk reads full history even for a projected recorder response',async t=>{
  const db=sizedDatabase(20)
  t.after(()=>db.d.close())
  for(const actor of [admin,judge]){
    const stats=await db.measure(()=>sharedDesk(db,actor,origin))
    assert.equal(stats.statements,14)
    const decisions=stats.queries.find(q=>q.tables.includes('decisions'))
    assert.equal(decisions.rows,80)
    assert.match(decisions.plan.join(),/SCAN decisions/)
  }
})
