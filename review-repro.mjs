// Run with Node 24 from the branch root. All fixtures are synthetic and in memory.
// Regression checks for the five findings (also run review-tabs.py).
import assert from 'node:assert/strict'
import {provision,command,rows,expectedCash} from './src/domain.ts'
import {install,append,sync} from './src/replica.ts'
import {snapshot,restoreCopy} from './src/backup.ts'
import {keys} from './src/catalog.ts'
const pair=install(provision('Sample','UTC','2026','practice',keys))
const state=()=>pair.cloud.head
const write=change=>append(pair.cloud,{cmd:command(state(),change),ctx:{account:'practice',host:'cloud',now:Date.UTC(2026,6,1)}}).target
const add=(module,fields,file)=>write({type:'add',module,fields,file})
const step=id=>write({type:'step',id})
const lot=add('facilities',{kind:'Parking lot',name:'Lot',capacity:'1',details:'West',x:'5',y:'5',published:'Published'})
add('parking',{lot,code:'ABC',vehicle:'Car'})
const ticket={kind:'Day',method:'Cash',price:'10',uses:'1',code:'A1',validFrom:'2026-01-01',validTo:'2026-12-31'}
const old=add('tickets',ticket)
write({type:'edition',name:'2027'})
assert.equal(rows(state(),'parking').length,0)
step(lot)
const next=add('tickets',{...ticket,validFrom:'2026-07-01'})
write({type:'replace',id:next,value:'B1'})
const replacement=rows(state(),'tickets').at(-1).id
for(const code of [old,next,ticket.code])assert.throws(()=>write({type:'scan',code}))
assert.equal(write({type:'scan',code:replacement}),replacement)
const stand=add('stands',{name:'Cafe',operator:'Sam',opening:'9999999.99'})
const product=add('products',{stand,name:'Cup',price:'1',quantity:'2'})
add('sales',{product,quantity:'1',method:'Cash'})
const total=(expectedCash(state(),rows(state(),'stands')[0])/100).toFixed(2)
write({type:'count',id:stand,value:total})
assert.equal(rows(state(),'stands')[0].data.variance,'0.00')
const file={name:'test.txt',base64:Buffer.alloc(1024*1024,65).toString('base64')}
for(let i=0;i<13;i++)add('documents',{name:'File '+i,owner:'Sam',expiry:'2027-01-01',reference:'Test'},file)
sync(pair)
const backup=await snapshot(pair)
assert.ok(Buffer.byteLength(JSON.stringify(backup))<32*1024*1024)
const legacy=structuredClone({...pair.cloud,review:[]})
legacy.journal.find(e=>e.cmd.change.type==='scan').cmd.change.code='B1'
const payload=JSON.stringify(legacy)
assert.ok(Buffer.byteLength(payload)>32*1024*1024)
const digest=Buffer.from(await crypto.subtle.digest('SHA-256',Buffer.from(payload))).toString('hex')
for(const input of [backup,{format:'show-day/2.0-lab',payload,digest}]){
  const copy=await restoreCopy(input)
  const files=rows(copy.cloud.head,'documents')
  assert.equal(files.length,13)
  assert.ok(files.every(r=>r.file.base64===file.base64))
}
console.log('Rollover, passes, cash and both backup formats passed')
