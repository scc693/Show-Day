// Run from the repository root. Only tracked Git objects can enter a release.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
import {deploy, inspect} from './workers.mjs'

const git=(...args)=>execFileSync('git',args,{maxBuffer:16*1024*1024})
const ref=expr=>git('rev-parse',expr).toString().trim()
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const types={js:'application/javascript',html:'text/html',css:'text/css',json:'application/json'}
const requireThat=(ok,error)=>{if(!ok)throw Error(error)}
const branches={staging:'Canary-Build',production:'main'}

export function bundle(environment){
  requireThat(Object.hasOwn(branches,environment),'Specify staging or production')
  const release=ref('HEAD'),tree=ref('HEAD^{tree}'),migrations=ref('HEAD:migrations')
  const read=path=>git('show',release+':'+path)
  const config=JSON.parse(read('deployment.json'))
  const files=git('ls-tree','-r','--name-only',release,config.assets).toString().trim().split('\n')
  const modules=config.modules.map(name=>({
    name,content_type:'application/javascript+module',content_base64:read(name).toString('base64')
  }))
  const manifest={},uploads={}
  function add(path,bytes){
    const ext=path.split('.').pop(),mime=types[ext]
    requireThat(mime && /^\/[a-zA-Z0-9._/-]+$/.test(path) && !manifest[path],'Unknown or duplicate asset '+path)
    const data=bytes.toString('base64'),hash=digest(data+'.'+ext).slice(0,32)
    manifest[path]={hash,size:bytes.length}
    uploads[hash]={data,mime}
  }
  for(const path of files)add(path.slice(config.assets.length),read(path))
  requireThat(manifest['/build.js'] && manifest['/index.html'],'Incomplete assets')
  // Compare source content before injecting the environment and Git label.
  const source=digest(JSON.stringify([modules,manifest,config.main,config.compatibility_date,migrations]))
  delete manifest['/build.js']
  add('/build.js',Buffer.from("export const buildLabel='"+environment+" · "+release.slice(0,12)+"'\n"))
  const meta={environment,release,tree,migrations,assets:digest(JSON.stringify(manifest)),bundle:source}
  add('/release.json',Buffer.from(JSON.stringify(meta)))
  return {config,meta,modules,manifest,uploads}
}

export function authorize(environment,args,sha,env){
  if(environment==='staging'){
    requireThat(!args.length && env.WORKERS_CI_BRANCH===branches.staging && env.WORKERS_CI_COMMIT_SHA===sha,
      'Staging requires the exact Canary-Build commit in Workers Builds')
  }else{
    requireThat(environment==='production' && !env.WORKERS_CI_BRANCH && !env.WORKERS_CI_COMMIT_SHA &&
      args.length===3 && args[0]==='--approve-production' && args[1]===sha && /^[a-f0-9]{40}$/.test(args[2]),
      'Manual release requires approved main SHA and accepted staging SHA')
  }
}

const repo='https://api.github.com/repos/scc693/Show-Day/'
async function github(path){
  const response=await fetch(repo+path,{headers:{'User-Agent':'Show-Day-release','Cache-Control':'no-cache'},
    signal:AbortSignal.timeout(15000)})
  requireThat(response.ok,'GitHub '+path+' returned '+response.status)
  return response.json()
}
export async function checkHead(meta,read=github){
  const head=await read('commits/'+branches[meta.environment])
  requireThat(head.sha===meta.release && head.commit.tree.sha===meta.tree,'Branch or Git tree changed')
}
export async function checkCI(meta,read=github,pause=wait){
  const branch=branches[meta.environment]
  const query='actions/workflows/test.yml/runs?event=push&branch='+branch+'&head_sha='+meta.release
  for(let i=0;i<25;i++){
    const {workflow_runs:runs}=await read(query)
    const run=runs.find(r=>r.event==='push' && r.head_branch===branch && r.head_sha===meta.release)
    if(run?.status==='completed'){
      requireThat(run.conclusion==='success','GitHub tests did not pass')
      console.log('Verified CI',run.html_url)
      return
    }
    if(i<24)await pause(20000)
  }
  throw Error('Timed out waiting for GitHub push tests')
}

async function cf(method,path,body,jwt){
  const {CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:token}=process.env
  requireThat(account && token,'Missing Cloudflare deployment credentials')
  const headers={Authorization:'Bearer '+(jwt||token)}
  if(body && !(body instanceof FormData)){
    headers['Content-Type']='application/json'
    body=JSON.stringify(body)
  }
  const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+path,
    {method,headers,body,redirect:'error',signal:AbortSignal.timeout(60000)})
  const data=await response.json()
  requireThat(response.ok && data.success,method+' '+path+' failed '+response.status+' '+data.errors?.map(e=>e.code))
  return data.result
}
async function main(){
  const [action,environment,...args]=process.argv.slice(2)
  requireThat(['plan','deploy'].includes(action),'Use plan or deploy')
  requireThat(!git('status','--porcelain','--untracked-files=normal').length,'Commit or remove local changes first')
  const pkg=bundle(environment),{config,meta}=pkg
  console.log('Release plan',meta,'worker',config.environments[environment].worker)
  if(action==='plan')return
  authorize(environment,args,meta.release,process.env)
  requireThat(config.environments[environment].migrations_tree===meta.migrations,'Schema cutover requires separate review')
  await checkCI(meta)
  async function guard(){
    await checkHead(meta)
    if(environment==='production'){
      const {active}=await inspect(config,'staging',cf)
      const accepted=JSON.parse(active.bindings.find(b=>b.name==='RELEASE_META').text)
      requireThat(accepted.environment==='staging' && accepted.release===args[2] &&
        accepted.bundle===meta.bundle && active.bindings.find(b=>b.name==='RELEASE').text===args[2],
        'Production content must match the accepted active staging build')
    }
  }
  await guard()
  const result=await deploy(pkg,cf,guard)
  console.log('Deployment verified',result)
  const response=await fetch('https://'+config.environments[environment].worker+'.clearteck.org/healthz',
    {redirect:'manual',signal:AbortSignal.timeout(15000)})
  if(environment==='staging' && response.status===302 &&
    new URL(response.headers.get('location')).hostname.endsWith('.cloudflareaccess.com')){
    console.log('Access gate confirmed. Signed-in health and device acceptance still required.')
    return
  }
  requireThat(environment==='production' && response.ok,'Check live health and Access immediately')
  const health=await response.json()
  requireThat(health.ok===true && Object.keys(meta).every(key=>health[key]===meta[key]),'Live identity mismatch')
}
if(import.meta.main)await main()
