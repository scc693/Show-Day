const origin='https://showday-2.clearteck.org'
const issuer='https://clearteck.cloudflareaccess.com'
const enc=new TextEncoder()
const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
const parse=s=>JSON.parse(new TextDecoder().decode(decode(s)))
let keys=[],refreshAt=0

async function authorized(req,env){
  const parts=req.headers.get('Cf-Access-Jwt-Assertion')?.split('.')
  if(parts?.length!==3||!env.AUD||!env.OWNER)return false
  const [header,payload,signature]=parts
  const {alg,kid}=parse(header)
  const claims=parse(payload),now=Date.now()/1000
  if(alg!=='RS256'||!kid||claims.iss!==issuer||!Array.isArray(claims.aud)||
    !claims.aud.includes(env.AUD)||!Number.isFinite(claims.exp)||claims.exp<=now||
    claims.nbf>now||claims.email?.toLowerCase()!==env.OWNER.toLowerCase())return false
  if(now>=refreshAt||!keys.some(k=>k.kid===kid)){
    // With the January 2026 runtime, manual returns a 3xx without following it.
    const response=await fetch(issuer+'/cdn-cgi/access/certs',{redirect:'manual'})
    if(!response.ok)return false
    keys=(await response.json()).keys
    refreshAt=now+300
  }
  const jwk=keys.find(k=>k.kid===kid&&k.kty==='RSA')
  if(!jwk)return false
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify'])
  return crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(signature),enc.encode(header+'.'+payload))
}

function reply(status,body='',type='text/plain'){
  return new Response(body,{status,headers:{
    'Content-Type':type+'; charset=utf-8','Cache-Control':'private, no-store',
    'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer',
    'X-Robots-Tag':'noindex, nofollow',
    'Content-Security-Policy':"default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'"
  }})
}
function valid(s,base){
  const short=v=>typeof v==='string'&&v.trim()&&v.length<=54
  return short(s?.manager)&&Array.isArray(s.people)&&s.people.length>0&&
    s.people.every(p=>short(p.name)&&['Adult','Junior'].includes(p.group))&&
    Array.isArray(s.entries)&&s.entries.every(e=>short(e.name)&&short(e.table)&&
      Number.isInteger(e.owner)&&s.people[e.owner]&&categories.includes(e.dept)&&
      ['Expected','Checked in','Judged'].includes(e.status))&&
    Array.isArray(s.spaces)&&s.spaces.length===2&&s.spaces.every((v,i)=>
      v.name===base.spaces[i].name&&v.booth===base.spaces[i].booth&&short(v.note)&&typeof v.ready==='boolean')&&
    Array.isArray(s.team)&&s.team.length===base.team.length&&s.team.every((v,i)=>
      v.name===base.team[i].name&&['Volunteer','Map editor','No access'].includes(v.role))&&
    Array.isArray(s.closed)&&s.closed.every(i=>Number.isInteger(i)&&i>0&&i<7)
}
async function workspace(req,db){
  const row=await db.prepare('SELECT revision,snapshot FROM workspace WHERE id=1').first()
  if(!row)return reply(503)
  const current=JSON.parse(row.snapshot)
  if(req.method==='GET')return reply(200,JSON.stringify({revision:row.revision,state:current}),'application/json')
  if(req.method!=='PUT')return reply(405)
  if(req.headers.get('Origin')!==origin||req.headers.get('Content-Type')!=='application/json')return reply(403)
  if(Number(req.headers.get('Content-Length'))>256000)return reply(413)
  const bytes=await req.arrayBuffer()
  if(bytes.byteLength>256000)return reply(413)
  let change
  try{
    change=JSON.parse(new TextDecoder().decode(bytes))
    if(!valid(change.state,current))return reply(400)
  }catch{return reply(400)}
  if(change.revision!==row.revision)return reply(409)
  const result=await db.prepare('UPDATE workspace SET revision=revision+1,snapshot=? WHERE id=1 AND revision=?')
    .bind(JSON.stringify(change.state),change.revision).run()
  return reply(result.meta.changes===1?200:409)
}
export default {
  async fetch(req,env){
    const url=new URL(req.url)
    if(url.origin!==origin||url.searchParams.has('shared')||url.searchParams.has('classic'))return reply(403)
    if(!await authorized(req,env).catch(()=>false)){
      if(url.pathname!=='/')return reply(403,'Access verification failed.')
      return reply(403,`<!doctype html><html lang="en"><meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <title>Show Day · Sign-in check</title>
        <main style="font:17px/1.5 system-ui;color:#123b30;max-width:32rem;margin:10vh auto;padding:1rem">
          <h1>Show Day 2.0</h1><p>We couldn’t verify this session. No fair data was loaded.</p>
          <a href="/">Try again</a> or <a href="/cdn-cgi/access/logout">sign out and start over</a>.
        </main></html>`,'text/html')
    }
    if(url.pathname==='/api/fairs/0')return workspace(req,env.PINE)
    if(url.pathname==='/api/fairs/1')return workspace(req,env.CEDAR)
    if(req.method!=='GET'||!Object.hasOwn(files,url.pathname))return reply(404)
    return reply(200,...files[url.pathname])
  }
}
