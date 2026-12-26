// No API listener. Only the same static, CSP-restricted rehearsal used in tests.
import '../build.mjs'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
const mime={html:'text/html',css:'text/css',js:'text/javascript',txt:'text/plain'}
const port=Number(process.env.PORT||8173)
const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)||req.method!=='GET'){
    res.writeHead(403).end()
    return
  }
  const path=req.url.split('?')[0]
  const file=path==='/'?'/index.html':path
  if(!/^\/(core\/)?[a-zA-Z0-9_-]+\.(js|css|html|txt)$/.test(file)){
    res.writeHead(404).end()
    return
  }
  try{
    const body=await readFile(new URL('../public'+file,import.meta.url))
    res.writeHead(200,{'Content-Type':mime[file.split('.').pop()]+'; charset=utf-8'}).end(body)
  }catch{res.writeHead(404).end()}
})
server.listen(port,'127.0.0.1',()=>console.log('Local practice http://127.0.0.1:'+port+'/?suite'))
