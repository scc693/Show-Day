// Run with Node 24 from the branch root. All fixtures are synthetic and in memory.
// Assertions describe the observed defects at 1e71c1a, so invert them for regression tests.
import assert from 'node:assert/strict'
import {provision,command,rows,expectedCash} from './src/domain.ts'
import {install,append,sync} from './src/replica.ts'
import {snapshot} from './src/backup.ts'
import {keys} from './src/catalog.ts'
const pair=install(provision('Sample','UTC','2026','practice',keys))
const state=()=>pair.cloud.head
const write=change=>append(pair.cloud,{cmd:command(state(),change),ctx:{account:'practice',host:'cloud',now:Date.UTC(2026,6,1)}}).target
const add=(module,fields,file)=>write({type:'add',module,fields,file})
const step=id=>write({type:'step',id})
const lot=add('facilities',{kind:'Parking lot',name:'Lot',capacity:'1',details:'West',x:'5',y:'5',published:'Published'})
add('parking',{lot,code:'ABC',vehicle:'Car'})
const ticket={kind:'Day',method:'Cash',price:'10',uses:'1',code:'A1',validFrom:'2026-01-01',validTo:'2026-12-31'}
add('tickets',ticket)
write({type:'edition',name:'2027'})
assert.equal(rows(state(),'parking').length,0)
assert.throws(()=>step(lot),/Active commitments/)
console.log('Hidden permit blocks archiving lot')
const next=add('tickets',{...ticket,validFrom:'2026-07-01'})
assert.equal(write({type:'scan',code:ticket.code}),next)
console.log('Previous barcode consumes new pass')
const stand=add('stands',{name:'Cafe',operator:'Sam',opening:'9999999.99'})
const product=add('products',{stand,name:'Cup',price:'1',quantity:'2'})
add('sales',{product,quantity:'1',method:'Cash'})
const total=(expectedCash(state(),rows(state(),'stands')[0])/100).toFixed(2)
assert.throws(()=>write({type:'count',id:stand,value:total}),/amount/)
console.log('Correct drawer total rejected',total)
const file={name:'test.txt',base64:Buffer.alloc(1024*1024,65).toString('base64')}
for(let i=0;i<13;i++)add('documents',{name:'File '+i,owner:'Sam',expiry:'2027-01-01',reference:'Test'},file)
sync(pair)
const bytes=Buffer.byteLength(JSON.stringify(await snapshot(pair)))
assert.ok(bytes>32*1024*1024)
console.log('Valid backup exceeds recovery limit',bytes)
