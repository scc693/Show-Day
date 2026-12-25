import test from 'node:test'
import assert from 'node:assert/strict'
import {access} from './access.js'
import {sizedDatabase} from './sizing.js'
import {id} from '../tools/fixture.js'
import {exhibit} from '../server/db.js'
import worker from '../server/worker.js'

test('office lookup preserves leading zeroes and rechecks current access',async t=>{
  const DB=sizedDatabase(20)
  t.after(()=>DB.d.close())
  DB.d.exec("UPDATE entries SET tag='00001' WHERE tag='10000'")
  const env={DB,ACCESS_AUD:'demo',ACCESS_ISSUER:'https://test.cloudflareaccess.com'}
  const {request}=await access(t,env)
  const url='https://test.example/api/exhibit?tag='
  const {headers}=await request({sub:id(10)})
  async function get(tag,status=200,role='desk',method='GET'){
    env.ROLES_JSON=JSON.stringify({'judge@example.org':role})
    const r=await worker.fetch(new Request(url+tag,{headers,method}),env)
    assert.equal(r.status,status)
    assert.equal(r.headers.get('cache-control'),'private, no-store')
    return r.json()
  }
  const result=await get('00001')
  assert.equal((await worker.fetch(new Request(url+'00001'),env)).status,403)
  assert.equal(result.exhibit.tag,'00001')
  assert.equal(result.exhibit.id,id(10000))
  assert.deepEqual(Object.keys(result.exhibit).sort(),
    ['award','description','division','entry','group','id','lot','section','station','status','tag'])
  assert.deepEqual((await get('00001',200,'admin')).exhibit,result.exhibit)
  assert.equal((await get('10000')).exhibit,null)
  for(const tag of ['','1','123456','12a34','00001&tag=00002','00001%20'])await get(tag,422)
  await get('00001',405,'desk','POST')
  assert.equal((await DB.measure(()=>get('00001',403,'judge'))).statements,0)
  DB.d.exec("UPDATE staff SET data=json_set(data,'$.active',json('false'))")
  for(const tag of ['00001','10000','bad'])await get(tag,403)
  env.DB={prepare:DB.prepare,batch:async()=>{throw Error('offline')}}
  await get('00001',503)
})

test('one indexed exhibit lookup stays bounded as history grows',async t=>{
  for(const size of [20,500,2500,10000]){
    const db=sizedDatabase(size)
    try{
      const changes=()=>db.d.prepare('SELECT total_changes() n').get().n
      const before=changes()
      const stats=await db.measure(async()=>{
        const result=await exhibit(db,{role:'desk',id:id(10)},'https://test.example',['10000'])
        assert.equal(result.revision,db.d.prepare('SELECT max(revision) n FROM events').get().n)
        assert.equal(result.exhibit.id,id(10000))
        return result
      })
      assert.equal(changes(),before)
      assert.equal(stats.statements,2)
      assert.equal(stats.rows,2)
      assert.deepEqual(stats.queries.flatMap(q=>q.tables).sort(),['entries','events','fair_generation','settings','staff'])
      assert.doesNotMatch(stats.queries.flatMap(q=>q.plan).join(),/SCAN|TEMP B-TREE/)
      assert.match(stats.queries[1].plan.join(),/SEARCH entries .*tag=/)
      assert.ok(stats.bytes<1024)
      t.diagnostic(size+' exhibits, '+stats.bytes+' bytes')
    }finally{db.d.close()}
  }
})
