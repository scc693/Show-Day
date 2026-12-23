import {test} from 'node:test'
import assert from 'node:assert/strict'
import {database} from './database.js'
import {snapshot,change,visible} from '../server/db.js'
import {catalog} from '../public/catalog.js'

const admin={id:'office',role:'admin'},dana={id:'dana',role:'judge'},sam={id:'sam',role:'judge'}
const category={division:'Adult',group:'Sewing',section:'Class 4 - Quilts'}
const quilt={...category,tag:'07002',person:'001',fullname:'Pat',address:'Here',entry:'Quilt',description:'Private',lot:'D. Paper Pieced / 2 · Lap'}
function fixture(){
  const db=database()
  let s
  const run=async(op,actor=admin)=>s=await change(db,actor,{revision:s?.revision||0,...op})
  return {db,run,get s(){return s}}
}
test('twenty entries across three departments, linked correction and duplicate',async()=>{
  const f=fixture()
  for(let i=0;i<20;i++){
    const group=['Sewing','Baking','Flowers and Horticulture'][i%3],section=Object.keys(catalog[group])[0]
    await f.run({action:'save',row:i?{...quilt,tag:String(10000+i),group,section,lot:catalog[group][section][0]}:quilt})
  }
  await assert.rejects(f.run({action:'save',row:quilt}),/already/)
  await f.run({action:'person',person:'001',fullname:'New',address:'Here'})
  const s=await snapshot(f.db)
  assert.equal(s.rows.length,20)
  assert.ok(s.rows.every(r=>r.fullname==='New'))
  assert.equal(s.rows.at(-1).tag,'07002')
})
const interval={start:'2099-08-01T10:00',end:'2099-08-01T11:00'}
async function staffed(){
  const f=fixture()
  await f.run({action:'location',name:'Table 4',kind:'Table'})
  for(const account of ['dana','sam','lee'])await f.run({action:'staff',name:account,group:'Sewing',account,
    active:true,trained:true,...interval,...(account==='sam'?{start:'2099-08-01T10:30'}:{})})
  await f.run({action:'judge',name:'Jo',group:'Sewing',...interval})
  const station=f.s.locations[0].id
  await f.run({action:'session',...category,...interval,station,judge:f.s.judges[0].id,response:'Confirmed',published:true,claimable:true,capacity:1})
  await f.run({action:'save',row:quilt,station})
  return f
}
test('numbered seat race, partial availability, paused account and anonymous queue',async()=>{
  const f=await staffed(),op={action:'claim',session:f.s.sessions[0].id,revision:f.s.revision}
  await assert.rejects(f.run(op,sam),/availability/)
  const results=await Promise.allSettled([dana,{...sam,id:'lee'}].map(a=>change(f.db,a,op)))
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1)
  const s=await snapshot(f.db)
  assert.equal(s.seats.length,1)
  const p=s.staff.find(x=>x.id===s.seats[0].staff),actor={...dana,id:p.account}
  const view=visible(s,actor)
  assert.equal(view.rows.length,1)
  assert.doesNotMatch(JSON.stringify(view),/Pat|Private|fullname|address|person/)
  await change(f.db,admin,{...p,action:'staff',active:false,revision:s.revision})
  const paused=await snapshot(f.db); assert.throws(()=>visible(paused,actor))
})
async function judged(release=true){
  const f=await staffed(),session=f.s.sessions[0].id
  await f.run({action:'claim',session},dana)
  const step=(action,data={},actor=admin,r=f.s.rows[0])=>f.run({action,id:r.id,version:f.s.decisions.findLast(d=>d.exhibit===r.id)?.version||0,...data},actor)
  const submit=async choice=>{
    await step('draft',{choice,session},dana)
    await assert.rejects(step('submit',{version:0,choice,tag:quilt.tag,readBack:true},dana))
    await step('submit',{choice,tag:quilt.tag,readBack:true},dana)
  }
  await submit('First')
  assert.equal(f.s.rows[0].award,'')
  await step('return',{reason:'Correction'})
  await submit('Second')
  await step('review')
  if(release)await step('release',{confirm:true})
  return {f,step,session}
}
test('fresh read-back, release, atomic duplicate placing and corrected ID',async()=>{
  const {f,step,session}=await judged()
  const r=f.s.rows[0]
  assert.equal(r.award,'Second')
  const tag='07003',choice='Second'
  await f.run({action:'save',row:{...quilt,tag},station:r.station})
  await step('draft',{session,choice},dana)
  await step('submit',{tag,choice,readBack:true},dana)
  await step('review')
  await assert.rejects(step('release',{confirm:true}),/taken/)
  assert.deepEqual(await snapshot(f.db),f.s)
  await f.run({action:'save',original:r.tag,row:{...r,tag:'07004'},clear:true})
  const corrected=(await snapshot(f.db)).rows[1]
  assert.equal(corrected.id,r.id)
  assert.equal(corrected.station,r.station)
  assert.equal(corrected.award,'')
  assert.equal(f.s.decisions.at(-1).state,'Reopened')
})
async function hall(){
  const {f}=await judged()
  for(const name of ['Table 5','B2','B3'])await f.run({action:'location',name,kind:name.startsWith('B')?'Booth':'Table'})
  await f.run({action:'move',id:f.s.sessions[0].id,station:f.s.locations[1].id,confirm:true})
  for(const name of ['Prairie Thread','Other'])await f.run({action:'vendor',name,response:name==='Other'?'Invited':'Confirmed',arrived:name!=='Other'})
  for(const i of [0,1])await f.run({action:'reserve',vendor:f.s.vendors[i].id,booth:f.s.locations[2+i].id,state:i?'Held':'Assigned'})
  return f
}
test('atomic move and independent vendor reservation',async()=>{
  const f=await hall()
  await assert.rejects(f.run({action:'reserve',vendor:f.s.vendors[1].id,booth:f.s.locations[2].id,state:'Held'}),/reserved/)
  const s=await snapshot(f.db)
  assert.equal(s.sessions[0].station,s.rows[0].station)
  assert.equal(s.rows[0].award,'Second')
  assert.equal(s.seats.length,1)
  assert.equal(s.reservations.length,2)
  assert.equal(s.vendors[1].response,'Invited')
})
import {full} from '../public/fair.js'
test('full recovery retains links and requires new identity verification',async()=>{
  const f=await hall()
  await f.run({action:'save',row:{...quilt,tag:'07009'},station:f.s.locations[1].id})
  await f.run({action:'draft',id:f.s.rows[0].id,version:0,session:f.s.sessions[0].id,choice:'Third'},dana)
  const archive=full(f.s),g=fixture()
  console.log('Full fixture bytes',Buffer.byteLength(JSON.stringify(archive)))
  const bad=structuredClone(archive)
  bad.data.reservations[0].vendor='missing'
  await assert.rejects(g.run({action:'recover',archive:bad}))
  assert.equal((await snapshot(g.db)).revision,0)
  await g.run({action:'recover',archive})
  const s=await snapshot(g.db)
  assert.deepEqual(s.rows,f.s.rows)
  assert.deepEqual(s.decisions,f.s.decisions)
  assert.deepEqual(s.reservations,f.s.reservations)
  assert.deepEqual(s.seats,f.s.seats)
  assert.ok(s.staff.every(x=>!x.active && !x.account))
  await assert.rejects(g.run({action:'recover',archive}),/empty/)
})
test('handoff is pending until accepted and transfers draft without read-back',async()=>{
  const f=await staffed(),session=f.s.sessions[0].id,lee={...dana,id:'lee'}
  await f.run({action:'claim',session},dana)
  await f.run({action:'draft',session,id:f.s.rows[0].id,choice:'First',version:0},dana)
  const id=f.s.seats[0].id
  await f.run({action:'handoff',id,staff:f.s.staff[2].id})
  assert.equal(visible(f.s,lee).rows.length,0)
  assert.equal(visible(f.s,dana).rows.length,1)
  await assert.rejects(f.run({action:'takeover',id},sam))
  await f.run({action:'takeover',id},lee)
  assert.equal(visible(f.s,dana).rows.length,0)
  assert.equal(visible(f.s,lee).rows.length,1)
  assert.equal(f.s.decisions.at(-1).readBack,false)
})
test('time change requires acceptance, cancellation blocks recording and forged actors fail',async()=>{
  const f=await staffed(),session=f.s.sessions[0].id
  await assert.rejects(f.run({action:'claim',session,actor:'office'},dana))
  await f.run({action:'claim',session},dana)
  await f.run({action:'session',...f.s.sessions[0],arrived:true,start:'2099-08-01T10:10'})
  assert.equal(visible(f.s,dana).rows.length,0)
  await f.run({action:'accept',session},dana)
  assert.equal(visible(f.s,dana).rows.length,1)
  await f.run({action:'session',...f.s.sessions[0],cancelled:true})
  await assert.rejects(f.run({action:'draft',session,id:f.s.rows[0].id,choice:'First',version:0},dana))
})
test('late failure of full archive rolls back every collection and audit',async()=>{
  const f=await hall(),g=fixture()
  g.db.d.exec("CREATE TRIGGER fail BEFORE INSERT ON reservations BEGIN SELECT RAISE(ABORT,'late'); END;")
  const before=await snapshot(g.db)
  await assert.rejects(g.run({action:'recover',archive:full(f.s)}),/late/)
  assert.deepEqual(await snapshot(g.db),before)
})
test('overlap blocks the same person while adjacent shifts may touch',async()=>{
  const f=await staffed(),t=f.s.sessions[0],p=f.s.staff[2]
  const late={start:'2099-08-01T10:30',end:'2099-08-01T12:00'}
  await f.run({...p,action:'staff',end:late.end})
  await f.run({action:'assign',staff:p.id,session:t.id})
  await f.run({action:'location',kind:'Table',name:'Elsewhere'})
  await f.run({action:'judge',name:'Other',group:'Sewing',...late})
  const op={...t,action:'session',id:undefined,judge:f.s.judges[1].id,station:f.s.locations[1].id,...late}
  await f.run(op)
  const id=f.s.sessions[1].id
  await assert.rejects(f.run({action:'assign',session:id,staff:p.id}),/Overlapping/)
  await f.run({...op,id,start:t.end})
  await f.run({action:'assign',session:id,staff:p.id})
  assert.equal(f.s.seats.length,2)
})
test('reopening removes the official award until reviewed again',async()=>{
  const {f,step}=await judged()
  await assert.rejects(step('reopen',{confirm:true,reason:''}))
  await step('reopen',{confirm:true,reason:'Review requested'})
  const s=await snapshot(f.db)
  assert.equal(s.rows[0].award,'')
  assert.equal(s.decisions.at(-2).state,'Released')
  assert.equal(s.decisions.at(-1).state,'Reopened')
})

import {sharedDesk,Conflict,Invalid} from '../server/db.js'
import {Denied} from '../public/fair.js'
import {fingerprint} from '../public/operations.js'

const pat={id:'pat',role:'desk'},alex={id:'alex',role:'desk'}
const desk=(db,actor,op,lookup)=>sharedDesk(db,actor,'https://test.example',op,lookup)
async function intent(db,actor,data){
  const {scope,generation,revision}=await desk(db,actor)
  return {protocol:5,scope,generation,revision,operationId:crypto.randomUUID(),...data}
}
async function lookup(db,actor,op){
  const {protocol,scope,generation,operationId,action}=op
  return desk(db,actor,{protocol,scope,generation,operationId,action,fingerprint:await fingerprint(op)},true)
}
test('concurrent same operation, stale receipt, changed intent, competing desk and isolated restore',async()=>{
  const db=database(),op=await intent(db,pat,{action:'save',row:quilt})
  const other=await intent(db,alex,{action:'save',row:quilt})
  assert.equal((await lookup(db,pat,op)).ack,null)
  await assert.rejects(desk(db,pat,{...op,operationId:undefined}),Invalid)
  await assert.rejects(desk(db,pat,{...op,protocol:4}),Conflict)
  // Hold both after reading r0 so the loser takes the uniqueness path.
  const batch=db.batch.bind(db),gate=Promise.withResolvers()
  let reads=0
  db.batch=async statements=>{
    const result=await batch(statements)
    if(statements[0].sql.startsWith('SELECT') && ++reads<=2){
      if(reads===2)gate.resolve()
      await gate.promise
    }
    return result
  }
  const [a,b]=await Promise.all([desk(db,pat,op),desk(db,pat,op)])
  assert.deepEqual(a.ack,b.ack)
  await assert.rejects(desk(db,alex,other),Conflict)
  await assert.rejects(desk(db,alex,{...other,revision:1}),/already/)
  await assert.rejects(desk(db,alex,{...op,scope:other.scope}),Denied)
  await assert.rejects(lookup(db,alex,{...op,scope:other.scope}),Denied)
  await assert.rejects(desk(db,pat,{...op,row:{...quilt,description:'Changed'}}),Conflict)
  await change(db,admin,{revision:1,action:'zone',zone:'America/New_York'})
  const retry=await desk(db,pat,{...op,row:Object.fromEntries(Object.entries(quilt).reverse())})
  assert.equal(retry.revision,2)
  assert.deepEqual(retry.ack,a.ack)
  assert.deepEqual((await lookup(db,pat,op)).ack,a.ack)
  assert.equal(a.ack.zone,'America/Los_Angeles')
  assert.ok(!('decisions' in retry))
  const s=await snapshot(db)
  assert.equal(s.rows.length,1)
  assert.equal(s.rows[0].tag,'07002')
  assert.equal(s.history.filter(x=>x.action==='save').length,1)
  assert.equal(s.history[0].time,a.ack.time)
  assert.equal(db.d.prepare("SELECT count(*) n FROM events WHERE action='save'").get().n,1)
  const receipts=db.d.prepare('SELECT * FROM receipts').all()
  assert.equal(receipts.length,1)
  assert.doesNotMatch(JSON.stringify(receipts),/Private|Here|Pat|07002/)
  const archive=full(s),g=fixture()
  assert.ok(!JSON.stringify(archive).includes(op.operationId))
  await g.run({action:'recover',archive})
  await assert.rejects(lookup(g.db,pat,op),/Recovery target/)
  await assert.rejects(desk(g.db,pat,op),/Recovery target/)
  assert.equal(g.db.d.prepare('SELECT count(*) n FROM receipts').get().n,0)
})
test('receipt insertion failure rolls back the event, entry, person and history',async()=>{
  const db=database(),op=await intent(db,pat,{action:'save',row:quilt})
  db.d.exec("CREATE TRIGGER fail BEFORE INSERT ON receipts BEGIN SELECT RAISE(ABORT,'late'); END;")
  await assert.rejects(desk(db,pat,op),/late/)
  for(const table of ['receipts','events','entries','exhibitors','history'])
    assert.equal(db.d.prepare('SELECT count(*) n FROM '+table).get().n,0)
})
test('claim retry requires current staff access and an accepted, retained seat',async()=>{
  const {db,s}=await staffed(),session=s.sessions[0].id,lee={...dana,id:'lee'}
  const op=await intent(db,dana,{action:'claim',session})
  const competing=await intent(db,lee,{action:'claim',session})
  const first=await desk(db,dana,op)
  assert.deepEqual((await desk(db,dana,op)).ack,first.ack)
  await assert.rejects(desk(db,lee,competing),Conflict)
  await assert.rejects(desk(db,lee,{...competing,revision:first.revision}),/full/)
  const p=s.staff[0]
  await change(db,admin,{...p,action:'staff',active:false,revision:first.revision})
  await assert.rejects(lookup(db,dana,op),Denied)
  await assert.rejects(desk(db,dana,op),Denied)
  const active=await change(db,admin,{...p,action:'staff',revision:first.revision+1})
  const id=active.seats[0].id
  await change(db,admin,{action:'handoff',id,staff:s.staff[2].id,revision:active.revision})
  await change(db,lee,{action:'takeover',id,revision:active.revision+1})
  await assert.rejects(lookup(db,dana,op),Denied)
})
test('reservation retry and competing B2 requests retain one winner',async()=>{
  const f=fixture()
  await f.run({action:'location',name:'B2',kind:'Booth'})
  for(const name of ['One','Two'])await f.run({action:'vendor',name,response:'Confirmed'})
  const {db,s}=f,actors=[admin,{...admin,id:'second'}]
  const ops=await Promise.all(actors.map((a,i)=>intent(db,a,{action:'reserve',booth:s.locations[0].id,vendor:s.vendors[i].id,state:'Assigned'})))
  const results=await Promise.allSettled(actors.map((a,i)=>desk(db,a,ops[i])))
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1)
  const i=results.findIndex(x=>x.status==='fulfilled')
  assert.deepEqual((await desk(db,actors[i],ops[i])).ack,results[i].value.ack)
  await assert.rejects(desk(db,actors[1-i],{...ops[1-i],revision:s.revision+1}),/reserved/)
  assert.equal((await snapshot(db)).reservations.length,1)
})
test('release retry cannot add decision versions or disclose results after demotion',async()=>{
  const {f}=await judged(false),{db,s}=f
  const op=await intent(db,admin,{action:'release',id:s.rows[0].id,version:s.decisions.at(-1).version,confirm:true})
  const first=await desk(db,admin,op)
  assert.equal(first.rows[0].award,'Second')
  assert.deepEqual((await desk(db,admin,op)).ack,first.ack)
  assert.equal((await snapshot(db)).decisions.length,s.decisions.length+1)
  await assert.rejects(lookup(db,{...admin,role:'desk'},op),Denied)
})

test('marking a different booth Available cannot remove an existing reservation',async()=>{
  const f=await hall()
  await f.run({action:'location',name:'B4',kind:'Booth'})
  const existing=f.s.reservations[0]
  const op={action:'reserve',vendor:existing.vendor,state:'Available'}
  await assert.rejects(f.run({...op,booth:f.s.locations.at(-1).id}),/current booth/)
  assert.deepEqual(await snapshot(f.db),f.s)
  await f.run({...op,booth:existing.booth})
  assert.equal(f.s.reservations.length,1)
  assert.equal(f.s.reservations[0].state,'Held')
})

test('a withdrawn judge response removes the recorder queue until reconfirmation',async()=>{
  const f=await staffed(),t=f.s.sessions[0]
  await f.run({action:'claim',session:t.id},dana)
  await f.run({action:'session',...t,response:'Declined'})
  const v=visible(f.s,dana)
  assert.equal(v.rows.length,0)
  assert.equal(v.decisions.length,0)
  assert.equal(v.sessions[0].response,'Declined')
  await f.run({action:'session',...t})
  assert.equal(visible(f.s,dana).rows.length,1)
})

test('a reviewed decision can be reopened for a new read-back before release',async()=>{
  const {f,step,session}=await judged(false)
  const op={reason:'Conflicting placement',confirm:true}
  await assert.rejects(step('reopen',{...op,confirm:false}))
  await step('reopen',op)
  assert.equal(f.s.decisions.at(-1).state,'Reopened')
  await assert.rejects(step('release',{confirm:true}))
  await step('draft',{session,choice:'Third'},dana)
  await step('submit',{session,choice:'Third',tag:quilt.tag,readBack:true},dana)
  await step('review')
  await step('release',{confirm:true})
  assert.equal(f.s.rows[0].award,'Third')
  const target=fixture()
  await target.run({action:'recover',archive:full(f.s)})
  assert.deepEqual(target.s.decisions,f.s.decisions)
})

test('a return after a handoff goes back to an accepted recorder without changing the submission',async()=>{
  const f=await staffed(),session=f.s.sessions[0].id,lee={...dana,id:'lee'}
  await f.run({action:'claim',session},dana)
  const id=f.s.rows[0].id,choice='First'
  await f.run({action:'draft',id,session,choice,version:0},dana)
  await f.run({action:'submit',id,session,choice,tag:quilt.tag,version:1,readBack:true},dana)
  const seat=f.s.seats[0].id
  await f.run({action:'handoff',id:seat,staff:f.s.staff[2].id})
  await f.run({action:'takeover',id:seat},lee)
  await f.run({action:'return',id,version:2,reason:'Read back again'})
  const draft={action:'draft',id,session,choice:'Third',version:3}
  await assert.rejects(f.run(draft,dana))
  await f.run(draft,lee)
  assert.equal(f.s.decisions[1].recorder,f.s.staff[0].id)
  assert.equal(f.s.decisions.at(-1).recorder,f.s.staff[2].id)
  assert.equal(f.s.decisions.at(-1).readBack,false)
  const target=fixture()
  await target.run({action:'recover',archive:full(f.s)})
  assert.deepEqual(target.s.decisions,f.s.decisions)
})

test('a cancellation cannot make the saved book impossible to back up',async()=>{
  const f=await staffed(),t=f.s.sessions[0]
  await f.run({...t,action:'session',capacity:2})
  await f.run({action:'claim',session:t.id},dana)
  await f.run({action:'claim',session:t.id},{...dana,id:'lee'})
  await assert.rejects(f.run({...t,action:'session',cancelled:true,capacity:1}),/reserved/)
  await f.run({...t,action:'session',cancelled:true,capacity:2})
  await fixture().run({action:'recover',archive:full(f.s)})
})

test('restore rejects broken booth, staff, status and decision metadata before writing',async()=>{
  const f=await hall(),g=fixture()
  for(const damage of [
    x=>x.vendors[0].response='Typo',
    x=>x.seats[0].accepted='false',
    x=>x.staff[0].trained='false',
    x=>x.rows[0].reason=null,
    x=>x.decisions[0].readBack=true,
    x=>x.sessions[0].published='false'
  ]){
    const archive=structuredClone(full(f.s))
    damage(archive.data)
    await assert.rejects(g.run({action:'recover',archive}),Invalid)
    assert.equal((await snapshot(g.db)).revision,0)
  }
})

test('a second recorder cannot read or submit another seat’s draft',async()=>{
  const f=await staffed(),t=f.s.sessions[0],lee={...dana,id:'lee'}
  await f.run({...t,action:'session',capacity:2})
  for(const who of [dana,lee])await f.run({action:'claim',session:t.id},who)
  const id=f.s.rows[0].id
  await f.run({action:'draft',session:t.id,id,choice:'First',version:0},dana)
  assert.equal(visible(f.s,dana).decisions[0].choice,'First')
  const other=visible(f.s,lee).decisions[0]
  assert.equal(other.choice,undefined)
  assert.equal(other.editable,false)
  await assert.rejects(f.run({action:'draft',session:t.id,id,choice:'Third',version:1},lee))
  await assert.rejects(f.run({action:'submit',session:t.id,id,choice:'First',readBack:true,tag:quilt.tag,version:1},lee))
  assert.deepEqual(await snapshot(f.db),f.s)
})

test('a large archive is local-only even if a shared request asks for a larger limit',async()=>{
  const {initial,transition,recover,localArchiveLimit}=await import('../public/fair.js')
  const s=initial()
  const sample={time:'2026-12-23T10:00:00.000Z',actor:'office',action:'status',affected:'old',reason:'A'.repeat(220)}
  s.history=Array.from({length:19000},(_,i)=>({...sample,id:'event-'+i}))
  const archive=full(s)
  assert.ok(Buffer.byteLength(JSON.stringify(archive))>6*1024*1024)
  assert.throws(()=>recover(archive),/6 MiB/)
  const op={action:'recover',archive,local:true}
  const f=fixture()
  await assert.rejects(f.run(op),/6 MiB/)
  assert.equal((await snapshot(f.db)).revision,0)
  const restored=transition(initial(),admin,op,{local:true})
  assert.equal(restored.history.length,19001)
  const remaining=localArchiveLimit-Buffer.byteLength(JSON.stringify(archive))
  archive.data.history[0].reason+='A'.repeat(remaining)
  assert.equal(recover(archive,{local:true}).history.length,19000)
  archive.data.history[0].reason+='B'
  assert.throws(()=>recover(archive,{local:true}),/12 MiB/)
})
