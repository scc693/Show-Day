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
  return eligibleMember(s,p,actor)
}
export function eligibleMember(s,p,actor){
  if(p) permit(p.active && (!p.expiry || p.expiry>=fairNow(s)))
  if(actor.role==='judge') permit(p?.trained===true)
  return p
}
export const zone=s=>s.settings[0]?.zone||'America/Los_Angeles'
export function fairNow(s){
  return new Date().toLocaleString('sv-SE',{timeZone:zone(s),hour12:false}).slice(0,16).replace(' ','T')
}
export const matches=(r,t)=>scope(r)===scope(t) && r.station===t.station
// Keep the original read-back intact when a submitted decision is returned
// after a handoff. Only the current occupant of its seat can redraft it.
// Older backups did not store a seat on decisions. A single seat is unambiguous.
function ownsDraft(s,d,p){
  const seats=s.seats.filter(a=>a.session===d.session)
  const seat=d.seat?find(seats,d.seat):seats.find(a=>a.staff===d.recorder) ||
    (seats.length===1?seats[0]:null)
  return !!seat?.accepted && seat.staff===p.id && (d.recorder===p.id || d.state==='Returned')
}
export function visible(s,actor){
  const p=member(s,actor),role=actor.role
  if(role==='admin') return {...s,role}
  const {revision,locations,settings}=s
  const common={role,revision,locations,settings}
  if(role==='desk') return {...common,rows:s.rows}
  permit(role==='judge')
  const seats=s.seats.filter(a=>a.staff===p.id).map(({session,number,accepted})=>({session,number,accepted}))
  const offers=s.seats.filter(a=>a.next===p.id).map(({id,session})=>({id,session}))
  const sessions=s.sessions.filter(t=>t.published || offers.some(a=>a.session===t.id) || seats.some(a=>a.session===t.id)).map(t=>({
    ...t,judgeName:find(s.judges,t.judge).name,filled:s.seats.filter(a=>a.session===t.id).length}))
  const assigned=sessions.filter(t=>!t.cancelled && t.response==='Confirmed' && seats.some(a=>a.session===t.id && a.accepted))
  const rows=s.rows.filter(r=>assigned.some(t=>matches(r,t))).map(({id,tag,division,group,section,lot,station,status})=>
    ({id,tag,division,group,section,lot,station,status}))
  const current=new Map(s.decisions.map(d=>[d.exhibit,d]))
  const decisions=rows.flatMap(r=>{
    const d=current.get(r.id)
    if(!d)return []
    const own=assigned.some(t=>t.id===d.session) && ownsDraft(s,d,p)
    return [{exhibit:r.id,state:d.state,version:d.version,session:d.session,
      editable:own,choice:own||d.state==='Released'?d.choice:undefined,
      reason:own && d.state==='Returned'?d.reason:''}]
  })
  return {...common,rows,decisions,seats,sessions,offers}
}
export const rights={
  admin:['save','person','restore','status','staff','judge','session','assign','handoff','location','move','vendor','reserve','return','review','release','reopen','recover','zone'],
  desk:['save','person','status'],judge:['claim','accept','takeover','draft','submit']
}
// The trusted caller chooses local capacity. Never take this flag from op.
export function transition(state,actor,op,{local=false}={}){
  const s=structuredClone(state),{action}=op
  check(!op.id || typeof op.id==='string' && /^[\w-]{1,80}$/.test(op.id),'Invalid ID.')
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
      if(old && old.person===op.row?.person)
        check(old.fullname===op.row.fullname && old.address===op.row.address,'Edit linked details in Exhibitors.')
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
    case 'zone':
      check(typeof op.zone==='string' && op.zone,'Enter an IANA time zone.')
      new Intl.DateTimeFormat('en',{timeZone:op.zone})
      check(!s.sessions.length,'Set the zone before creating sessions.')
      s.settings=[{id:'fair',zone:op.zone}]
      break
    case 'staff':
    case 'judge': {
      const {name,group,start,end,account='',expiry='',invitation=''}=op
      named(name)
      times(op)
      check(Object.hasOwn(catalogFor('Adult'),group) || Object.hasOwn(catalogFor('Open'),group),'Unknown department.')
      if(action==='staff'){
        if(expiry)check(typeof expiry==='string' && new Date(expiry+'Z').toISOString().slice(0,16)===expiry,'Check fair expiry.')
        check(typeof account==='string' && (!account || !s.staff.some(x=>x.id!==id && x.account===account)),'Account already linked.')
        const old=find(s.staff,id)
        check(!old?.account || old.account===account || !s.seats.some(a=>a.staff===id),'Cannot transfer assigned identity.')
        check(account!==actor.id && (!old?.account || old.account!==actor.id),'Ask another administrator to edit your access.')
        const person={name,group,start,end,account,expiry,invitation,active:op.active===true,trained:op.trained===true}
        put('staff',person)
        if(person.active)for(const a of s.seats.filter(a=>a.staff===id)){
          const t=find(s.sessions,a.session)
          if(!t.cancelled)eligible(s,t,find(s.staff,id),false,true)
        }
      }else{
        put('judges',{name,group,start,end})
        for(const t of s.sessions.filter(t=>t.judge===id && !t.cancelled))schedule(s,t)
      }
      break
    }
    case 'session': {
      const {division,group,section,start,end,station,judge,response}=op
      const old=find(s.sessions,id)
      const t={id,division,group,section,start,end,station,judge,response,capacity:Number(op.capacity),
        published:op.published===true,claimable:op.claimable===true,cancelled:op.cancelled===true,arrived:op.arrived===true}
      if(old)check(old.station===station && scope(old)===scope(t) && old.judge===judge,'Use station moves or a new session.')
      schedule(s,t)
      for(const a of s.seats.filter(a=>a.session===id)){
        check(a.number<=t.capacity,'Seat already reserved.')
        if(t.cancelled)continue
        eligible(s,t,find(s.staff,a.staff),false,true)
        if(old.start!==start || old.end!==end || old.cancelled)a.accepted=false
      }
      put('sessions',t)
      break
    }
    case 'handoff':
    case 'takeover': {
      const a=find(s.seats,id),t=find(s.sessions,a?.session)
      const next=action==='handoff'?find(s.staff,op.staff):p
      permit(a && next && (action==='handoff' || a.next===next.id))
      check(!s.seats.some(other=>other.session===t.id && other.staff===next.id),'Already assigned.')
      eligible(s,t,next,false,true)
      if(action==='handoff')a.next=next.id
      else{
        for(const row of s.rows){
          const d=latest(s,row.id)
          if(d?.session===t.id && d.recorder===a.staff && ['Draft','Returned'].includes(d.state))
            s.decisions.push({...d,id:uid(),version:d.version+1,state:'Draft',recorder:next.id,readBack:false,
              actor:actor.id,time:now,reason:'Handoff accepted'})
        }
        a.staff=next.id
        a.accepted=true
        delete a.next
      }
      break
    }
    case 'accept':
    case 'assign':
    case 'claim': {
      const t=find(s.sessions,op.session)
      const who=action==='assign'?find(s.staff,op.staff):p
      eligible(s,t,who,action==='claim',action==='accept')
      if(action==='accept'){
        const a=s.seats.find(a=>a.session===t.id && a.staff===who.id)
        permit(a)
        a.accepted=true
        affected=a.id
      }else{
        let number=1
        while(s.seats.some(a=>a.session===t.id && a.number===number))number++
        s.seats.push({id:uid(),session:t.id,staff:who.id,number,accepted:true})
        affected=s.seats.at(-1).id
      }
      break
    }
    case 'location': {
      const {name,kind,directions='',parent=null}=op
      named(name)
      const old=find(s.locations,id)
      check(['Building','Zone','Table','Booth','Entrance'].includes(kind) && (!old || old.kind===kind),'Check location type.')
      check(!parent || (kind==='Zone'?find(s.locations,parent)?.kind==='Building':
        kind!=='Building' && ['Building','Zone'].includes(find(s.locations,parent)?.kind)),'Check building or zone.')
      check(!s.locations.some(l=>l.id!==id && l.name===name),'Location name taken.')
      put('locations',{name,kind,directions,parent:parent||null})
      break
    }
    case 'draft':
    case 'submit':
    case 'return':
    case 'review':
    case 'release':
    case 'reopen': {
      const r=find(s.rows,id),d=latest(s,id)
      check(r && r.status==='Present','Exhibit unavailable.')
      check((d?.version||0)===op.version,'Decision changed. Read back again.')
      if(action==='reopen'){
        check((r.award || d?.state==='Reviewed') && op.confirm===true,'Confirm reopening.')
        invalidate(s,r,actor.id,reason())
        break
      }
      const t=find(s.sessions,op.session||d?.session)
      permit(t && !t.cancelled && t.response==='Confirmed' && matches(r,t) && !r.award)
      if(actor.role==='judge'){
        permit(s.seats.some(a=>a.accepted && a.session===t.id && a.staff===p.id))
        eligible(s,t,p,false,true)
      }
      const record=(row,prev,changes)=>s.decisions.push({...prev,id:uid(),exhibit:row.id,session:t.id,tag:row.tag,
        version:(prev?.version||0)+1,time:now,actor:actor.id,...changes})
      if(action==='draft'){
        check(!d || ['Draft','Returned','Reopened'].includes(d.state),'Decision already submitted.')
        permit(!d || d.state==='Reopened' || d.session===t.id && ownsDraft(s,d,p))
        check(choices(r.division).includes(op.choice),'Invalid decision.')
        record(r,null,{version:(d?.version||0)+1,state:'Draft',choice:op.choice,recorder:p.id,
          seat:s.seats.find(a=>a.session===t.id && a.staff===p.id).id,readBack:false})
      }else if(action==='submit'){
        permit(d?.state==='Draft' && d.session===t.id && d.recorder===p.id)
        check(op.tag===r.tag && op.choice===d.choice && op.readBack===true,'Read back this tag and choice.')
        record(r,d,{state:'Submitted',readBack:true,confirmedVersion:d.version})
      }else if(action==='return' || action==='review'){
        check(d?.state==='Submitted' && d.readBack && d.session===t.id,'Submit a confirmed decision first.')
        record(r,d,{state:action==='return'?'Returned':'Reviewed',reviewer:actor.id,reason:action==='return'?reason():''})
      }else{
        check(op.confirm===true && d?.state==='Reviewed','Confirm class release.')
        const group=s.rows.filter(x=>scope(x)===scope(r))
        affected=[]
        for(const row of group){
          if(row.award || row.status==='Withdrawn')continue
          const prev=latest(s,row.id),session=find(s.sessions,prev?.session)
          check(row.status==='Present' && prev?.state==='Reviewed' && prev.readBack && session && !session.cancelled &&
            session.response==='Confirmed' && matches(row,session),'Resolve every pending or missing tag in this class.')
          row.award=prev.choice
          row.origin='Released'
          record(row,prev,{session:session.id,state:'Released'})
          affected.push(row.id)
        }
      }
      break
    }
    case 'move': {
      const t=find(s.sessions,id)
      check(t && op.confirm===true && !t.cancelled,'Preview and confirm this move.')
      const rows=s.rows.filter(r=>matches(r,t))
      check(!s.sessions.some(x=>x.id!==id && !x.cancelled && scope(x)===scope(t) && [op.station,t.station].includes(x.station)),
        'Another session shares this class and station.')
      const from=t.station
      t.station=op.station
      schedule(s,t)
      for(const r of rows)r.station=t.station
      affected={session:t.id,from,to:t.station,entries:rows.map(r=>r.id)}
      break
    }
    case 'vendor': {
      const {name,contact,space,power,setup,followup,response}=op
      named(name)
      check(['Invited','Confirmed','Cancelled'].includes(response),'Invalid response.')
      if(response!=='Confirmed')s.reservations=s.reservations.filter(x=>x.vendor!==id || response==='Invited' && x.state==='Held')
      put('vendors',{name,contact,space,power,setup,followup,response,arrived:op.arrived===true})
      break
    }
    case 'reserve': {
      const {booth,vendor,state}=op,v=find(s.vendors,vendor)
      check(v && v.response!=='Cancelled' && find(s.locations,booth)?.kind==='Booth','Check booth and vendor.')
      check(['Held','Assigned','Available'].includes(state),'Invalid reservation.')
      check(state!=='Assigned' || v.response==='Confirmed','Confirm the vendor first.')
      check(!s.reservations.some(x=>x.booth===booth && x.vendor!==vendor),'Booth already reserved.')
      if(state==='Available')check(s.reservations.some(x=>x.vendor===vendor && x.booth===booth),
        'Select the current booth to release this reservation.')
      s.reservations=s.reservations.filter(x=>x.vendor!==vendor)
      affected={vendor,booth,state}
      if(state!=='Available')s.reservations.push({id:uid(),vendor,booth,state})
      break
    }
    case 'recover':
      empty()
      Object.assign(s,recover(op.archive,{local}))
      break
    default: throw Error('Unknown operation.')
  }
  validate(s.rows)
  s.history.push({id:uid(),actor:actor.id,action,affected,time:now,reason:['return','status','reopen'].includes(action)?reason():''})
  s.revision++
  return s
}
function invalidate(s,r,actor,reason){
  const d=latest(s,r.id)
  if(d) s.decisions.push({...d,id:uid(),state:'Reopened',version:d.version+1,actor,reason,time:new Date().toISOString(),readBack:false})
  r.award=r.origin=''
}

const overlaps=(a,b)=>a.start<b.end && b.start<a.end
const covers=(p,t)=>p.start<=t.start && p.end>=t.end && (!p.expiry||p.expiry>=t.end)
const named=name=>check(typeof name==='string' && name.trim() && name.length<=100,'Enter a name.')
function times({start,end}){
  check([start,end].every(x=>typeof x==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(x)
    && new Date(x+'Z').toISOString().slice(0,16)===x) && start<end,'Check fair-local dates and times.')
}
export function eligible(s,t,p,self=false,existing=false){
  check(t && !t.cancelled && p?.active && p.trained && p.account,'Active linked and trained recorder required.')
  check(p.group===t.group && covers(p,t) && (!p.expiry || p.expiry>=fairNow(s)),'Check department, availability and expiry.')
  if(self)check(t.published && t.claimable && t.response==='Confirmed','Self-assignment is closed.')
  const seats=s.seats.filter(a=>a.session===t.id)
  check(existing || seats.length<t.capacity,'Session full. Refresh for other openings.')
  check(existing || !seats.some(a=>a.staff===p.id),'Already assigned.')
  for(const a of s.seats.filter(a=>a.staff===p.id && a.session!==t.id)){
    const other=find(s.sessions,a.session)
    check(other.cancelled || !overlaps(t,other),'Overlapping shift.')
  }
}
function schedule(s,t){
  times(t)
  const judge=find(s.judges,t.judge)
  check(judge && (t.cancelled || judge.group===t.group && covers(judge,t)),'Check judge qualifications and availability.')
  check(find(s.locations,t.station)?.kind==='Table','Table required.')
  check(Number.isInteger(t.capacity) && t.capacity>=1 && t.capacity<=100,'Check capacity.')
  check(['Invited','Confirmed','Declined'].includes(t.response),'Check judge response.')
  check(['Adult','Youth','Open','Junior'].includes(t.division) && Array.isArray(catalogFor(t.division)[t.group]?.[t.section]),'Unknown class.')
  if(t.cancelled)return
  for(const other of s.sessions.filter(x=>x.id!==t.id && !x.cancelled && overlaps(t,x)))
    check(other.judge!==t.judge && other.station!==t.station,'Judge or table already booked.')
}

const collections=['rows',...tables]
export function full(s){
  check(!s.partial,'Load the complete backup first.')
  const data=Object.fromEntries(collections.map(k=>[k,s[k]]))
  data.staff=data.staff.map(p=>({...p,account:'',active:false}))
  const counts=Object.fromEntries(collections.map(k=>[k,data[k].length]))
  return {format:'show-day/4',revision:s.revision,counts,data}
}
export const sharedArchiveLimit=6*1024*1024
export const localArchiveLimit=12*1024*1024
export function recover(archive,{local=false}={}){
  check(archive?.format==='show-day/4','Unsupported backup format.')
  const limit=local?localArchiveLimit:sharedArchiveLimit
  check(new TextEncoder().encode(JSON.stringify(archive)).length<=limit,
    local?'Full backup exceeds the 12 MiB local limit.':'Shared restore exceeds 6 MiB. Use an empty local workspace.')
  const data=structuredClone(archive.data)
  const s={}
  function unique(keys){
    check(keys.length===new Set(keys).size,'Duplicate backup records.')
  }
  for(const k of collections){
    const list=s[k]=data[k]
    check(Array.isArray(list) && archive.counts[k]===list.length,'Check backup counts.')
    check(list.every(x=>typeof x.id==='string' && /^[\w-]{1,80}$/.test(x.id)),'Invalid backup ID.')
    unique(list.map(x=>x.id))
  }
  validate(s.rows)
  check(s.settings.length<=1,'Invalid settings.')
  fairNow(s)
  unique(s.locations.map(l=>l.name))
  for(const l of s.locations){
    named(l.name)
    check(['Building','Zone','Table','Booth','Entrance'].includes(l.kind) &&
      (!l.parent || (l.kind!=='Building' && (l.kind==='Zone'?['Building']:['Building','Zone']).includes(find(s.locations,l.parent)?.kind))),'Invalid location.')
  }
  for(const p of [...s.staff,...s.judges]){named(p.name);times(p)}
  for(const p of s.staff){
    check(typeof p.trained==='boolean','Invalid staff training status.')
    p.account=''
    p.active=false
  }
  for(const v of s.vendors){
    named(v.name)
    check(['Invited','Confirmed','Cancelled'].includes(v.response) && typeof v.arrived==='boolean','Invalid vendor status.')
  }
  for(const t of s.sessions){
    check(['published','claimable','arrived','cancelled'].every(k=>typeof t[k]==='boolean'),'Invalid session flags.')
    schedule(s,t)
  }
  unique(s.seats.map(a=>a.session+':'+a.staff))
  unique(s.seats.map(a=>a.session+':'+a.number))
  for(const a of s.seats){
    const t=find(s.sessions,a.session)
    check(t && typeof a.accepted==='boolean' && find(s.staff,a.staff) && (!a.next || find(s.staff,a.next)) && Number.isInteger(a.number) && a.number>0 && a.number<=t.capacity,'Invalid seat.')
  }
  const exhibits=new Map(s.rows.map(r=>[r.id,r]))
  const previous=new Map()
  for(const d of s.decisions){
    const r=exhibits.get(d.exhibit),t=find(s.sessions,d.session),prev=previous.get(d.exhibit)
    check(r && t && find(s.staff,d.recorder) && choices(t.division).includes(d.choice) &&
      d.version===(prev?.version||0)+1,'Invalid decision reference.')
    if(d.seat!==undefined)check(find(s.seats,d.seat)?.session===t.id,'Invalid decision seat.')
    if(['Draft','Reopened'].includes(d.state))check(d.readBack===false,'Invalid draft confirmation.')
    const from={Draft:['Draft','Returned','Reopened',undefined],Submitted:['Draft'],Returned:['Submitted'],Reviewed:['Submitted'],Released:['Reviewed']}
    check(d.state==='Reopened' || from[d.state]?.includes(prev?.state),'Invalid decision sequence.')
    if(!['Draft','Reopened'].includes(d.state))check(d.readBack===true && d.choice===prev.choice && d.tag===prev.tag &&
      d.recorder===prev.recorder && d.session===prev.session && (d.state!=='Submitted'||d.confirmedVersion===prev.version),'Invalid confirmation.')
    previous.set(d.exhibit,d)
  }
  for(const r of s.rows){
    const d=previous.get(r.id)
    check(['Present','Withdrawn','Missing'].includes(r.status) &&
      (r.station===null || find(s.locations,r.station)?.kind==='Table') &&
      typeof r.reason==='string' && r.reason.length<=240 && (r.status==='Present' || r.reason.trim()) &&
      (r.award || r.origin===''),'Invalid exhibit.')
    if(d && d.state!=='Reopened')check(d.tag===r.tag && matches(r,find(s.sessions,d.session)),'Incorrect decision link.')
    check(r.award?r.status==='Present' && (r.origin==='Legacy' && !d || r.origin==='Released' && d?.state==='Released' && d.choice===r.award):
      d?.state!=='Released','Inconsistent official award.')
  }
  unique(s.reservations.map(b=>b.vendor))
  unique(s.reservations.map(b=>b.booth))
  for(const b of s.reservations){
    const v=find(s.vendors,b.vendor)
    check(v && find(s.locations,b.booth)?.kind==='Booth' && (b.state==='Held' && v.response!=='Cancelled' ||
      b.state==='Assigned' && v.response==='Confirmed'),'Invalid reservation.')
  }
  return s
}
