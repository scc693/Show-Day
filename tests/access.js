import assert from 'node:assert/strict'

// Issue only synthetic requests and intercept certificate discovery locally.
export async function access(t,env,url='https://test.example/api/desk'){
  const key=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify'])
  const pub=await crypto.subtle.exportKey('jwk',key.publicKey)
  let redirect=false
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,env.ACCESS_ISSUER+'/cdn-cgi/access/certs')
    assert.equal(options.redirect,'manual')
    if(redirect)return Response.redirect('https://other.example.org/',302)
    return Response.json({keys:[{...pub,kid:'test'}]})
  })
  const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
  const request=async(overrides={},op=null)=>{
    const msg=encode({alg:'RS256',kid:'test'})+'.'+encode({type:'app',aud:['demo'],iss:env.ACCESS_ISSUER,sub:'2',email:'judge@example.org',exp:Date.now()/1000+60,...overrides})
    const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key.privateKey,Buffer.from(msg))
    return new Request(url,{method:op?'POST':'GET',headers:{Origin:new URL(url).origin,'Content-Type':'application/json','Cf-Access-Jwt-Assertion':msg+'.'+Buffer.from(sig).toString('base64url')},body:op?JSON.stringify(op):undefined})
  }
  return {request,setRedirect(value){redirect=value}}
}
