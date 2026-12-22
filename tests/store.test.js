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
    if(!options.body)return Response.json(server.view)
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
