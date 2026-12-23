import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {test} from 'node:test'
import {createHash} from 'node:crypto'

const sessionId='practice-session'
const query='?session='+sessionId
const generation='00000000000000000000000000000001'

function fixture(){
  return {
    revision:0,
    people:new Map([
      ['desk-a',{role:'desk',active:true}],
      ['desk-b',{role:'desk',active:true}],
      ['judge-a',{role:'judge',active:true,trained:true}],
      ['judge-b',{role:'judge',active:true,trained:true}]
    ]),
    session:{owner:'judge-a',accepted:true,confirmed:true,cancelled:false}
  }
}

// A mock of the response contract, reachable only inside this test process.
// Fixture changes occur through the test driver. HTTP has no write route.
async function rehearsal(t){
  const state=fixture()
  const server=createServer((req,res)=>{
    const {address,port}=server.address()
    const host=address+':'+port
    const send=(status,body,headers={})=>{
      res.writeHead(status,{
        'Cache-Control':'private, no-store',
        'Content-Type':'application/json',
        'X-Content-Type-Options':'nosniff',
        ...headers
      })
      res.end(JSON.stringify(body))
    }
    if(req.headers.host!==host)return send(400,{error:'Loopback required.'})
    const url=new URL(req.url,'http://'+host)
    if(url.pathname!=='/lab/revision')return send(404,{error:'Unknown rehearsal route.'})

    const profile=req.headers['x-rehearsal-profile']
    const person=state.people.get(profile)
    if(!person?.active || person.expired || (person.role==='judge' && !person.trained))
      return send(403,{error:'Access denied.'})
    if(req.method!=='GET')return send(405,{error:'Unsupported method.'},{Allow:'GET'})

    const session=url.searchParams.get('session')
    if(session!==null && (person.role!=='judge' || !/^[\w-]{1,80}$/.test(session)))
      return send(422,{error:'Invalid session check.'})

    const {owner,accepted,confirmed,cancelled}=state.session
    const scope=createHash('sha256').update(JSON.stringify(['skunkworks',profile,person.role])).digest('hex')
    const body={generation,revision:state.revision,role:person.role,scope}
    if(session!==null)body.assigned=session===sessionId && owner===profile && accepted && confirmed && !cancelled
    return send(200,body)
  })
  server.listen(0,'127.0.0.1')
  t.after(()=>new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve())))
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  async function request(profile,path='',status=200,options={}){
    const response=await fetch(origin+'/lab/revision'+path,{
      redirect:'error',method:options.method??'GET',
      headers:{...(profile?{'X-Rehearsal-Profile':profile}:{}),...options.headers}
    })
    assert.equal(response.status,status)
    assert.equal(response.headers.get('cache-control'),'private, no-store')
    assert.equal(response.headers.get('x-content-type-options'),'nosniff')
    assert.match(response.headers.get('content-type'),/^application\/json$/)
    assert.equal(response.headers.get('etag'),null)
    assert.equal(response.headers.get('last-modified'),null)
    if(status===405)assert.equal(response.headers.get('allow'),'GET')
    const text=await response.text()
    assert.ok(Buffer.byteLength(text)<1024)
    const body=JSON.parse(text)
    const fields=status===200?['generation','revision','role','scope']:['error']
    if(status===200 && path)fields.push('assigned')
    assert.deepEqual(Object.keys(body).sort(),fields.sort())
    return body
  }
  return {
    state,request,
    commit(change){
      change(state)
      state.revision++
    }
  }
}

test('separate desk stations see the same committed revision with private scopes',async t=>{
  const {request,commit}=await rehearsal(t)
  const first=await request('desk-a')
  const second=await request('desk-b')
  assert.equal(first.role,'desk')
  assert.equal(first.revision,0)
  assert.equal(second.revision,first.revision)
  assert.equal(second.generation,first.generation)
  assert.notEqual(first.scope,second.scope)
  assert.deepEqual(await request('desk-b'),second)
  commit(()=>{})
  assert.deepEqual(await request('desk-b'),{...second,revision:1})
  await request('desk-a',query,422)
  await request('desk-a','',405,{method:'POST'})
  await request(undefined,'',403)
})

test('recorder assignment reflects acceptance, judge response, cancellation and handoff',async t=>{
  const {state,request,commit}=await rehearsal(t)
  const original=await request('judge-a',query)
  assert.equal(original.role,'judge')
  assert.equal(original.assigned,true)
  assert.equal((await request('judge-b',query)).assigned,false)
  assert.deepEqual(await request('judge-b','?session=unknown'),await request('judge-b',query))

  // Simulate a permission change without a business event.
  state.session.accepted=false
  assert.deepEqual(await request('judge-a',query),{...original,assigned:false})
  state.session.accepted=true
  commit(s=>{s.session.confirmed=false})
  assert.deepEqual(await request('judge-a',query),{...original,revision:1,assigned:false})
  commit(s=>{s.session.confirmed=true})
  assert.deepEqual(await request('judge-a',query),{...original,revision:2})
  commit(s=>{s.session.cancelled=true})
  assert.deepEqual(await request('judge-a',query),{...original,revision:3,assigned:false})
  commit(s=>Object.assign(s.session,{owner:'judge-b',cancelled:false}))
  assert.deepEqual(await request('judge-a',query),{...original,revision:4,assigned:false})
  assert.equal((await request('judge-b',query)).assigned,true)
})

test('unchanged revision and conditional headers cannot hide suspension or role changes',async t=>{
  const {state,request}=await rehearsal(t)
  const conditional={headers:{'If-None-Match':'"practice-stale"','If-Modified-Since':'Wed, 01 Jan 2098 00:00:00 GMT'}}
  const original=await request('judge-a',query)
  assert.deepEqual(await request('judge-a',query,200,conditional),original)
  const person=state.people.get('judge-a')
  person.active=false
  await request('judge-a',query,403,conditional)
  await request('judge-a','?session=!',403,conditional)
  person.active=true
  person.trained=false
  await request('judge-a',query,403,conditional)
  person.trained=true
  person.expired=true
  await request('judge-a',query,403,conditional)
  person.expired=false
  assert.deepEqual(await request('judge-a',query,200,conditional),original)
  person.role='desk'
  await request('judge-a',query,422,conditional)
  const changed=await request('judge-a','',200,conditional)
  assert.equal(changed.role,'desk')
  assert.equal(changed.revision,original.revision)
  assert.notEqual(changed.scope,original.scope)
})
