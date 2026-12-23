import {el,button,form,field,box,title,save} from './workspace.js'
import {options,category,station,tables} from './records.js'
import {catalogFor} from './rules.js'
import {zone,find} from './fair.js'

function interval(f,r){
  for(const key of ['start','end'])field(f,key,key==='start'?'Start':'End','datetime-local',r[key])
}
const summary=(s,t)=>[t.section,t.start.replace('T',' '),t.end.slice(11),station(s,t.station),t.judgeName||find(s.judges,t.judge).name,t.response,t.arrived?'Arrived':'',t.cancelled?'Cancelled':''].filter(Boolean).join(' · ')
function assign(s,t,p){
  const f=form('Assign',data=>save({action:'assign',...data}))
  field(f,'staff','Recorder',options(p?[p]:s.staff))
  field(f,'session','Session',(t?[t]:s.sessions).map(x=>[x.id,summary(s,x)]))
  return f
}
export function people(s,staff){
  const action=staff?'staff':'judge'
  function edit(r={}){
    const coverage=s.seats.filter(a=>a.staff===r.id).map(a=>summary(s,find(s.sessions,a.session)))
    const f=form(r.id?'Update':'Add '+action,data=>{
      if(staff && r.active && !data.active && !confirm('Pause access and lock assignments?\n'+coverage.join('\n')))return
      save({action,id:r.id,...data})
    })
    field(f,'name','Name','text',r.name)
    field(f,'group',staff?'Department':'Qualified department',Object.keys({...catalogFor('Adult'),...catalogFor('Open')}),r.group)
    interval(f,r)
    if(staff){
      field(f,'account','Access subject ID','text',r.account,false)
      field(f,'expiry','Fair expiry','datetime-local',r.expiry,false)
      field(f,'invitation','Invitation notes','text',r.invitation,false)
      field(f,'active','Active','checkbox',r.active)
      field(f,'trained','Recorder trained','checkbox',r.trained)
    }
    const card=box(title(r.name||'New '+action+' · '+zone(s)),f,...coverage)
    if(staff && r.id)card.append(assign(s,null,r))
    return card
  }
  return [edit(),...(staff?s.staff:s.judges).map(edit)]
}
export function schedule(s,mine=false){
  const admin=s.role==='admin'
  const items=[title('Fair time · '+zone(s))]
  const sessions=s.sessions.filter(t=>!mine || !t.cancelled && t.response==='Confirmed' && s.seats.some(a=>a.session===t.id && a.accepted))
  const list=el('div','',{className:'agenda'})
  items.push(button('Timetable / list',()=>{
    list.classList.toggle('timetable')
    if(list.classList.contains('timetable'))[...list.children].sort((a,b)=>a.dataset.start.localeCompare(b.dataset.start)).forEach(c=>list.append(c))
  }),list)
  function edit(t={}){
    const f=form(t.id?'Update session':'Create session',data=>save({action:'session',id:t.id,...data}))
    category(f,t,false)
    field(f,'judge','Judge',options(s.judges),t.judge)
    field(f,'station','Table',tables(s),t.station)
    interval(f,t)
    field(f,'capacity','Recorder seats','number',t.capacity||1)
    field(f,'response','Judge response',['Invited','Confirmed','Declined'],t.response)
    for(const key of ['published','claimable','arrived','cancelled'])field(f,key,key,'checkbox',t[key])
    return f
  }
  if(admin){
    const z=form('Set time zone',data=>save({action:'zone',...data}))
    field(z,'zone','IANA time zone','text',zone(s))
    if(!s.sessions.length)items.splice(1,0,z)
    items.splice(items.length-2,0,box(title('New session'),edit()))
  }
  for(const t of sessions){
    const seats=s.seats.filter(a=>a.session===t.id)
    const c=box(title(summary(s,t)),(t.filled??seats.length)+' / '+t.capacity+' seats')
    c.dataset.start=t.start
    c.dataset.action='claim'
    c.dataset.target=t.id
    if(admin){
      for(const a of seats){
        const who=find(s.staff,a.staff)
        c.append(el('p','#'+a.number+' · '+who.name+(!who.active?' · Paused':a.accepted?'':' · Needs acceptance')+
          (a.next?' · Awaiting '+find(s.staff,a.next).name:'')))
        const handoff=form('Offer handoff',data=>save({action:'handoff',id:a.id,...data}))
        field(handoff,'staff','Replacement',options(s.staff.filter(p=>p.active && p.trained && p.id!==a.staff)))
        c.append(handoff)
      }
      const details=el('details')
      details.append(el('summary','Edit session'),edit(t))
      c.append(assign(s,t),details)
    }else if(!t.cancelled){
      const offer=s.offers.find(a=>a.session===t.id)
      if(offer)c.append(button('Accept handoff',()=>save({action:'takeover',id:offer.id})))
      else if(!seats.length && t.filled<t.capacity && t.claimable && t.response==='Confirmed')
        c.append(button('Claim shift',()=>save({action:'claim',session:t.id})))
      else if(seats.length && !seats[0].accepted)c.append(button('Accept new time',()=>save({action:'accept',session:t.id})))
    }
    list.append(c)
  }
  return items
}
