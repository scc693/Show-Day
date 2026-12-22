import {button,box,title,el,save} from './workspace.js'
import {choices,scope} from './rules.js'
import {matches,latest} from './fair.js'
import {searchable,station} from './records.js'
import {scanner} from './camera.js'

export function decisions(s){
  const office=s.role==='admin'
  const items=s.rows.map(r=>{
    const d=latest(s,r.id),version=d?.version||0
    const card=box(title(r.tag+' · '+(r.award||d?.state||r.status)),
      el('p',[r.division,r.group,r.section,r.lot,station(s,r.station)].join(' · ')))
    const act=(action,data={})=>save({action,id:r.id,version,...data})
    card.dataset.action='release'
    card.dataset.target=r.id
    if(r.status!=='Present')return card
    if(d && d.state!=='Reopened')card.append(el('p',d.choice+' · v'+version+' '+(d.reason||'')))
    if(office){
      const group=s.rows.filter(x=>scope(x)===scope(r))
      const totals=group.length+' tags · '+group.filter(x=>latest(s,x.id)?.state==='Reviewed').length+' reviewed · '+
        group.filter(x=>x.award).length+' released · '+group.filter(x=>x.status!=='Present').length+' exceptions'
      card.append(el('p',totals))
      if(r.award)card.append(button('Reopen',()=>{
        const reason=prompt('Reason to withdraw '+r.tag+'?')
        if(reason && confirm('Remove the published result?'))act('reopen',{reason,confirm:true})
      },'gold'))
      else if(d?.state==='Submitted')card.append(button('Return',()=>{
        const reason=prompt('Reason for correction')
        if(reason)act('return',{reason})
      },'gold'),button('Mark reviewed',()=>act('review')))
      else if(d?.state==='Reviewed')card.append(button('Release class',()=>{
        if(confirm(totals+'\n'+group.map(x=>x.tag+' · '+(x.award||latest(s,x.id)?.choice||x.status)).join('\n')+
          '\nConfirm class totals and release all reviewed results?'))act('release',{confirm:true})
      }))
      const history=el('details')
      history.append(el('summary','Decision history'))
      for(const h of s.decisions.filter(x=>x.exhibit===r.id))
        history.append(el('p',[h.time,h.tag,h.state,h.choice,h.reason].join(' · ')))
      card.append(history)
    }else if(!r.award && (!d || ['Draft','Returned','Reopened'].includes(d.state))){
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
