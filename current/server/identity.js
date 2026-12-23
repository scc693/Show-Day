// The DB probe runs first. The marker must come from this version's static assets.
export async function healthIdentity(env,url){
  const hosts={'showday-staging.clearteck.org':'staging','showday.clearteck.org':'production'}
  const environment=hosts[url.hostname]
  if(!environment && !env.RELEASE_META)return {ok:true,release:env.RELEASE||'local'}
  const meta=JSON.parse(env.RELEASE_META)
  if(meta.environment!==environment || meta.release!==env.RELEASE ||
     ![meta.release,meta.tree,meta.migrations].every(value=>/^[a-f0-9]{40}$/.test(value)) ||
     ![meta.assets,meta.bundle].every(value=>/^[a-f0-9]{64}$/.test(value)))throw Error('Release identity invalid')
  const marker=await env.ASSETS.fetch(new Request(new URL('/release.json',url)))
  if(marker.status!==200 || await marker.text()!==env.RELEASE_META)throw Error('Asset release mismatch')
  return {ok:true,...meta}
}
