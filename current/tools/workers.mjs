// Cloudflare API operations. The first write creates an asset session. Traffic
// moves only after the inactive version passes readback and the guards still hold.
const ensure=(ok,message)=>{if(!ok)throw Error(message)}
const routing=['/api/*','/healthz']
const script=target=>'/workers/scripts/'+target.worker
const versions=target=>'/workers/workers/'+target.worker_id+'/versions'
const current=async(target,api)=>{
  const {deployments}=await api('GET',script(target)+'/deployments')
  const latest=deployments[0]
  ensure(latest?.id && latest.versions.length===1 && latest.versions[0].percentage===100,'Expected one active version at 100%')
  return latest
}
function validate(config,environment,version){
  const target=config.environments[environment],staging=environment==='staging'
  ensure(target.worker===(staging?'showday-staging':'showday') && target.database_name===(staging?'showday-staging':'showday-production'),
    'Wrong deployment target')
  const db=target.bindings.find(x=>x.name==='DB').database_id
  ensure(db && db!==config.environments[staging?'production':'staging'].bindings.find(x=>x.name==='DB').database_id,
    'Environment databases must be separate')
  const required={DB:'d1',ASSETS:'assets',RELEASE:'plain_text',ROLES_JSON:'secret_text',
    ACCESS_AUD:staging?'plain_text':'secret_text',ACCESS_ISSUER:staging?'plain_text':'secret_text'}
  if(staging)required.STAGING_ADMIN_EMAIL='secret_text'
  const bindings=Object.fromEntries(version.bindings.map(b=>[b.name,b]))
  if(bindings.RELEASE_META)required.RELEASE_META='plain_text'
  ensure(version.bindings.length===Object.keys(required).length &&
    Object.entries(required).every(([name,type])=>bindings[name]?.type===type),'Unexpected Worker bindings')
  ensure(bindings.DB.database_id===db && version.main_module===config.main &&
    version.compatibility_date===config.compatibility_date,'D1, entry point or runtime mismatch')
  return bindings
}

export async function inspect(config,environment,api){
  const target=config.environments[environment]
  const deployment=await current(target,api)
  const id=deployment.versions[0].version_id
  const active=await api('GET',versions(target)+'/'+id+'?include=modules')
  ensure(active.id===id,'Unknown active version')
  const bindings=validate(config,environment,active)
  const subdomain=await api('GET',script(target)+'/subdomain')
  ensure(subdomain.enabled===false && subdomain.previews_enabled===false,'Check alternate routes')
  return {deployment,active,bindings}
}

async function assets(target,pkg,api){
  const session=await api('POST',script(target)+'/assets-upload-session',{manifest:pkg.manifest})
  let completion=session.buckets.length?null:session.jwt
  for(const bucket of session.buckets){
    const form=new FormData()
    for(const hash of bucket){
      ensure(Object.values(pkg.manifest).some(x=>x.hash===hash),'Unexpected asset')
      const {data,mime}=pkg.uploads[hash]
      form.append(hash,new Blob([data],{type:mime}),hash)
    }
    const result=await api('POST','/workers/assets/upload?base64=true',form,session.jwt)
    if(result?.jwt)completion=result.jwt
  }
  ensure(completion,'Missing asset completion ticket')
  return {jwt:completion,config:{run_worker_first:routing,html_handling:'auto-trailing-slash',not_found_handling:'none'}}
}

export async function deploy(pkg,api,guard){
  const {config,meta,modules}=pkg
  const {environment,release,tree}=meta
  const target=config.environments[environment]
  ensure(meta.migrations===target.migrations_tree,'Migrations need a reviewed cutover')
  const {deployment,active,bindings}=await inspect(config,environment,api)
  const text=JSON.stringify(meta)
  if(bindings.RELEASE_META?.text===text && bindings.RELEASE.text===release){
    verify(active)
    return {release,version:active.id,unchanged:true}
  }
  const inherited=Object.keys(bindings).filter(name=>!['DB','ASSETS','RELEASE','RELEASE_META'].includes(name))
  const message='Show Day '+environment+' '+release+' tree '+tree
  const candidate=await api('POST',versions(target)+'?deploy=false',{
    main_module:config.main,compatibility_date:config.compatibility_date,modules,
    annotations:{'workers/tag':release,'workers/message':message},
    bindings:[
      ...inherited.map(name=>({name,type:'inherit',version_id:active.id})),
      {name:'DB',type:'d1',database_id:bindings.DB.database_id},{name:'ASSETS',type:'assets'},
      {name:'RELEASE',type:'plain_text',text:release},{name:'RELEASE_META',type:'plain_text',text}
    ],
    assets:await assets(target,pkg,api)
  })
  function verify(v){
    const received=validate(config,environment,v)
    ensure(received.RELEASE.text===release && received.RELEASE_META?.text===text,'Release label mismatch')
    for(const name of ['ACCESS_AUD','ACCESS_ISSUER']){
      ensure(received[name].text===bindings[name].text,'Access settings changed')
    }
    ensure(JSON.stringify(v.assets?.config?.run_worker_first)===JSON.stringify(routing) &&
      v.assets.config.not_found_handling==='none','Worker routing mismatch')
    ensure(modules.length===v.modules.length && modules.every(m=>v.modules.some(actual=>
      actual.name===m.name && actual.content_type===m.content_type && actual.content_base64===m.content_base64)),
      'Uploaded module mismatch')
  }
  ensure(candidate.id && candidate.id!==active.id,'Missing candidate version')
  const uploaded=await api('GET',versions(target)+'/'+candidate.id+'?include=modules')
  ensure(uploaded.id===candidate.id,'Version mismatch')
  verify(uploaded)
  await guard()
  ensure((await current(target,api)).id===deployment.id,'Active deployment changed')
  await api('POST',script(target)+'/deployments',{strategy:'percentage',
    annotations:{'workers/message':message},versions:[{version_id:candidate.id,percentage:100}]})
  const after=await inspect(config,environment,api)
  ensure(after.active.id===candidate.id,'Active version did not match. Check traffic.')
  verify(after.active)
  return {release,version:candidate.id,previous:active.id,deployment:after.deployment.id}
}
