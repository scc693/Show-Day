import {button,box,title,el,save} from './workspace.js'
import {choices,scope,label} from './rules.js'
import {matches} from './fair.js'
import {searchable,station} from './records.js'
import {scanner} from './camera.js'

export function decisions(s,loadHistory){
  const office=s.role==='admin'
  // Index once per render. A class can have hundreds of tags and several
  // decision versions per tag. Do not scan the whole log inside every card.
  const historyById=new Map(),groups=new Map()
  for(const d of s.decisions){
    if(!historyById.has(d.exhibit))historyById.set(d.exhibit,[])
    historyById.get(d.exhibit).push(d)
  }
  if(office)for(const r of s.rows){
    const key=scope(r)
    if(!groups.has(key))groups.set(key,{rows:[],reviewed:0,released:0,exceptions:0})
    const group=groups.get(key)
    group.rows.push(r)
    if(historyById.get(r.id)?.at(-1).state==='Reviewed')group.reviewed++
    if(r.award)group.released++
    if(r.status!=='Present')group.exceptions++
  }
  function releaseLine(row){
    const decision=historyById.get(row.id)?.at(-1)
    const result=decision?.state==='Reviewed'?decision.choice:label(row)
    return row.tag+' · '+result
  }
  const items=s.rows.map(r=>{
    const log=historyById.get(r.id)||[],d=log.at(-1),version=d?.version||0
    const card=box(title(r.tag+' · '+(r.status==='Present'?r.award||d?.state||r.status:r.status)),
      el('p',[r.division,r.group,r.section,r.lot,station(s,r.station)].join(' · ')))
    const act=(action,data={})=>save({action,id:r.id,version,...data})
    card.dataset.action='release'
    card.dataset.target=r.id
    if(r.status!=='Present')return card
    if(d?.choice && d.state!=='Reopened')card.append(el('p',d.choice+' · v'+version+' '+(d.reason||'')))
    if(office){
      const {rows:group,reviewed,released,exceptions}=groups.get(scope(r))
      const totals=group.length+' tags · '+reviewed+' reviewed · '+released+' released · '+exceptions+' exceptions'
      card.append(el('p',totals))
      if(r.award || d?.state==='Reviewed')card.append(button('Reopen',()=>{
        const reason=prompt('Reason to withdraw '+r.tag+'?')
        if(reason && confirm(r.award?'Remove the published result?':'Send the reviewed decision back for a new read-back?'))act('reopen',{reason,confirm:true})
      },'gold'))
      if(d?.state==='Submitted')card.append(button('Return',()=>{
        const reason=prompt('Reason for correction')
        if(reason)act('return',{reason})
      },'gold'),button('Mark reviewed',()=>act('review')))
      else if(d?.state==='Reviewed')card.append(button('Release class',()=>{
        if(confirm(totals+'\n'+group.map(releaseLine).join('\n')+
          '\nConfirm class totals and release all reviewed results?'))act('release',{confirm:true})
      }))
      const history=el('details')
      history.append(el('summary','Decision history'))
      function show(records){
        for(const h of records)history.append(el('p',[h.time,h.tag,h.state,h.choice,h.reason].join(' · ')))
      }
      if(!s.partial)show(log)
      else if(d)history.ontoggle=async()=>{
        if(!history.open)return
        history.ontoggle=null
        const message=el('p','Loading…')
        history.append(message)
        const records=await loadHistory(s,r.id)
        if(records){
          message.remove()
          show(records)
        }else message.textContent='Refresh to load history.'
      }
      card.append(history)
    }else if(!r.award && (!d || d.state==='Reopened' || d.editable && ['Draft','Returned'].includes(d.state))){
      for(const t of s.sessions.filter(t=>matches(r,t) && t.response==='Confirmed' && !t.cancelled &&
        s.seats.some(a=>a.session===t.id && a.accepted) && (!d || d.state==='Reopened' || d.session===t.id))){
        card.append(el('p',t.judgeName+' · '+t.start))
        for(const choice of choices(r.division))card.append(button('Draft '+choice,()=>act('draft',{session:t.id,choice}),'mint'))
        if(d?.state==='Draft')card.append(button('Read back & submit',()=>{
          if(confirm('Read back to '+t.judgeName+' · '+r.tag+' · '+d.choice+' · Confirmed?'))
            act('submit',{session:t.id,choice:d.choice,tag:r.tag,readBack:true})
        }))
      }
    }
    return card
  })
  const [search,...cards]=searchable(items)
  return [search,scanner(search),...cards]
}
