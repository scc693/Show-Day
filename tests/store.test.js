import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createStore} from '../public/store.js'
import {fingerprint} from '../public/operations.js'

const view={role:'admin',scope:'test',generation:'original',revision:8,rows:[]}
const time='2026-08-20T01:02:03.000Z'

function browser(t){
  const storage={}
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:Object.defineProperties(storage,{
    getItem:{value:key=>storage[key]},
    setItem:{value:(key,value)=>storage[key]=value},
    removeItem:{value:key=>delete storage[key]}
  })})
  t.after(()=>delete globalThis.localStorage)
  const calls=[]
  const server={view,mode:'lost'}
  t.mock.method(globalThis,'fetch',async(path,options)=>{
    calls.push(path)
    if(server.mode==='redirect')return {type:'opaqueredirect',status:0}
    if(server.mode==='offline')throw Error('Offline')
    if(!options.body)return Response.json(server.view)
    if(server.mode==='miss' && path==='/api/receipt')return Response.json({...server.view,ack:null})
    if(server.mode==='denied')return new Response(null,{status:403})
    const op=JSON.parse(options.body)
    if(path==='/api/desk'){
      assert.ok(Object.values(storage).some(x=>JSON.parse(x).operationId===op.operationId))
      server.ack={operationId:op.operationId,action:op.action,fingerprint:await fingerprint(op),
        revision:9,time,zone:'America/Los_Angeles'}
      if(server.mode==='lost')throw Error('Disconnected')
      if(server.mode==='wrong')return Response.json({...view,revision:9,ack:{...server.ack,operationId:crypto.randomUUID()}})
    }
    return Response.json({...server.view,revision:12,ack:server.ack})
  })
  return {storage,calls,server}
}

for(const action of ['reserve','claim','release']){
  test(action+' restart only looks up the receipt and never replays',async t=>{
    const {storage,calls,server}=browser(t)
    const first=createStore(true)
    await first.load()
    const send=first.submit({action,id:'record',note:'private'})
    await assert.rejects(first.submit({action}),/Wait/)
    await assert.rejects(send,/unknown/)
    assert.equal(first.ack,null)
    assert.doesNotMatch(JSON.stringify(storage),/private|record/)
    const next=createStore(true)
    await next.load()
    assert.deepEqual(next.ack,server.ack)
    assert.deepEqual(calls,['/api/desk','/api/desk','/api/desk','/api/receipt'])
    assert.equal(Object.keys(storage).length,0)
  })
}

test('wrong acknowledgment, revoked lookup and recovery generation never confirm or replay',async t=>{
  const {server,calls}=browser(t)
  const store=createStore(true)
  await store.load()
  server.mode='wrong'
  await assert.rejects(store.submit({action:'save',row:{tag:'07002'}}),/unknown/)
  assert.equal(store.ack,null)
  server.mode='denied'
  await assert.rejects(store.refresh(),{status:403})
  assert.equal(store.ack,null)
  const restoredAccess=createStore(true)
  await restoredAccess.load()
  assert.match(restoredAccess.notice.message,/denied/)
  assert.equal(restoredAccess.ack,null)
  server.view={...view,generation:'replacement'}
  const next=createStore(true)
  await next.load()
  assert.equal(next.notice.stage,'Needs review')
  assert.equal(next.ack,null)
  await assert.rejects(next.submit({action:'save',row:{tag:'07002'}}),/reconcile/)
  assert.equal(calls.length,6)
  next.reconcile()
  await assert.rejects(next.submit({action:'save'}),/Refresh/)
})

test('a manual Access redirect clears the session and prevents further writes',async t=>{
  const {server,calls}=browser(t)
  const store=createStore(true)
  await store.load()
  server.mode='redirect'
  await assert.rejects(store.refresh(),{status:403})
  await assert.rejects(store.submit({action:'location'}),/Refresh/)
  assert.equal(store.ack,null)
  assert.equal(calls.length,2)
})

test('an interrupted write without a receipt requires paper and is never replayed',async t=>{
  const {server,calls}=browser(t)
  const store=createStore(true)
  await store.load()
  server.mode='offline'
  await assert.rejects(store.submit({action:'review'}),{stage:'Paper log required'})
  await assert.rejects(store.submit({action:'review'}),/Refresh/)
  server.mode='ok'
  await store.refresh()
  assert.equal(store.ack,null)
  assert.deepEqual(calls,['/api/desk','/api/desk','/api/desk'])
})

test('a failed lookup must never enable a same-ID retry from an older successful refresh',async t=>{
  const {server,calls}=browser(t)
  const store=createStore(true),op={action:'save',row:{tag:'07002'}}
  await store.load()
  await assert.rejects(store.submit(op),/unknown/)
  server.mode='miss'
  await store.refresh()
  assert.equal(store.notice.stage,'Paper log required')
  server.mode='offline'
  await assert.rejects(store.refresh())
  await assert.rejects(store.submit(op),/Refresh/)
  assert.deepEqual(calls,['/api/desk','/api/desk','/api/desk','/api/receipt','/api/receipt','/api/receipt','/api/desk'])
})

test('revision reads stop stale writes and reject changes of identity or generation',async t=>{
  const {server,calls}=browser(t)
  const store=createStore(true)
  await store.load()
  assert.equal((await store.read('/api/revision')).revision,8)
  server.view={...view,revision:9}
  await assert.rejects(store.read('/api/revision'),{status:409})
  await assert.rejects(store.submit({action:'draft'}),/Refresh/)
  assert.deepEqual(calls,['/api/desk','/api/revision','/api/revision'])
  await store.refresh()
  for(const field of ['scope','generation','role']){
    server.view={...view,[field]:'changed'}
    await assert.rejects(store.read('/api/revision'),{status:403})
    await assert.rejects(store.submit({action:'draft'}),/Refresh/)
    server.view=view
    await store.refresh()
  }
})

test('pending saves suppress background reads and never replay',async t=>{
  const {calls}=browser(t)
  const store=createStore(true)
  await store.load()
  await assert.rejects(store.submit({action:'claim',session:'one'}))
  assert.equal(store.unresolved,true)
  assert.equal(await store.read('/api/revision'),undefined)
  assert.deepEqual(calls,['/api/desk','/api/desk'])
})

test('a recorder merges only the acknowledged decision and keeps unrelated tags',async t=>{
  const {server}=browser(t)
  server.view={...view,role:'judge',rows:[{id:'a'},{id:'b'}],decisions:[{exhibit:'b',version:2}]}
  const store=createStore(true)
  await store.load()
  const decision={exhibit:'a',version:1,state:'Draft',choice:'First'}
  t.mock.method(globalThis,'fetch',async(path,{body})=>{
    const op=JSON.parse(body)
    assert.equal(op.decisionOnly,true)
    return Response.json({scope:view.scope,role:'judge',generation:view.generation,revision:9,decision,
      ack:{operationId:op.operationId,action:'draft',revision:9,time,zone:'America/Los_Angeles'}})
  })
  const updated=await store.submit({action:'draft',id:'a',version:0,choice:'First'})
  assert.deepEqual(updated.decisions,[...server.view.decisions,decision])
  assert.deepEqual(updated.rows,server.view.rows)
  assert.equal(updated.revision,9)
})

test('a revoked seat at equal revision invalidates local access',async t=>{
  const {server}=browser(t)
  server.view={...view,role:'judge'}
  const store=createStore(true)
  await store.load()
  server.view={...server.view,assigned:false}
  await assert.rejects(store.read('/api/revision?session=one'),{status:403})
  await assert.rejects(store.submit({action:'draft'}),/Refresh/)
})

test('a stale draft still checks revocation without allowing writes',async t=>{
  const {server}=browser(t)
  const store=createStore(true)
  await store.load()
  server.view={...view,revision:9}
  await assert.rejects(store.read('/api/revision'),{status:409})
  server.mode='redirect'
  await assert.rejects(store.read('/api/revision'),{status:403})
  await assert.rejects(store.submit({action:'save'}),/Refresh/)
})

test('a backup may not combine logs across revisions or accept a truncated page',async t=>{
  const {server}=browser(t)
  const store=createStore(true)
  const base=await store.load()
  server.view={...view,total:2,records:[{}],next:null}
  await assert.rejects(store.log(base,'history'),/Incomplete/)
  t.mock.method(globalThis,'fetch',async path=>Response.json(path.endsWith('after=0')?
    {...view,total:251,records:Array(250).fill({}),next:250}:{...view,revision:9,records:[{}],next:null}))
  await assert.rejects(store.log(base,'history'),{status:409})
})
