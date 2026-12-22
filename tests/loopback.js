// Disposable Worker harness. Only test identities, generated keys and in-memory databases.
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {database} from './database.js'
import worker from '../server/worker.js'

const DB=database(),isolated=database()
const roles={office:'admin',pat:'desk',alex:'desk',dana:'judge',lee:'judge',sam:'judge',expired:'desk'}
const env={DB,ACCESS_AUD:'test',ACCESS_ISSUER:'https://test.cloudflareaccess.com',
  ROLES_JSON:JSON.stringify(Object.fromEntries(Object.entries(roles).map(([k,v])=>[k+'@example.org',v])))}
const key=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify'])
const pub=await crypto.subtle.exportKey('jwk',key.publicKey)
globalThis.fetch=async()=>Response.json({keys:[{...pub,kid:'test'}]})
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1:'+server.address().port)
  if(!url.pathname.startsWith('/api/')){
    const file=url.pathname==='/'?'index.html':url.pathname.slice(1)
    if(!/^[a-z]+\.(css|js|html)$/.test(file))return res.writeHead(404).end()
    try{
      const bytes=readFileSync('public/'+file)
      return res.writeHead(200,{'Content-Type':'text/'+(file.endsWith('.js')?'javascript':file.split('.')[1])}).end(bytes)
    }catch{return res.writeHead(404).end()}
  }
  const sub=req.headers['x-profile']
  const msg=encode({alg:'RS256',kid:'test'})+'.'+encode({type:'app',aud:['test'],iss:env.ACCESS_ISSUER,sub,
    email:sub+'@example.org',exp:sub==='expired'?1:Date.now()/1000+60})
  const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key.privateKey,Buffer.from(msg))
  const headers={...req.headers,'Cf-Access-Jwt-Assertion':msg+'.'+Buffer.from(sig).toString('base64url')}
  const chunks=[]
  for await(const chunk of req)chunks.push(chunk)
  const request=new Request(url,{method:req.method,headers,body:chunks.length?Buffer.concat(chunks):undefined})
  const response=await worker.fetch(request,req.headers['x-isolated']?{...env,DB:isolated,ISOLATED_RESTORE:'yes'}:env)
  res.writeHead(response.status,Object.fromEntries(response.headers))
  res.end(Buffer.from(await response.arrayBuffer()))
})
server.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port))
