import {el,button,form,field,box,title,save} from './workspace.js'
import {options,station,tables,searchable} from './records.js'
import {find,matches} from './fair.js'

export function maps(s){
  const grid=el('div','',{className:'map'})
  const admin=s.role==='admin'
  function edit(l={}){
    const f=form(l.id?'Update location':'Add location',data=>save({action:'location',id:l.id,...data}))
    field(f,'kind','Type',['Building','Zone','Table','Booth','Entrance'],l.kind)
    field(f,'name','Name','text',l.name)
    field(f,'parent','Building or zone',[['','None'],...options(s.locations.filter(x=>['Building','Zone'].includes(x.kind)))],l.parent,false)
    field(f,'directions','Directions','text',l.directions,false)
    return f
  }
  const items=s.locations.map(l=>{
    const sessions=s.sessions?.filter(t=>t.station===l.id && !t.cancelled)||[]
    const booking=s.reservations?.find(x=>x.booth===l.id)
    const label=[l.kind,l.name,find(s.locations,l.parent)?.name,
      l.kind==='Booth' && admin?(booking?.state||'Available'):'',...sessions.map(t=>t.section)].filter(Boolean).join(' · ')
    grid.append(el('div',label))
    const c=box(title(label),el('p',l.directions))
    if(admin){
      const d=el('details')
      d.append(el('summary','Edit location'),edit(l))
      c.append(d)
      for(const t of sessions){
        const f=form('Preview move',data=>{
          const count=s.rows.filter(r=>matches(r,t)).length
          if(confirm(t.section+' · '+count+' exhibits and assigned shifts\n'+l.name+' → '+station(s,data.station)+'?'))
            save({action:'move',id:t.id,confirm:true,...data})
        })
        field(f,'station','Move '+t.section+' to',tables(s).filter(([id])=>id!==l.id))
        c.append(f)
      }
    }
    return c
  })
  return [title('Hall directory · revision '+s.revision),button('Print map',()=>print()),grid,...(admin?[box(edit())]:[]),...searchable(items)]
}
export function vendors(s){
  function edit(v={}){
    const b=s.reservations.find(x=>x.vendor===v.id)
    const f=form(v.id?'Update vendor':'Add vendor',data=>save({action:'vendor',id:v.id,...data}))
    field(f,'name','Business','text',v.name)
    for(const k of ['contact','space','power','setup','followup'])field(f,k,k,['setup','followup'].includes(k)?'datetime-local':'text',v[k],false)
    field(f,'response','Response',['Invited','Confirmed','Cancelled'],v.response)
    field(f,'arrived','Arrived','checkbox',v.arrived)
    const c=box(title(v.name||'New vendor'),f)
    if(v.id){
      const g=form('Save reservation',data=>save({action:'reserve',vendor:v.id,...data}))
      g.dataset.action='reserve'
      g.dataset.target=v.id
      field(g,'booth','Booth',options(s.locations.filter(x=>x.kind==='Booth')),b?.booth)
      field(g,'state','Reservation',b?['Held','Assigned','Available']:['Held','Assigned'],b?.state)
      c.append(el('p',[v.response,v.arrived?'Arrived':'',b?station(s,b.booth)+' · '+b.state:'Unplaced',v.space,v.power,v.setup].filter(Boolean).join(' · ')),g)
    }
    return c
  }
  return [button('Print setup list',()=>print()),edit(),...s.vendors.map(edit)]
}
