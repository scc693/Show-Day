// Seed valid issuance histories directly to exclude setup and replay from timings.
import assert from 'node:assert/strict'
import {fixture,request,ticket} from './suite-fixture.mjs'
import {command} from '../src/domain.ts'
import {hash} from '../server/objects.mjs'
const {sql,store,api}=fixture()
const fair=await store.create('Gate','UTC','2027','owner',['tickets'])
const gate=api(fair)
const state=JSON.parse(sql.prepare('SELECT initial FROM suite_fairs').get().initial)
const insert=sql.prepare('INSERT INTO suite_operations VALUES(?,?,?,?,?,?)')
const record=sql.prepare('INSERT INTO suite_records VALUES(?,?,?,?)')
const advance=sql.prepare('UPDATE suite_fairs SET head=? WHERE fair=?')
const ctx={host:'cloud',account:'owner',now:Date.UTC(2027,6,1)}
let issued=0
for(const count of [1000,10000,100000]){
  const targets=[]
  sql.exec('BEGIN')
  while(issued<count){
    const fields={...ticket,code:'T'+issued}
    const cmd=command(state,{type:'add',module:'tickets',fields})
    const id=cmd.operation
    const receipt={operation:id,revision:++state.revision,account:'owner',action:'add',target:id,at:ctx.now,epoch:1}
    insert.run(fair,state.revision,id,await hash(JSON.stringify(cmd)),JSON.stringify({ctx,cmd}),JSON.stringify(receipt))
    record.run(fair,id,issued++,JSON.stringify({id,module:'tickets',edition:state.edition,status:'Issued',data:{...fields,remaining:'1'}}))
    const {rows,audit,...head}=state
    advance.run(JSON.stringify(head),fair)
    if(issued>count-100)targets.push(id)
  }
  sql.exec('COMMIT')
  const times=[]
  for(const code of targets){
    const req=request(command(state,{type:'scan',code}))
    const start=performance.now()
    const receipt=await gate.execute(req)
    times.push(performance.now()-start)
    assert.equal(receipt.revision,++state.revision)
    assert.equal(receipt.target,code)
  }
  times.sort((a,b)=>a-b)
  console.log({issued,operations:state.revision,samples:times.length,medianMs:times[49].toFixed(3),p95Ms:times[94].toFixed(3)})
}
sql.close()
