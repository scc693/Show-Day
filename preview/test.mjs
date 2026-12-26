import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {generateKeyPairSync,sign} from 'node:crypto'
import {seed} from '../public/fixtures.js'
const worker=(await import('data:text/javascript;base64,'+execFileSync(process.execPath,['preview/build.mjs']).toString('base64'))).default
const fixture=i=>{
  const db=new DatabaseSync(':memory:')
  db.exec(readFileSync('preview/schema.sql','utf8'))
  db.prepare('INSERT INTO workspace VALUES(1,1,?)').run(JSON.stringify(seed(i)))
  return {prepare(sql){
    const s=db.prepare(sql)
    return {first:()=>s.get(),bind:(...args)=>({run:()=>({meta:s.run(...args)})})}
  }}
}
const env={PINE:fixture(0),CEDAR:fixture(1),OWNER:'owner@example.invalid',AUD:'synthetic'}
const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048})
const issuer='https://clearteck.cloudflareaccess.com'
let redirectKeys=true
globalThis.fetch=async (url,options)=>{
  // Match the deployed 2026-01-01 Workers compatibility date.
  if(options.redirect==='error')throw new TypeError('Unsupported redirect mode')
  assert.equal(options.redirect,'manual')
  if(redirectKeys)return Response.redirect('https://other.invalid/')
  assert.equal(url,issuer+'/cdn-cgi/access/certs')
  return Response.json({keys:[{kid:'local',...publicKey.export({format:'jwk'})}]})
}
const encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url')
function token(overrides={}){
  const base=encode({kid:'local',alg:'RS256'})+'.'+encode({iss:issuer,exp:Date.now()/1000+90,email:env.OWNER,aud:[env.AUD],...overrides})
  return base+'.'+sign('RSA-SHA256',Buffer.from(base),privateKey).toString('base64url')
}
const origin='https://showday-2.clearteck.org'
const call=(path,body,jwt=token(),source=origin)=>worker.fetch(new Request(origin+path,{
  method:body?'PUT':'GET',body:JSON.stringify(body),
  headers:{Origin:source,'Content-Type':'application/json','Cf-Access-Jwt-Assertion':jwt}
}),env)
const pine='/api/fairs/0',cedar='/api/fairs/1'
const refused=await call('/')
assert.equal(refused.status,403)
assert.match(await refused.text(),/Try again/)
redirectKeys=false
for(const jwt of ['',token({aud:['other']}),token({exp:1}),token({email:'other@example.invalid'}),token({iss:'other'})]){
  for(const p of ['/',pine,'/desk.js','/?suite','/?visit=example','/suite.js','/core/domain.js'])assert.equal((await call(p,undefined,jwt)).status,403)
}
for(const path of ['/?shared=1','/?classic'])assert.equal((await call(path)).status,403)
for(const path of ['/','/start.js','/desk.js','/persistence.js'])assert.equal((await call(path)).status,200)
for(const path of ['/?desk','/?visit=example','/suite.css','/suite.js','/icons.js','/desk.js','/start.js']){
  assert.equal((await call(path)).status,200,path)
}
// Follow the browser's import graph, including lazy imports, so a missing module fails the build.
const checked=new Set()
async function checkImports(path){
  if(checked.has(path))return
  checked.add(path)
  const response=await call(path)
  assert.equal(response.status,200,path)
  assert.match(response.headers.get('content-type'),/javascript/)
  const source=await response.text()
  for(const [,relative] of source.matchAll(/(?:from\s*|import\(\s*)['"](\.[^'"]+\.js)['"]/g)){
    await checkImports(new URL(relative,origin+path).pathname)
  }
}
await checkImports('/start.js')
assert.ok(checked.has('/core/domain.js')&&checked.has('/vault.js'))
for(const path of ['/loopback.js','/workspace.js','/lab/api.mjs'])assert.equal((await call(path)).status,404)
const snapshot=async p=>(await call(p)).json()
const before=await snapshot(cedar),change=await snapshot(pine)
change.state.entries[0].table='Z9'
assert.equal((await call(pine,change,token(),'https://other.invalid')).status,403)
assert.equal((await call(pine,change)).status,200)
assert.equal((await call(pine,change)).status,409)
assert.equal((await snapshot(pine)).state.entries[0].table,'Z9')
assert.deepEqual(await snapshot(cedar),before)
console.log('Passed access, guard, asset, isolation and stale write checks')
