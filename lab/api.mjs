// In-process request harness. Identity and tenant binding come from the trusted test host.
import {view,member,portal,command} from '../src/domain.ts'
import {admin,can,keys} from '../src/catalog.ts'
export async function handle(request,repo,session,archive){
  const {pathname,searchParams}=new URL(request.url)
  const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
  const route=pathname.slice('/api/v2/'.length)
  if(!pathname.startsWith('/api/v2/'))return reply({},404)
  try{
    const {head:s,journal}=await repo.read()
    if(route==='public'&&request.method==='GET')return reply(portal(s))
    if(route==='requests'&&request.method==='POST'){
      const fields=await request.json()
      const cmd=command(s,{type:'add',module:'rentals',fields})
      cmd.operation=request.headers.get('Idempotency-Key')
      const prior=journal.find(e=>e.cmd.operation===cmd.operation)
      if(prior){
        if(prior.ctx.account!==':visitor'||JSON.stringify(prior.cmd.change)!==JSON.stringify(cmd.change))return reply({},409)
        return reply({status:'Requested'},202)
      }
      const ctx={account:':visitor',host:'cloud',now:Date.now()}
      await repo.execute(ctx,cmd)
      return reply({status:'Requested'},202)
    }
    if(!session||session.fair!==s.id)return reply({},403)
    const {account,host}=session
    const m=member(s,account)
    if(request.method==='POST'&&route==='operations'){
      return reply(await repo.execute({account,host,now:Date.now()},await request.json()))
    }
    if(request.method!=='GET')return reply({},405)
    if(route==='archive'){
      if(!archive||!admin(m)||archive.fair!==s.id)return reply({},403)
      return reply(await archive.search(account,searchParams.get('q')||'',Number(searchParams.get('offset'))))
    }
    if(route==='session')return reply({fair:s.id,role:m.role,generation:s.generation,epoch:s.epoch,revision:s.revision,edition:s.edition})
    if(route==='modules')return reply(s.enabled.filter(k=>can(m,k)))
    if(route==='editions')return reply(s.editions)
    if(route==='operations')return reply(await repo.receipt(account,searchParams.get('id')))
    if(route==='sync'&&admin(m))return reply({epoch:s.epoch,authority:s.authority,revision:s.revision})
    const key=route==='reservations'?'rentals':route
    if(keys.includes(key))return reply(view(s,account,key,Number(searchParams.get('offset'))))
    return reply({},404)
  }catch(error){
    const message=String(error.message)
    if(/Access denied|unavailable|protected|only|require/i.test(message))return reply({},403)
    if(/stale|already|fenced|unique|generation|reused/i.test(message))return reply({},409)
    return reply({},422)
  }
}
