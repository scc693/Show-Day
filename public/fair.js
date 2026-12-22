import {apply,check,identity,validate,scope,choices,catalogFor} from './rules.js'

export const tables=['locations','staff','judges','sessions','seats','settings','history','decisions','vendors','reservations']
export const uid=()=>crypto.randomUUID()
export const find=(list,id)=>list.find(x=>x.id===id)
export const latest=(s,id)=>s.decisions.findLast(d=>d.exhibit===id)
export function initial(rows=[],revision=0){
  return {revision,rows:rows.map(r=>({...r,id:'legacy-'+r.tag,station:null,status:'Present',reason:'',origin:r.award?'Legacy':''})),
    ...Object.fromEntries(tables.map(k=>[k,[]]))}
}
export class Denied extends Error {}
function permit(ok){
  if(!ok) throw new Denied('Access denied. Contact the secretary.')
}
function member(s,actor){
  const p=s.staff.find(x=>x.account===actor.id)
  if(p) permit(p.active && (!p.expiry || p.expiry>=fairNow(s)))
  if(actor.role==='judge') permit(p?.trained)
  return p
}
export const zone=s=>s.settings[0]?.zone||'America/Los_Angeles'
export function fairNow(s){
  return new Date().toLocaleString('sv-SE',{timeZone:zone(s),hour12:false}).slice(0,16).replace(' ','T')
}
export const matches=(r,t)=>scope(r)===scope(t) && r.station===t.station
export function visible(s,actor){
  const p=member(s,actor),role=actor.role
  if(role==='admin') return {...s,role}
  const {revision,locations,settings}=s
  const common={role,revision,locations,settings}
  if(role==='desk') return {...common,rows:s.rows}
  permit(role==='judge')
  const seats=s.seats.filter(a=>a.staff===p.id)
  const sessions=s.sessions.filter(t=>t.published || seats.some(a=>a.session===t.id)).map(t=>({
    ...t,judgeName:find(s.judges,t.judge).name,filled:s.seats.filter(a=>a.session===t.id).length}))
  const assigned=sessions.filter(t=>!t.cancelled && seats.some(a=>a.session===t.id && a.accepted))
  const rows=s.rows.filter(r=>assigned.some(t=>matches(r,t))).map(({id,tag,division,group,section,lot,station,status})=>
    ({id,tag,division,group,section,lot,station,status}))
  const decisions=rows.flatMap(r=>{
    const d=latest(s,r.id)
    return d?[{exhibit:r.id,state:d.state,version:d.version,choice:d.choice,session:d.session,
      reason:d.state==='Returned'?d.reason:''}]:[]
  })
  return {...common,rows,decisions,seats,sessions}
}
export const rights={
  admin:['save','person','restore','status','staff','judge','session','assign','location','move','vendor','reserve','return','review','release','reopen','recover','zone'],
  desk:['save','person','status'],judge:['claim','accept','draft','submit']
}
export function transition(state,actor,op){
  const s=structuredClone(state),{action}=op
  const p=member(s,actor)
  permit(rights[actor.role]?.includes(action) && !['role','actor','actorId'].some(k=>k in op))
  const id=op.id||uid(),now=new Date().toISOString()
  let affected=id
  const reason=()=>{check(typeof op.reason==='string' && op.reason.trim() && op.reason.length<=240,'Give a reason.');return op.reason.trim()}
  function put(key,record){
    const i=s[key].findIndex(r=>r.id===id)
    check(op.id?i>=0:i<0,'Record missing. Refresh.')
    if(i<0)s[key].push({id,...record})
    else s[key][i]={id,...record}
  }
  const empty=()=>check(!s.rows.length && tables.every(k=>!s[k].length),'Restore requires an empty workspace.')
  switch(action){
    case 'restore':
      empty()
      s.rows=initial(apply([],op,actor.role)).rows
      break
    case 'person':
      s.rows=apply(s.rows,op,actor.role)
      affected=op.person
      break
    case 'save': {
      const old=s.rows.find(r=>r.tag===op.original)
      const next=apply(s.rows,op,actor.role)
      const row=next[0],station=op.station===undefined?old?.station||null:op.station||null
      check(!station || find(s.locations,station)?.kind==='Table','Choose an exhibit table.')
      const material=old && (identity.some(k=>old[k]!==row[k]) || old.station!==station)
      if(material && (old.award || latest(s,old.id))){
        permit(actor.role==='admin' && op.clear===true)
        invalidate(s,old,actor.id,'Exhibit correction')
        row.award=''
      }
      Object.assign(row,{id:old?.id||uid(),station,status:old?.status||'Present',reason:old?.reason||'',origin:row.award?old.origin:''})
      affected=row.id
      if(old) Object.assign(old,row)
      else s.rows=next
      break
    }
    case 'status': {
      const r=find(s.rows,id)
      check(r && ['Present','Missing','Withdrawn'].includes(op.status),'Check tag and status.')
      check(!r.award,'Reopen this result first.')
      if(latest(s,id)){
        permit(actor.role==='admin')
        invalidate(s,r,actor.id,reason())
      }
      r.status=op.status
      r.reason=reason()
      break
    }
    default: throw Error('Unknown operation.')
  }
  validate(s.rows)
  s.history.push({id:uid(),actor:actor.id,action,affected,time:now,reason:op.reason||''})
  s.revision++
  return s
}
function invalidate(s,r,actor,reason){
  const d=latest(s,r.id)
  if(d) s.decisions.push({...d,id:uid(),state:'Reopened',version:d.version+1,actor,reason,time:new Date().toISOString(),readBack:false})
  r.award=r.origin=''
}
