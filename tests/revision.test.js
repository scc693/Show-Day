import test from 'node:test'
import assert from 'node:assert/strict'
import {access} from './access.js'
import {database} from './database.js'
import {sizedDatabase} from './sizing.js'
import {id} from '../tools/fixture.js'
import {change} from '../server/db.js'
import worker from '../server/worker.js'

const url='https://test.example/api/revision'
async function harness(t,DB=database()){
  t.after(()=>DB.d.close())
  const env={DB,ACCESS_AUD:'demo',ACCESS_ISSUER:'https://test.cloudflareaccess.com'}
  const role=value=>{env.ROLES_JSON=JSON.stringify({'judge@example.org':value})}
  role('desk')
  const {request}=await access(t,env)
  async function check(status=200,query='',claims={},method='GET'){
    const {headers}=await request(claims)
    const response=await worker.fetch(new Request(url+query,{headers,method}),env)
    assert.equal(response.status,status)
    assert.equal(response.headers.get('cache-control'),'private, no-store')
    const body=await response.text()
    assert.ok(Buffer.byteLength(body)<1024)
    return JSON.parse(body)
  }
  return {env,role,request,check}
}

test('revision is read-only, authenticated and tracks the committed desk head',async t=>{
  const {env,check,request,role}=await harness(t)
  assert.equal((await worker.fetch(new Request(url),env)).status,403)
  await check(403,'',{exp:1})
  await check(405,'',{},'POST')
  const empty=await check()
  const {scope,generation}=await (await worker.fetch(await request(),env)).json()
  assert.deepEqual(empty,{scope,generation,revision:0,role:'desk'})
  assert.deepEqual(await check(),empty)
  role('admin')
  const admin=await check()
  assert.equal(admin.role,'admin')
  assert.notEqual(admin.scope,scope)
  await change(env.DB,{id:'1',role:'admin'},{action:'zone',zone:'UTC',revision:0})
  assert.deepEqual(await check(),{...admin,revision:1})
  role('judge')
  await check(403)
  role(undefined)
  await check(403)
})
