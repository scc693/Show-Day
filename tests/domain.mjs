import test from 'node:test'
import assert from 'node:assert/strict'
import {keys,profiles,expand} from '../src/catalog.ts'
import {uid,apply,provision,command,portal,rows,view,expectedCash} from '../src/domain.ts'
import {instant} from '../src/time.ts'
import {install,active,append,transfer,replicate,sync,submitRequest} from '../src/replica.ts'
import {sqlite,repository,d1} from '../lab/store.mjs'
import {handle} from '../lab/api.mjs'
import {decodeArchive,searchArchive} from '../public/history.js'
import {csv,archive} from '../public/backup.js'
import {full,initial} from '../public/fair.js'
import {pack} from '../public/package.js'

const now=Date.parse('2027-08-01T16:00Z')
const owner={account:'owner',host:'cloud',now}
const fair=()=>provision('Fir','America/Los_Angeles','2027','owner',profiles.Enterprise)
function desk(){
  let s=fair()
  function run(change,account='owner'){
    s=apply(s,{...owner,account},command(s,change))
    return s.audit.at(-1).target
  }
  return {run,state:()=>s,add:(module,fields,account)=>run({type:'add',module,fields},account),
    move:(id,type='step',value,account)=>run({type,id,value},account),
    role:(account,role,modules=[])=>run({type:'access',account,role,modules})}
}
const place={name:'A',kind:'Building',capacity:'1',details:'North',x:'20',y:'50',published:'Published'}
const when={start:'2027-08-03T12:00',end:'2027-08-03T14:00'}
const contact={name:'Sam',contact:'Private'}
const rental=facility=>({...when,facility,...contact,reason:'Wedding'})
const event=facility=>({...when,facility,name:'Gathering',repeat:'1',setup:'10',cleanup:'15',published:'Published'})
const ticket={kind:'Day',price:'7.00',uses:'1',method:'Cash',code:'T01',validFrom:'2027-08-01',validTo:'2027-08-02'}

test('dependency closure, public projection, disabled holds, adjacency, rollback of weekly series',()=>{
  assert.deepEqual(expand(['rentals']),['facilities','rentals'])
  const {add,state,move,run}=desk()
  const a=add('facilities',place)
  add('facilities',{...place,name:'Secret',published:'Private'})
  const id=add('rentals',rental(a))
  move(id)
  run({type:'configure',enabled:['events']})
  assert.throws(()=>add('events',event(a)),/Already booked/)
  assert.throws(()=>add('events',{...event(a),start:'2027-08-03T14:00',end:'2027-08-03T16:00'}),/Already booked/)
  assert.throws(()=>add('events',{...event(a),start:'2027-07-27T12:00',end:'2027-07-27T13:00',repeat:'2'}),/Already booked/)
  assert.equal(rows(state(),'events').length,0)
  add('events',{...event(a),start:'2027-08-03T14:10',end:'2027-08-03T16:00'})
  assert.equal(portal(state()).events.length,1)
  assert.equal(portal(state()).places.length,1)
  assert.doesNotMatch(JSON.stringify(portal(state())),/Private|Secret|Wedding/)
  run({type:'configure',enabled:keys})
  move(id,'cancel')
  assert.equal(rows(state(),'rentals')[0].status,'Cancelled')
})
test('invalid times and DST gaps or folds fail closed',()=>{
  for(const v of ['2027-02-30T10:00','2027-11-07T01:30','2027-03-14T02:15'])
    assert.throws(()=>instant(v,'America/Los_Angeles'))
})
test('one gate admission, void and replacement, lot capacity',()=>{
  const {role,run,add,move,state}=desk()
  role('gate','Gate attendant')
  const pass=add('tickets',ticket)
  move(pass,'replace','T02')
  const replacement=state().rows.at(-1).id
  assert.throws(()=>run({type:'scan',code:pass},'gate'))
  run({type:'scan',code:replacement},'gate')
  assert.throws(()=>run({type:'scan',code:replacement},'gate'))
  assert.throws(()=>add('tickets',{...ticket,code:'test'},'gate'))
  assert.equal(view(state(),'gate','tickets')[0].data.price,undefined)
  const lot=add('facilities',{...place,kind:'Parking lot'})
  const a=add('parking',{lot,vehicle:'Car',code:'A'})
  const b=add('parking',{lot,vehicle:'Van',code:'B'})
  move(a)
  assert.throws(()=>move(b),/Lot full/)
  move(a)
  move(b)
})
test('assigned judging privacy, return history, revoked role and new edition',()=>{
  const {role,state,add,run,move}=desk()
  role('judge','Judge')
  role('other','Judge')
  const category=add('classes',{name:'Pies',division:'Adult',lot:'Apple',judge:'judge',premium:'1.00'})
  const exhibitor=add('exhibitors',{...contact,number:'0101'})
  const id=add('exhibits',{tag:'07002',table:'A',category,exhibitor,name:'Pie'})
  move(id)
  assert.deepEqual(view(state(),'other','exhibits'),[])
  assert.deepEqual(view(state(),'judge','exhibits')[0].data,{tag:'07002',table:'A',award:''})
  assert.throws(()=>move(id,'judge','First','other'))
  move(id,'judge','First','judge')
  move(id,'return')
  move(id,'judge','Second','judge')
  move(id)
  role('judge','Remove')
  assert.throws(()=>view(state(),'judge','exhibits'))
  run({type:'edition',name:'2028'})
  assert.equal(rows(state(),'exhibits').length,0)
  assert.equal(state().decisions.length,3)
  assert.equal(state().rows.find(x=>x.id===id).data.award,'Second')
})
test('stock, sales, cents, void and supervisor review',()=>{
  const {role,add,move,state}=desk()
  role('Pat','Concession operator')
  const stand=add('stands',{operator:'Pat',name:'Buns',opening:'15.01'})
  const product=add('products',{stand,name:'Roll',price:'1.10',quantity:'4'})
  const sale={product,method:'Cash',quantity:'3'}
  const id=add('sales',sale,'Pat')
  assert.throws(()=>add('sales',sale,'Pat'),/stock/)
  assert.equal(expectedCash(state(),rows(state(),'stands')[0]),1831)
  move(id,'step','','Pat')
  assert.equal(rows(state(),'products')[0].data.quantity,'4')
  move(stand,'count','15.00','Pat')
  assert.equal(rows(state(),'stands')[0].data.variance,'-0.01')
  assert.throws(()=>move(stand,'step','','Pat'))
  move(stand)
  assert.throws(()=>add('sales',sale,'Pat'))
})
test('exclusive site authority, queued requests, interrupted journal, expiry and explicit return',()=>{
  const p=install(fair())
  const log=(module,fields)=>append(active(p),{ctx:{...owner,host:active(p).head.authority},cmd:command(active(p).head,{type:'add',module,fields})})
  const id=log('facilities',place).target
  const old=command(p.cloud.head,{type:'configure',enabled:[]})
  p.window={start:now,end:now+500}
  transfer(p,'owner',now)
  p.online=false
  assert.throws(()=>append(p.cloud,{ctx:owner,cmd:old}),/fenced/)
  const op=uid()
  submitRequest(p,rental(id),now,op)
  submitRequest(p,rental(id),now,op)
  assert.equal(p.pending.length,1)
  log('events',event(id))
  log('tickets',ticket)
  assert.throws(()=>transfer(p,'owner',now+999))
  assert.equal(p.site.head.authority,'site')
  p.online=true
  replicate(p.site,p.cloud,1)
  assert.equal(p.cloud.head.revision,p.site.head.revision-1)
  sync(p)
  sync(p)
  assert.equal(p.pending.length,0)
  assert.equal(rows(p.cloud.head,'rentals').length,1)
  assert.equal(rows(p.site.head,'rentals')[0].status,'Requested')
  transfer(p,'owner',now+999)
  assert.deepEqual(p.cloud.head,p.site.head)
  assert.equal(p.cloud.head.authority,'cloud')
  assert.throws(()=>append(p.cloud,{ctx:owner,cmd:old}),/fenced/)
})
for(const kind of ['sqlite','mock D1'])test(kind+' · isolated binding, receipts, idempotency, race, API permissions',async()=>{
  const local=sqlite()
  try{
    const db=kind==='sqlite'?local:d1({prepare:sql=>({bind:(...args)=>({
      all:async()=>({results:await local.all(sql,...args)}),run:()=>local.run(sql,...args)
    })})})
    const base=fair()
    const repo=repository(db,base.id)
    await repo.create(base)
    await assert.rejects(repository(db,uid()).read(),/binding/)
    const cmd=command(base,{type:'add',module:'tickets',fields:ticket})
    const receipt=await repo.execute(owner,cmd)
    assert.deepEqual(await repo.execute(owner,cmd),receipt)
    assert.deepEqual(await repo.receipt('owner',cmd.operation),receipt)
    await assert.rejects(repo.execute(owner,{...cmd,change:{type:'configure',enabled:[]}}),/reused/)
    const {head}=await repo.read()
    const scan=()=>repo.execute(owner,command(head,{type:'scan',code:cmd.operation}))
    const result=await Promise.allSettled([scan(),scan()])
    assert.equal(result.filter(r=>r.status==='fulfilled').length,1)
    const session={...owner,fair:base.id}
    const read=(route,ctx)=>handle(new Request('http://localhost/api/v2/'+route),repo,ctx)
    assert.equal((await read('tickets')).status,403)
    assert.equal((await read('session',{...session,fair:uid()})).status,403)
    assert.equal((await read('public')).status,200)
    assert.equal((await (await read('tickets',session)).json())[0].status,'Used')
  }finally{local.close()}
})
test('historical exports preserve zeroes and reject package corruption',async()=>{
  const r={tag:'07002',person:'001',fullname:'Sample',address:'Practice',division:'Open',group:'01 · Horticulture',section:'Fruit',lot:'01 · Apples',entry:'Apple',description:'Red',award:''}
  const archiveData=full(initial([r]))
  const raw=new TextEncoder().encode(csv([r]))
  const sdz=await pack(archiveData)
  for(const [ext,data] of Object.entries({sdz,json:JSON.stringify(archiveData),csv:raw,zip:archive(raw)})){
    const file=await decodeArchive(new File([data],'lab.'+ext),'2026')
    assert.equal(searchArchive([file],'07002')[0].person,'001')
  }
  sdz[5]^=1
  await assert.rejects(decodeArchive(new File([sdz],'bad.sdz'),'2026'))
})

test('disabled rentals during outage leave a manual review record and do not block return',async()=>{
  const {snapshot,restoreCopy}=await import('../src/backup.ts')
  const p=install(provision('Fair','UTC','2027','practice',keys))
  const post=change=>append(active(p),{ctx:{...owner,account:'practice',host:active(p).head.authority},cmd:command(active(p).head,change)})
  const id=post({type:'add',module:'facilities',fields:place}).target
  p.window={start:now,end:now+500}
  transfer(p,'practice',now)
  p.online=false
  submitRequest(p,rental(id),now)
  post({type:'configure',enabled:['facilities']})
  await assert.rejects(snapshot(p))
  p.online=true
  transfer(p,'practice',now)
  assert.equal(p.review.length,1)
  const file=await snapshot(p)
  const copy=await restoreCopy(file)
  assert.notEqual(copy.cloud.head.generation,p.cloud.head.generation)
  assert.notEqual(copy.cloud.head.id,p.cloud.head.id)
  assert.deepEqual(copy.cloud.head.rows,p.cloud.head.rows)
  assert.equal(copy.review.length,1)
  await assert.rejects(restoreCopy({...file,payload:file.payload+' '}))
})

test('facilities, campground checkout, active closures, booths and payment tracking',async()=>{
  const {balances}=await import('../src/reports.ts')
  const {add,state,move,run}=desk()
  const site=add('facilities',{...place,kind:'Campsite'})
  const camp=add('camps',{...when,...contact,facility:site,hookups:'30A'})
  assert.throws(()=>add('closures',{...when,facility:site,name:'Maintenance'}))
  move(camp)
  move(camp)
  add('closures',{...when,facility:site,name:'Maintenance'})
  assert.equal(portal(state(),instant(when.start,state().zone)).places[0].closed,true)
  const booth=add('facilities',{...place,name:'B',kind:'Booth'})
  const vendor={...contact,booth,fee:'50',documents:'Insurance'}
  move(add('vendors',vendor))
  assert.throws(()=>move(add('vendors',{...vendor,name:'Other'})),/allocated/)
  const r=add('rentals',{...rental(site),start:'2027-08-05T12:00',end:'2027-08-05T14:00'})
  move(r)
  assert.throws(()=>move(r))
  move(r,'step','Contract A')
  move(r)
  add('finance',{reference:r,kind:'Charge',amount:'45.25',method:'Invoice'})
  add('finance',{reference:r,kind:'Deposit',amount:'20',method:'Cash'})
  assert.equal(balances(state()).get(r),2525)
  run({type:'brand',brand:{accent:'#345678',name:'New name',editionLabel:'Season'}})
  assert.equal(portal(state()).name,'New name')
})
test('office tasks, personnel, private documents, inventory and vehicles',()=>{
  const {add,state,move,role,run}=desk()
  const job={name:'Repaint',assignee:'Pat',due:'2027-02-01'}
  const project={...job,milestone:'Inspection',dependency:'none'}
  const a=add('projects',project)
  const b=add('projects',{...project,name:'Open',dependency:job.name})
  assert.throws(()=>move(b),/prerequisite/)
  move(a);move(a);move(b)
  const id=add('fleet',{name:'Van',model:'Demo',miles:'20',assigned:'Pat'})
  add('fuel',{vehicle:id,miles:'21',gallons:'5',cost:'16',date:job.due})
  assert.equal(rows(state(),'fleet')[0].data.miles,'21')
  add('maintenance',{...job,asset:'Van',kind:'Repair',cost:'50'})
  const item=add('inventory',{name:'Paint',quantity:'1',minimum:'1',location:'Hall'})
  assert.throws(()=>move(item,'adjust','-2'))
  move(item,'adjust','-1')
  add('personnel',{...contact,department:'Gate',skills:'Entry',availability:'Weekends'})
  const volunteer=add('volunteers',{...contact,contact:'person',skills:'Entry',availability:'Weekends'})
  role('person','Volunteer')
  const shift=add('shifts',{...when,volunteer,name:'Gate'})
  move(shift,'step','','person')
  move(shift,'step','','person')
  add('incidents',{name:'Damaged fence',date:job.due,location:'Gate',followup:'Repair',assignee:'Pat'})
  add('sponsors',{...contact,package:'Gold',benefits:'Passes',amount:'500'})
  run({type:'add',module:'documents',fields:{name:'File',owner:'Pat',expiry:job.due,reference:'A'},file:{name:'a.txt',base64:'SGk='}})
  assert.throws(()=>view(state(),'person','documents'))
  assert.throws(()=>view(state(),'person','incidents'))
  assert.equal(view(state(),'owner','documents')[0].file.name,'a.txt')
})

test('historical storage stays independent and the archive handler requires current office access',async()=>{
  const {historicalStore}=await import('../lab/archive.mjs')
  const s=fair(),db=sqlite(),repo=repository(db,s.id)
  const history=historicalStore(s.id)
  try{
    await repo.create(s)
    const r={tag:'07002',person:'001',fullname:'Sample',address:'Practice',division:'Open',group:'01 · Horticulture',section:'Fruit',lot:'01 · Apples',entry:'Apple',description:'Red',award:''}
    const file=new File([csv([r])],'original.csv')
    await history.importFile(file,'2026')
    await assert.rejects(history.importFile(file,'2026'))
    const read=account=>handle(new Request('http://localhost/api/v2/archive?q=sample'),repo,{...owner,account,fair:s.id},history)
    assert.equal((await (await read('owner')).json())[0].tag,'07002')
    assert.equal((await read('guest')).status,403)
    assert.deepEqual((await repo.read()).head.rows,[])
  }finally{history.close();db.close()}
})
test('vendor allocation expires at rollover while disabled year-round bookings still block archiving',()=>{
  const {add,move,run}=desk()
  const booth=add('facilities',{...place,kind:'Booth'})
  const hall=add('facilities',{...place,name:'Hall'})
  move(add('vendors',{...contact,booth,fee:'10',documents:'Sample'}))
  move(add('rentals',rental(hall)))
  assert.throws(()=>move(booth),/Active commitments/)
  run({type:'configure',enabled:['facilities']})
  run({type:'edition',name:'2028'})
  move(booth)
  assert.throws(()=>move(hall),/Active commitments/)
})
