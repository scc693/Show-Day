import {test} from 'node:test'
import assert from 'node:assert/strict'
import {catalog} from '../public/catalog.js'
import {apply,validate,value,changesResult,identity} from '../public/rules.js'
import {archive,csv,restore} from '../public/backup.js'
import {snapshot,change,visible,Conflict} from '../server/db.js'
import worker,{authenticate} from '../server/worker.js'

const base={tag:'07002',person:'001',fullname:'Test, "A"',address:"'Private",division:'Adult',group:'Baking',
  section:'Class 1 - Bread/Yeast',lot:'4 · Rye Bread',entry:'=Sample',description:'Practice',award:''}
const second={...base,tag:'07003',lot:'5 · White Bread'}
const admin={id:'1',role:'admin'},judge={id:'2',role:'judge'},desk={id:'3',role:'desk'}
const save=(row,original)=>({action:'save',row,original})
const award=(original,award)=>({action:'award',original,award})
const asBytes=text=>new TextEncoder().encode(text)
import {database,migrate} from './database.js'
test('catalog keeps repeated departments and linked lots distinct',()=>{
  assert.equal(Object.keys(catalog['Flowers and Horticulture']).length,20)
  assert.equal(catalog['Flowers and Horticulture']['Class 16 - Roses'].length,6)
  assert.equal(catalog.Sewing['Class 10 - Hand Knitting'].length,11)
  assert.equal(catalog.Youth['Class 5 - Photography'][15],'16 · Black and White, photo story')
  assert.equal(Object.values(catalog).flatMap(x=>Object.values(x)).flat().length,946)
  const legacy={...base,division:'Open',group:'01 · Horticulture',section:'Vegetables',lot:'01 · Carrots'}
  validate([legacy])
})
test('placed entries retain results only for minor changes',()=>{
  const r={...base,award:'First'}
  for(const k of identity) assert.ok(changesResult(r,{...r,[k]:'different'}))
  assert.equal(apply([r],save({...r,description:'Fix'},r.tag),'desk')[0].award,'First')
  const op=save(second,r.tag)
  assert.throws(()=>apply([r],op,'admin'))
  op.clear=true
  assert.throws(()=>apply([r],op,'desk'))
  assert.equal(apply([r],op,'admin')[0].award,'')
  assert.throws(()=>apply([r,second],op,'admin'),/already/)
  assert.equal(apply([],save(r),'desk')[0].award,'')
})
test('American placements, Danish ribbons and distinct no-award state',()=>{
  const win={...base,award:'First'}
  assert.throws(()=>validate([win,{...second,award:'First'}]),/taken/)
  assert.throws(()=>validate([win,{...second,award:'Second'},{...base,tag:'07004',award:'Third'}]),/Two awards/)
  const blue={...base,division:'Youth',award:'Blue'}
  assert.equal(value(blue),3)
  validate([blue,{...blue,tag:'07003',person:'002'}])
  assert.throws(()=>validate([blue,{...blue,tag:'07003'}]),/One entry/)
  assert.throws(()=>validate([{...blue,award:'No award'}]))
  validate([{...base,award:'No award'}])
  assert.throws(()=>apply([base],award(base.tag,'First'),'judge'))
})
test('CSV and ZIP round-trip including leading zeros, Unicode, commas, quotes and formula prefixes',()=>{
  const rows=[{...base,description:'Été',award:'First'},second]
  const raw=asBytes(csv(rows)),zip=archive(raw)
  assert.deepEqual(restore(raw,false),rows)
  assert.deepEqual(restore(zip,true),rows)
  zip[50]^=1
  assert.throws(()=>restore(zip,true),/Damaged/)
  assert.throws(()=>restore(asBytes(csv([base,base])),false),/already/)
  assert.throws(()=>restore(asBytes(csv([base],['tag'])),false),/full/)
  assert.throws(()=>apply([base],{action:'restore',rows},'admin'),/empty/)
  assert.throws(()=>apply([],{action:'restore',rows},'desk'))
})
test('D1 SQL, stale writes, linked edits, role limits, reassignment and redaction',async()=>{
  const db=database()
  const edit=(actor,op,revision)=>change(db,actor,{...op,revision})
  await edit(desk,save(base),0)
  await assert.rejects(edit(desk,save(second),0),Conflict)
  await edit(desk,save(second),1)
  await assert.rejects(edit(judge,award(base.tag,'First'),2))
  await assert.rejects(edit(desk,award(base.tag,'Third'),3))
  await assert.rejects(edit(judge,save(base),3))
  await edit(desk,{action:'person',person:base.person,fullname:'Updated',address:'Here'},2)
  const state=await snapshot(db)
  assert.ok(state.rows.every(r=>r.fullname==='Updated'))
  const hidden=visible({...state,staff:[{id:'P',account:'2',trained:true,active:true}]},judge)
  assert.deepEqual(hidden.rows,[])
  await edit(admin,{...save({...base,tag:'07111',person:'005'},base.tag),clear:true},3)
  assert.equal((await snapshot(db)).rows[1].award,'')
  assert.equal(db.d.prepare('SELECT count(*) n FROM events').get().n,4)
})
test('simultaneous saves cannot overwrite a committed revision',async()=>{
  const db=database()
  const result=await Promise.allSettled([base,second].map(row=>change(db,desk,{...save(row),revision:0})))
  assert.equal(result.filter(x=>x.status==='fulfilled').length,1)
  assert.ok(result.find(x=>x.status==='rejected').reason instanceof Conflict)
  assert.equal((await snapshot(db)).rows.length,1)
})
test('multi-chunk restore is atomic on a late write failure',async()=>{
  const db=database()
  const rows=Array.from({length:245},(_,i)=>({...base,tag:String(10000+i),person:String(i)}))
  const op={action:'restore',rows,revision:0}
  db.d.exec("CREATE TRIGGER fail BEFORE INSERT ON entries WHEN NEW.tag='10244' BEGIN SELECT RAISE(ABORT,'simulated'); END;")
  await assert.rejects(change(db,admin,op),/simulated/)
  assert.equal((await snapshot(db)).revision,0)
  assert.deepEqual((await snapshot(db)).rows,[])
  assert.equal(db.d.prepare('SELECT count(*) n FROM exhibitors').get().n,0)
  db.d.exec('DROP TRIGGER fail')
  await change(db,admin,op)
  assert.deepEqual((await snapshot(db)).rows.map(({id,station,status,reason,origin,...r})=>r),rows)
})
test('shared API fails closed and accepts signed Access roles only',async t=>{
  const url='https://test.example/api/desk'
  assert.equal((await worker.fetch(new Request(url),{})).status,503)
  const env={DB:database(),ACCESS_AUD:'demo',ACCESS_ISSUER:'https://test.cloudflareaccess.com',ROLES_JSON:'{"judge@example.org":"judge"}'}
  assert.equal((await worker.fetch(new Request(url),env)).status,403)
  const key=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify'])
  const pub=await crypto.subtle.exportKey('jwk',key.publicKey)
  let redirect=false
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,env.ACCESS_ISSUER+'/cdn-cgi/access/certs')
    assert.equal(options.redirect,'manual')
    if(redirect)return Response.redirect('https://other.example.org/',302)
    return Response.json({keys:[{...pub,kid:'test'}]})
  })
  const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
  const request=async(overrides={},op=null)=>{
    const msg=encode({alg:'RS256',kid:'test'})+'.'+encode({type:'app',aud:['demo'],iss:env.ACCESS_ISSUER,sub:'2',email:'judge@example.org',exp:Date.now()/1000+60,...overrides})
    const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key.privateKey,asBytes(msg))
    return new Request(url,{method:op?'POST':'GET',headers:{Origin:new URL(url).origin,'Content-Type':'application/json','Cf-Access-Jwt-Assertion':msg+'.'+Buffer.from(sig).toString('base64url')},body:op?JSON.stringify(op):undefined})
  }
  await change(env.DB,desk,{...save(base),revision:0})
  env.ROLES_JSON='{"judge@example.org":"desk"}'
  for(const [extra,status] of [[{},409],[{protocol:4,actor:'office'},403],[{protocol:4,revision:0},409]]){
    const response=await worker.fetch(await request({},{...save(second),revision:1,...extra}),env)
    assert.equal(response.status,status)
  }
  assert.equal((await snapshot(env.DB)).revision,1)
  env.ROLES_JSON='{"judge@example.org":"judge"}'
  redirect=true
  assert.equal(await authenticate(await request(),env),null)
  redirect=false
  const signed=await request()
  const streamRequest=body=>new Request(url,{method:'POST',headers:signed.headers,body,duplex:'half'})
  let cancelled=false
  const large=new ReadableStream({
    pull(controller){controller.enqueue(new Uint8Array(1024*1024))},
    cancel(){cancelled=true}
  })
  assert.equal((await worker.fetch(streamRequest(large),env)).status,413)
  assert.equal(cancelled,true)
  assert.equal((await worker.fetch(streamRequest(new Uint8Array([0xff])),env)).status,400)
  assert.equal((await worker.fetch(streamRequest(null),env)).status,400)
  assert.equal((await snapshot(env.DB)).revision,1)
  const signIn=await worker.fetch(new Request('https://test.example/api/login',await request()),env)
  assert.equal(signIn.status,303)
  assert.equal(signIn.headers.get('Location'),'/?shared=1')
  const extra={...env,STAGING_ADMIN_EMAIL:'tester@example.org'}
  const stagingRequest=async email=>new Request('https://showday-staging.clearteck.org/api/desk',await request({email}))
  const regular=await (await worker.fetch(await stagingRequest('Tester@example.org'),extra)).json()
  assert.equal(regular.role,'admin')
  assert.equal(regular.canRestore,false)
  const isolated=await (await worker.fetch(await stagingRequest('Tester@example.org'),{...extra,ISOLATED_RESTORE:'yes'})).json()
  assert.equal(isolated.canRestore,true)
  const unsafe=await request({email:'tester@example.org'},{action:'recover',local:true})
  const post=new Request('https://showday-staging.clearteck.org/api/desk',unsafe)
  post.headers.set('Origin',new URL(post.url).origin)
  assert.equal((await worker.fetch(post,extra)).status,403)
  assert.equal((await worker.fetch(await stagingRequest('other@example.org'),extra)).status,403)
  assert.equal((await worker.fetch(await request({email:'tester@example.org'}),extra)).status,403)
  assert.equal((await worker.fetch(await stagingRequest('tester@example.org'),env)).status,403)
  const good=await worker.fetch(await request(),env)
  assert.equal(good.status,403)
  assert.equal((await worker.fetch(await request({},save(second)),env)).status,403)
  assert.equal((await worker.fetch(await request({},{...award(base.tag,'Second'),revision:1}),env)).status,403)
  for(const bad of [{aud:'other'},{exp:1},{iss:'other'},{email:'unknown@example.org'}])
    assert.equal(await authenticate(await request(bad),env),null)
})

import {reconcile} from '../public/reports.js'
test('class and exhibitor reports reconcile pending, no award, ribbons and placements',()=>{
  const rows=validate([{...base,award:'Third'},{...second,award:'No award'},
    {...base,tag:'07500',division:'Youth',person:'015',award:'Blue'},
    {...second,tag:'07501',division:'Youth',person:'015'}])
  const {classes,people}=reconcile(rows)
  assert.deepEqual(people.map(p=>p.potentialUSD),[1,3])
  assert.equal(classes[0].noAward,1)
  assert.equal(classes[1].unjudged,1)
  for(const c of classes) assert.equal(c.entries,c.unjudged+c.top+c.middle+c.third+c.noAward)
})

test('readiness checks the database schema without serving any rows',async()=>{
  const req=new Request('https://test.example/healthz')
  const env={DB:database(),RELEASE:'test'}
  await change(env.DB,desk,{...save(base),revision:0})
  assert.deepEqual(await (await worker.fetch(req,env)).json(),{ok:true,release:'test'})
  assert.equal((await worker.fetch(req,{})).status,503)
  env.DB.d.exec('DROP TABLE events')
  assert.equal((await worker.fetch(req,env)).status,503)
})
test('populated migration retains legacy award, tag, ordering and stable ID',async()=>{
  const db=database(false)
  db.d.exec("INSERT INTO exhibitors VALUES('001','Pat','Here'); INSERT INTO entries VALUES('07002','001','Adult','Baking','Class 1 - Bread/Yeast','4 · Rye Bread','Loaf','Sample','First',1)")
  migrate(db.d)
  const [old]=(await snapshot(db)).rows
  assert.equal(old.origin,'Legacy')
  assert.equal(old.person,'001')
  await change(db,admin,{...save({...old,tag:'07003'},old.tag),clear:true,revision:0})
  assert.equal((await snapshot(db)).rows[0].id,old.id)
})

import {readFileSync} from 'node:fs'
test('health rejects each partial upgrade and missing integrity objects',async()=>{
  const DB=database(false)
  const probe=async status=>assert.equal((await worker.fetch(new Request('https://test.example/healthz'),{DB})).status,status)
  for(const migration of ['0002_operations','0003_decisions','0004_vendors','0005_receipts']){
    await probe(503)
    DB.d.exec(readFileSync('migrations/'+migration+'.sql','utf8'))
  }
  await probe(200)
  DB.d.exec('DROP TABLE receipts')
  await probe(503)
  const complete=database()
  assert.equal((await worker.fetch(new Request('https://test.example/healthz'),{DB:complete})).status,200)
  complete.d.exec('DROP INDEX occupied')
  assert.equal((await worker.fetch(new Request('https://test.example/healthz'),{DB:complete})).status,503)
})

test('books separate missing, withdrawn, pending, no award and winners by person and class',()=>{
  const rows=['Present','Present','Present','Missing','Withdrawn'].map((status,i)=>
    ({...base,tag:String(19200+i),status,award:['First','No award','','',''][i]}))
  const {classes:[c],people:[p]}=reconcile(rows)
  for(const totals of [c,p]){
    assert.equal(totals.entries,5)
    assert.equal(totals.noAward,1)
    assert.equal(totals.unjudged,1)
    assert.equal(totals.withdrawn,1)
    assert.equal(totals.missing,1)
    assert.equal(totals.potentialUSD,3)
  }
  assert.equal(c.top,1)
  assert.equal(p.winners,1)
})
