import {healthIdentity} from './identity.js'
import {sharedDesk,revision,exhibit,entryPage,logPage,Conflict,Invalid} from './db.js'
import {tables,rights,Denied} from '../public/fair.js'

const send=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
const unpack=s=>JSON.parse(new TextDecoder().decode(decode(s)))

// Bound actual bytes even when a streamed request has no Content-Length.
async function readBody(request, limit) {
  if(Number(request.headers.get('Content-Length'))>limit) return null
  const reader=request.body?.getReader()
  if(!reader) throw new SyntaxError('Missing input.')
  const decoder=new TextDecoder('utf-8',{fatal:true})
  let size=0, text=''
  try {
    for(;;){
      const {value,done}=await reader.read()
      if(done) break
      size+=value.byteLength
      if(size>limit){
        await reader.cancel()
        return null
      }
      try {text+=decoder.decode(value,{stream:true})}
      catch {throw new SyntaxError('Invalid UTF-8.')}
    }
    try {return text+decoder.decode()}
    catch {throw new SyntaxError('Invalid UTF-8.')}
  } finally {reader.releaseLock()}
}

export async function authenticate(request,env) {
  const token=request.headers.get('Cf-Access-Jwt-Assertion')
  const {ACCESS_ISSUER:issuer,ACCESS_AUD:aud,ROLES_JSON:roles}=env
  if(!token || !aud || !roles || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)) return null
  const parts=token.split('.')
  if(parts.length!==3) return null
  const [h,p,s]=parts, header=unpack(h)
  if(header.alg!=='RS256' || !header.kid) return null
  // Workers supports manual redirect handling. Reject redirects via response.ok.
  const response=await fetch(issuer+'/cdn-cgi/access/certs',{redirect:'manual',cf:{cacheTtl:300,cacheEverything:true}})
  if(!response.ok) return null
  const key=(await response.json()).keys.find(k=>k.kid===header.kid && k.kty==='RSA')
  if(!key) return null
  const pub=await crypto.subtle.importKey('jwk',key,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify'])
  if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',pub,decode(s),new TextEncoder().encode(h+'.'+p))) return null
  const jwt=unpack(p), now=Date.now()/1000
  if(jwt.iss!==issuer || ![jwt.aud].flat().includes(aud) || !Number.isFinite(jwt.exp) ||
    jwt.exp<=now || (jwt.nbf!=null && !(jwt.nbf<=now)) || !jwt.sub || !jwt.email || jwt.type!=='app') return null
  const email=jwt.email.toLowerCase()
  const configured=JSON.parse(roles)[email]
  // Preserve the existing role map. Never extend production access.
  const staging=new URL(request.url).origin==='https://showday-staging.clearteck.org'
  const role=staging && email===env.STAGING_ADMIN_EMAIL?.toLowerCase()?'admin':configured
  return ['admin','judge','desk'].includes(role)?{role,id:jwt.sub}:null
}

export default {
  async fetch(request,env) {
    const url=new URL(request.url)
    if(url.pathname==='/healthz') {
      if(request.method!=='GET') return send({error:'Unsupported method.'},405)
      try {
        const required={
          table:['entries','exhibitors','events','receipts','fair_generation',...tables],
          index:['by_exhibitor','adult_placing','stable_entry','linked_account','numbered','one_seat','decision_version','occupied','placed'],
          trigger:['require_id','immutable_id']
        }
        const [schema,generation]=await env.DB.batch([
          env.DB.prepare('SELECT type,name FROM sqlite_master'),
          env.DB.prepare('SELECT length(generation) AS size FROM fair_generation WHERE singleton=1'),
          env.DB.prepare('SELECT operationId,revision,scope,action,target,fingerprint,time,zone FROM receipts LIMIT 0'),
          env.DB.prepare('SELECT e.id,e.station,e.status,e.reason,e.origin,p.person,v.revision FROM entries e JOIN exhibitors p USING(person) CROSS JOIN events v LIMIT 0'),
          ...tables.map(k=>env.DB.prepare('SELECT id,data FROM '+k+' LIMIT 0'))
        ])
        if(generation.results[0]?.size!==32)return send({ok:false},503)
        for(const [type,names] of Object.entries(required)){
          if(names.some(name=>!schema.results.some(r=>r.type===type && r.name===name)))return send({ok:false},503)
        }
        return send(await healthIdentity(env,url))
      } catch {
        return send({ok:false},503)
      }
    }
    if(!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    const login=url.pathname==='/api/login' && request.method==='GET'
    const lookup=url.pathname==='/api/receipt'
    const checkRevision=url.pathname==='/api/revision'
    const checkExhibit=url.pathname==='/api/exhibit'
    const queue=url.pathname==='/api/queue'
    const logs=url.pathname==='/api/log'
    const page=logs || queue || url.pathname==='/api/entries'
    if(!login && !page && !checkExhibit && !lookup && !checkRevision && url.pathname!=='/api/desk') return send({error:'Unknown route.'},404)
    if(!env.DB || !env.ACCESS_AUD || !env.ACCESS_ISSUER || !env.ROLES_JSON)
      return send({error:'Shared desk is not configured.'},503)
    const actor=await authenticate(request,env).catch(()=>null)
    if(!actor) return send({error:'Sign in through Access with an assigned fair role.'},403)
    if(login) return new Response(null,{status:303,headers:{Location:'/?shared=1','Cache-Control':'no-store'}})
    try {
      if(checkRevision || checkExhibit || page){
        if(request.method!=='GET')return send({error:'Unsupported method.'},405)
        if(logs)return send(await logPage(env.DB,actor,url.origin,url.searchParams))
        if(page)return send(await entryPage(env.DB,actor,url.origin,url.searchParams,queue))
        if(checkExhibit)return send(await exhibit(env.DB,actor,url.origin,url.searchParams.getAll('tag')))
        return send(await revision(env.DB,actor,url.origin,url.searchParams.get('session')))
      }
      const routine=request.headers.get('X-Show-Day-View')==='current'
      const view=data=>send(actor.role==='admin'?{...data,canRestore:env.ISOLATED_RESTORE==='yes'}:data)
      if(!lookup && request.method==='GET') return view(await sharedDesk(env.DB,actor,url.origin,null,false,routine))
      if(request.method!=='POST') return send({error:'Unsupported method.'},405)
      if(request.headers.get('Origin')!==url.origin || request.headers.get('Content-Type')!=='application/json')
        return send({error:'Use the Show Day form.'},403)
      const body=await readBody(request,8*1024*1024)
      if(body===null) return send({error:'Request too large.'},413)
      const op=JSON.parse(body)
      if(!op || typeof op.action!=='string' || !rights[actor.role]?.includes(op.action)) return send({error:'Not authorized.'},403)
      if(['recover','restore'].includes(op.action) && env.ISOLATED_RESTORE!=='yes') return send({error:'Restore requires an isolated target.'},403)
      return view(await sharedDesk(env.DB,actor,url.origin,op,lookup,routine))
    } catch(e) {
      if(e instanceof Denied) return send({error:e.message},403)
      if(checkRevision || checkExhibit || page){
        if(e instanceof Invalid) return send({error:e.message},422)
        return send({error:page?'Page unavailable. Try again.':checkExhibit?'Exhibit unavailable. Try again.':'Revision unavailable. Try again.'},503)
      }
      if(e instanceof Conflict) return send({error:e.message},409)
      if(e instanceof Invalid) return send({error:e.message},422)
      if(e instanceof SyntaxError) return send({error:'Invalid input.'},400)
      return send({error:'Storage unavailable. Refresh to check the last save.'},503)
    }
  }
}
