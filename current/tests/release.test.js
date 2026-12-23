import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {healthIdentity} from '../server/identity.js'
import {authorize,checkHead,checkCI} from '../tools/release.mjs'
import {deploy} from '../tools/workers.mjs'

const config=JSON.parse(readFileSync('deployment.json'))
const {staging,production}=config.environments
const release='a'.repeat(40),tree='b'.repeat(40)
const meta={release,tree,environment:'staging',migrations:staging.migrations_tree,assets:'c'.repeat(64),bundle:'d'.repeat(64)}
const run={event:'push',head_branch:'Canary-Build',head_sha:release,status:'completed',conclusion:'success'}
const builds={WORKERS_CI_BRANCH:'Canary-Build',WORKERS_CI_COMMIT_SHA:release}

test('release lanes require exact SHA and explicit manual production approval',()=>{
  authorize('staging',[],release,builds)
  assert.throws(()=>authorize('staging',[],tree,builds))
  assert.throws(()=>authorize('staging',[],release,{...builds,WORKERS_CI_BRANCH:'main'}))
  const approval=['--approve-production',release,tree]
  authorize('production',approval,release,{})
  assert.throws(()=>authorize('production',approval,release,builds))
  assert.throws(()=>authorize('production',approval,tree,{}))
  assert.throws(()=>authorize('production',[],release,{}))
})
test('only a passed branch push on the same commit and tree counts',async()=>{
  const attempts=[[],[{...run,event:'pull_request'}],[run]]
  await checkCI(meta,async()=>({workflow_runs:attempts.shift()}),async()=>{})
  assert.equal(attempts.length,0)
  await assert.rejects(checkCI(meta,async()=>({workflow_runs:[{...run,conclusion:'failure'}]})))
  await assert.rejects(checkCI(meta,async()=>({workflow_runs:[{...run,head_sha:tree}]}),async()=>{}),/Timed out/)
  await assert.rejects(checkHead(meta,async()=>({sha:release,commit:{tree:{sha:release}}})))
  await checkHead(meta,async()=>({sha:release,commit:{tree:{sha:tree}}}))
})
test('hosted health requires matching Worker and static identities',async()=>{
  const url=new URL('https://showday-staging.clearteck.org/healthz')
  let marker=JSON.stringify(meta)
  const env={RELEASE:release,RELEASE_META:marker,ASSETS:{fetch:req=>{
    assert.equal(new URL(req.url).pathname,'/release.json')
    return new Response(marker)
  }}}
  assert.deepEqual(await healthIdentity(env,url),{ok:true,...meta})
  await assert.rejects(healthIdentity({},url))
  await assert.rejects(healthIdentity(env,new URL('https://showday.clearteck.org/healthz')))
  await assert.rejects(healthIdentity({...env,RELEASE:tree},url))
  marker=JSON.stringify({...meta,assets:'0'.repeat(64)})
  await assert.rejects(healthIdentity(env,url),/mismatch/)
})

function fixture(){
  const bindings=[...staging.bindings,{name:'RELEASE',type:'plain_text',text:'old'},
    ...['ACCESS_AUD','ACCESS_ISSUER'].map(name=>({name,type:'plain_text',text:'staging-only'})),
    ...['STAGING_ADMIN_EMAIL','ROLES_JSON'].map(name=>({name,type:'secret_text'}))]
  const active={id:'active',bindings:structuredClone(bindings),main_module:config.main,compatibility_date:config.compatibility_date}
  const pkg={config,meta,modules:[{name:config.main,content_type:'application/javascript+module',content_base64:'eA=='}],
    manifest:{'/a.js':{hash:'hash',size:1}},uploads:{hash:{data:'eA==',mime:'application/javascript'}}}
  const state={active,changed:false,split:false,activated:0,pkg}
  let current='active'
  state.api=async(method,path,body,token)=>{
    if(path.endsWith('/deployments')){
      if(method==='POST'){
        assert.deepEqual(body.versions,[{version_id:'candidate',percentage:100}])
        current='candidate'
        state.activated++
      }
      return {deployments:[{id:state.changed&&state.candidate?'changed':current,versions:[{version_id:current,percentage:state.split?50:100}]}]}
    }
    if(path.endsWith('/subdomain'))return {enabled:false,previews_enabled:false}
    if(path.endsWith('/active?include=modules'))return active
    if(path.endsWith('/assets-upload-session'))return {jwt:'session',buckets:[['hash']]}
    if(path.endsWith('/assets/upload?base64=true')){
      assert.equal(token,'session')
      assert.equal(await body.get('hash').text(),'eA==')
      return {jwt:'complete'}
    }
    if(path.endsWith('/versions?deploy=false')){
      assert.equal(body.assets.jwt,'complete')
      assert.deepEqual(body.assets.config.run_worker_first,['/api/*','/healthz'])
      state.candidate={...structuredClone(body),id:'candidate',bindings:body.bindings.map(b=>{
        if(b.type!=='inherit')return b
        assert.equal(b.version_id,'active')
        return bindings.find(old=>old.name===b.name)
      })}
      return {id:'candidate'}
    }
    if(path.endsWith('/candidate?include=modules')){
      if(state.corrupt)state.candidate.modules[0].content_base64='wrong'
      return state.candidate
    }
    assert.fail(path)
  }
  return state
}
test('pins inheritance, verifies version, then switches traffic once',async()=>{
  const f=fixture()
  const result=await deploy(f.pkg,f.api,async()=>assert.equal(f.activated,0))
  assert.equal(result.previous,'active')
  assert.equal(result.version,'candidate')
  assert.equal(f.activated,1)
  assert.equal((await deploy(f.pkg,f.api,async()=>{})).unchanged,true)
  assert.equal(f.activated,1)
})
test('drift, stale checkout, unexpected bindings, cross-wiring and incomplete uploads stop activation',async()=>{
  for(const scenario of ['changed','split','extra','db','corrupt','stale','schema']){
    const f=fixture()
    if(scenario==='db')f.active.bindings[0].database_id=production.bindings[0].database_id
    if(scenario==='extra')f.active.bindings.push({name:'ISOLATED_RESTORE',type:'plain_text'})
    if(scenario==='schema')f.pkg.meta={...meta,migrations:production.migrations_tree}
    f[scenario]=true
    await assert.rejects(deploy(f.pkg,f.api,async()=>{if(f.stale)throw Error('stale')}))
    assert.equal(f.activated,0,scenario)
  }
})
