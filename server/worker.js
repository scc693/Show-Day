import {healthIdentity} from './identity.js'
import {snapshot,change,visible,Conflict,Invalid} from './db.js'
import {allowed} from '../public/rules.js'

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
  const response=await fetch(issuer+'/cdn-cgi/access/certs',{redirect:'manual',cf:{cacheTtl:300,cacheEverything:true}})
  if(!response.ok) return null
  const key=(await response.json()).keys.find(k=>k.kid===header.kid && k.kty==='RSA')
  if(!key) return null
  const pub=await crypto.subtle.importKey('jwk',key,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify'])
  if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',pub,decode(s),new TextEncoder().encode(h+'.'+p))) return null
  const jwt=unpack(p), now=Date.now()/1000
  if(jwt.iss!==issuer || ![jwt.aud].flat().includes(aud) || !Number.isFinite(jwt.exp) ||
    jwt.exp<=now || (jwt.nbf!=null && !(jwt.nbf<=now)) || !jwt.sub || !jwt.email || jwt.type!=='app') return null
  const role=JSON.parse(roles)[jwt.email.toLowerCase()]
  return ['admin','judge','desk'].includes(role)?{role,id:jwt.sub}:null
}

export default {
  async fetch(request,env) {
    const url=new URL(request.url)
    if(url.pathname==='/healthz') {
      if(request.method!=='GET') return send({error:'Unsupported method.'},405)
      try {
        // Resolve the live joins and the revision table without returning fair data.
        await env.DB.prepare('SELECT e.tag, p.person, v.revision FROM entries e JOIN exhibitors p USING(person) CROSS JOIN events v LIMIT 0').all()
        return send(await healthIdentity(env,url))
      } catch {
        return send({ok:false},503)
      }
    }
    if(!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    const login=url.pathname==='/api/login' && request.method==='GET'
    if(!login && url.pathname!=='/api/desk') return send({error:'Unknown route.'},404)
    if(!env.DB || !env.ACCESS_AUD || !env.ACCESS_ISSUER || !env.ROLES_JSON)
      return send({error:'Shared desk is not configured.'},503)
    const actor=await authenticate(request,env).catch(()=>null)
    if(!actor) return send({error:'Sign in through Access with an assigned fair role.'},403)
    if(login) return new Response(null,{status:303,headers:{Location:'/?shared=1','Cache-Control':'no-store'}})
    try {
      if(request.method==='GET') return send(visible(await snapshot(env.DB),actor.role))
      if(request.method!=='POST') return send({error:'Unsupported method.'},405)
      if(request.headers.get('Origin')!==url.origin || request.headers.get('Content-Type')!=='application/json')
        return send({error:'Use the Show Day form.'},403)
      const body=await readBody(request,8*1024*1024)
      if(body===null) return send({error:'Request too large.'},413)
      const op=JSON.parse(body)
      if(!op || typeof op.action!=='string' || !allowed(actor.role,op.action)) return send({error:'Not authorized.'},403)
      return send(visible(await change(env.DB,actor,op),actor.role))
    } catch(e) {
      if(e instanceof Conflict) return send({error:e.message},409)
      if(e instanceof Invalid) return send({error:e.message},422)
      if(e instanceof SyntaxError) return send({error:'Invalid input.'},400)
      return send({error:'Storage unavailable. Refresh to check the last save.'},503)
    }
  }
}
