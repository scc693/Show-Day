import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture,request,ticket} from '../lab/suite-fixture.mjs'
import {keys} from '../src/catalog.ts'
import {uid,provision,command,actionsFor} from '../src/domain.ts'
import {install,append,sync} from '../src/replica.ts'
import {snapshot} from '../src/backup.ts'

async function setup(){
  const f=fixture()
  const fair=await f.store.create('Sample','UTC','2027','owner',keys)
  const api=f.api(fair)
  const make=async change=>{
    const {generation,revision,epoch}=await api.session()
    return {fair,generation,revision,epoch,operation:uid(),change}
  }
  const write=async change=>api.execute(request(await make(change)))
  return {...f,fair,owner:api,make,write}
}
test('tenant membership, public projection, retries, race and revocation',async()=>{
  const {api,owner,make,write,store,fair,sql}=await setup()
  const other=await store.create('Other','UTC','2027','owner',keys)
  const add=await make({type:'add',module:'tickets',fields:ticket})
  for(const caller of [api(fair,null),api(fair,'stranger'),api(fair,'owner',other),api(other)]){
    await assert.rejects(caller.execute(request(add)))
  }
  const results=await Promise.all([owner.execute(request(add)),owner.execute(request(add))])
  assert.deepEqual(results[0],results[1])
  assert.equal((await api(other).session()).revision,0)
  await assert.rejects(owner.execute(request({...add,change:{type:'configure',enabled:[]}})),/reused/)
  await write({type:'access',role:'Gate attendant',account:'gate',modules:[]})
  const gate=api(fair,'gate')
  const scan=await make({type:'scan',code:add.operation.toUpperCase()})
  const raced=await Promise.allSettled([scan,{...scan,operation:uid()}].map(cmd=>gate.execute(request(cmd))))
  assert.equal(raced.filter(r=>r.status==='fulfilled').length,1)
  assert.equal((await gate.records(null,'tickets'))[0].status,'Used')
  assert.equal((await owner.session()).revision,3)
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM suite_operations').get().n,3)
  await assert.rejects(gate.execute(request(await make({type:'schedule',start:1,end:2}))))
  await write({type:'access',account:'gate',role:'Remove',modules:[]})
  await assert.rejects(gate.execute(request(scan)),/denied/)
  await assert.rejects(gate.records(null,'tickets'))
  await assert.rejects(owner.execute(request(await make({type:'handoff',target:'site',checkpoint:4}))))
  const fields={kind:'Building',name:'Hall',details:'East',capacity:'10',x:'1',y:'2',published:'Published'}
  await write({type:'add',module:'facilities',fields})
  await write({type:'add',module:'facilities',fields:{...fields,name:'Secret',published:'Private'}})
  const guide=await api(fair,null).publicGuide()
  assert.deepEqual(guide.places.map(p=>p.name),['Hall'])
  assert.doesNotMatch(JSON.stringify(guide),/Secret|owner|tickets|members/)
})
test('private documents, object failure, verified archive, independent recovery and corruption',async()=>{
  const {store,api,owner,write,fair,sql,files,client}=await setup()
  const file={name:'sample.txt',base64:btoa('private contents')}
  const change={type:'add',module:'documents',fields:{name:'A',reference:'Test',owner:'Sam',expiry:'2027-12-01'},file}
  const put=client.putObject
  client.putObject=async()=>{throw Error('Offline')}
  await assert.rejects(write(change),/Offline/)
  assert.equal((await owner.session()).revision,0)
  client.putObject=put
  const {target}=await write(change)
  for(const table of ['suite_fairs','suite_operations','suite_records'])
    assert.ok(!JSON.stringify(sql.prepare('SELECT * FROM '+table).all()).includes(file.base64))
  await assert.rejects(api(fair,'outsider').attachment(null,target))
  const digest=await store.backup(fair)
  const restored=await store.recover(fair,digest,'owner')
  assert.notEqual(restored,fair)
  assert.notEqual((await api(restored).session()).generation,(await owner.session()).generation)
  assert.equal(new TextDecoder().decode(await api(restored).attachment(null,target)),'private contents')
  for(const [key,value] of files)if(key.includes(fair))value[0]^=1
  await assert.rejects(store.recover(fair,digest,'owner'),/Damaged/)
  await assert.rejects(owner.attachment(null,target),/Damaged/)
  await assert.rejects(store.backup(fair),/Damaged/)
})
test('staged browser import keeps the source isolated and detects record drift',async()=>{
  const {store,api,sql}=fixture()
  const pair=install(provision('Browser','UTC','2027','practice',keys))
  append(pair.cloud,{ctx:{host:'cloud',account:'practice',now:0},
    cmd:command(pair.cloud.head,{type:'add',module:'tickets',fields:ticket})})
  sync(pair)
  const id=await store.importCopy(await snapshot(pair))
  assert.notEqual(id,pair.cloud.head.id)
  assert.deepEqual(await api(id,'practice').records(null,'tickets'),pair.cloud.head.rows)
  sql.exec("UPDATE suite_records SET record='{}'")
  await assert.rejects(store.backup(id),/mismatch/)
})
test('shared action eligibility excludes restricted transitions',()=>{
  const row={module:'stands',status:'Open'}
  const operator={role:'Concession operator'}
  assert.deepEqual(actionsFor(operator,row),{count:'Count drawer'})
  assert.deepEqual(actionsFor(operator,{...row,status:'Counted'}),{})
  assert.deepEqual(actionsFor({role:'Gate attendant'},{module:'tickets',status:'Issued'}),{})
})
test('record write failure rolls back both receipt and revision, then retry succeeds',async()=>{
  const {owner,make,sql}=await setup()
  const cmd=await make({type:'add',module:'tickets',fields:ticket})
  sql.exec("CREATE TRIGGER fail_record BEFORE INSERT ON suite_records BEGIN SELECT RAISE(ABORT,'No space'); END")
  await assert.rejects(owner.execute(request(cmd)),/No space/)
  assert.equal((await owner.session()).revision,0)
  assert.equal(sql.prepare('SELECT count(*) n FROM suite_operations').get().n,0)
  sql.exec('DROP TRIGGER fail_record')
  assert.equal((await owner.execute(request(cmd))).revision,1)
})
test('schedule uses revision and epoch, stale edits and forged roles fail',async()=>{
  const {owner,make,write,api,fair}=await setup()
  const schedule={type:'schedule',start:100,end:200}
  const stale=await make(schedule)
  await write(schedule)
  await assert.rejects(owner.execute(request(stale)),/Stale/)
  await assert.rejects(owner.execute(request({...await make(schedule),epoch:2})),/fenced/)
  await write({type:'access',account:'staff',role:'Administrator',modules:[]})
  await assert.rejects(api(fair,'staff').execute(request({...await make(schedule),account:'owner'})),/Owner/)
})
