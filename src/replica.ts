import {apply,command,member,uid} from './domain.ts'
import type {Fair,Context,Command} from './domain.ts'
import {requireThat as check} from './catalog.ts'

type Entry={ctx:Context,cmd:Command}
type Host=Context['host']
export type Replica={base:Fair,head:Fair,journal:Entry[]}
export type Window={start:number,end:number}
export type Installation={cloud:Replica,site:Replica,online:boolean,pending:Entry[],review:Entry[],window?:Window}
export function install(fair:Fair):Installation{
  const replica={base:fair,head:fair,journal:[]}
  return {cloud:structuredClone(replica),site:structuredClone(replica),online:true,pending:[],review:[]}
}
export function append(replica:Replica,entry:Entry){
  const {cmd,ctx}=entry
  const old=replica.journal.find(e=>e.cmd.operation===cmd.operation)
  if(old){
    if(ctx.account!==':visitor')member(replica.head,ctx.account)
    check(ctx.account===old.ctx.account&&JSON.stringify(cmd)===JSON.stringify(old.cmd),'Operation ID reused.')
    return replica.head.audit[old.cmd.revision]
  }
  replica.head=apply(replica.head,ctx,cmd)
  replica.journal.push(entry)
  return replica.head.audit.at(-1)!
}
// Only resolve old short codes while replaying committed history, at the original revision.
export function replayEntry(head:Fair,entry:Entry):Entry{
  const {cmd}=entry
  if(cmd.change.type!=='scan'||cmd.change.code.trim().length>24)return entry
  const code=cmd.change.code.trim().toUpperCase()
  const pass=head.rows.find(r=>r.module==='tickets'&&r.edition===head.edition&&r.data.code===code)
  check(pass,'Missing historical pass.')
  return {...entry,cmd:{...cmd,change:{type:'scan',code:pass.id}}}
}
export function replicate(from:Replica,to:Replica,limit=Infinity){
  check(JSON.stringify(from.base)===JSON.stringify(to.base)&&to.journal.length<=from.journal.length,'Incompatible checkpoints.')
  check(to.journal.every((e,i)=>JSON.stringify(e)===JSON.stringify(from.journal[i])),'Divergent history. Stop and reconcile.')
  for(const entry of from.journal.slice(to.journal.length,to.journal.length+limit)){
    append(to,replayEntry(to.head,structuredClone(entry)))
    // Retain the exact source entry for subsequent prefix checks.
    to.journal[to.journal.length-1]=structuredClone(entry)
  }
  if(to.journal.length===from.journal.length)check(JSON.stringify(to.head)===JSON.stringify(from.head),'Replica verification failed.')
}
export function active(pair:Installation){return pair[pair.cloud.head.authority]}
export function sync(pair:Installation){
  check(pair.online,'Disconnected.')
  const writer=active(pair)
  const other=pair[writer.head.authority==='site'?'cloud':'site']
  replicate(writer,other)
  while(pair.pending.length){
    const request=pair.pending[0]
    const cmd={...command(writer.head,request.cmd.change),operation:request.cmd.operation}
    // A closed facility or disabled rentals must not strand the entire site.
    const change=cmd.change
    if(change.type!=='add'||change.module!=='rentals')throw Error('Unexpected public submission')
    if(!writer.head.enabled.includes('rentals')||!writer.head.rows.some(r=>
      r.id===change.fields.facility&&r.module==='facilities'&&r.status==='Active'&&r.data.published==='Published')){
      pair.review.push(request)
    }else append(writer,{ctx:{...request.ctx,host:writer.head.authority},cmd})
    pair.pending.shift()
  }
  replicate(writer,other)
}
export function changeConnection(pair:Installation,account:string,expected:Fair,online:boolean,action:'transfer'|'network',now:number){
  const head=active(pair).head
  check(member(head,account).role==='Owner'&&head.id===expected.id&&head.generation===expected.generation&&
    head.revision===expected.revision&&head.epoch===expected.epoch&&pair.online===online,'Refresh the workspace.')
  if(action==='transfer')return transfer(pair,account,now)
  check(head.authority==='site','Transfer to site first.')
  pair.online=!online
  if(pair.online)sync(pair)
}
export function transfer(pair:Installation,account:string,now:number){
  check(pair.online,'Reconnect before handoff.')
  const writer=active(pair)
  check(member(writer.head,account).role==='Owner','Owner required.')
  const host=writer.head.authority,target=host==='cloud'?'site':'cloud'
  const window=writer.head.window??pair.window // Pre-command installations
  if(target==='site')check(window&&now>=window.start&&now<window.end,'Outside the scheduled window.')
  sync(pair)
  const cmd=command(writer.head,{type:'handoff',target,checkpoint:writer.head.revision})
  append(writer,{ctx:{account,host,now},cmd})
  replicate(writer,pair[target])
  if(target==='cloud')delete pair.window
}
export function submitRequest(pair:Installation,fields:Record<string,string>,now:number,operation=uid()){
  const state=pair.cloud.head
  const ctx:Context={account:':visitor',host:'cloud',now}
  const cmd={...command(state,{type:'add',module:'rentals',fields}),operation}
  const prior=pair.review.find(e=>e.cmd.operation===operation)||pair.pending.find(e=>e.cmd.operation===operation)||pair.cloud.journal.find(e=>e.cmd.operation===operation)
  if(prior){
    check(prior.ctx.account===ctx.account&&JSON.stringify(prior.cmd.change)===JSON.stringify(cmd.change),'Operation ID reused.')
    return
  }
  // Validate against the last published copy. A request never reserves capacity.
  apply({...state,authority:'cloud'},ctx,cmd)
  if(state.authority==='site'){
    pair.pending.push({ctx,cmd})
    if(pair.online)sync(pair)
  }else append(pair.cloud,{ctx,cmd})
}
