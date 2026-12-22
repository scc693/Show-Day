import {scanner} from './camera.js'
import {el,button,form,field,box,title,select,save,tell,review} from './workspace.js'
import {catalogFor,identity} from './rules.js'
import {find,latest} from './fair.js'

export const options=list=>list.map(x=>[x.id,x.name])
export const station=(s,id)=>find(s.locations,id)?.name||'Unplaced'
export const tables=s=>options(s.locations.filter(x=>x.kind==='Table'))
export function category(f,r={},lots=true){
  const division=field(f,'division','Division',['Adult','Youth','Open','Junior'],r.division)
  const group=field(f,'group','Department',[])
  const section=field(f,'section','Class',[])
  const sub=lots && field(f,'sub','Section',[],null,false)
  const lot=lots && field(f,'lot','Lot',[])
  function classes(){
    select(section,Object.keys(catalogFor(division.value)[group.value]),r.section)
    update()
  }
  function update(){
    if(!lots)return
    const list=catalogFor(division.value)[group.value][section.value]
    const quilt=group.value==='Sewing' && section.value==='Class 4 - Quilts'
    sub.parentElement.hidden=!quilt
    if(!quilt)return select(lot,list,r.lot)
    select(sub,[...new Set(list.map(x=>x.split(' / ')[0]))],r.lot?.split(' / ')[0])
    sub.onchange=()=>select(lot,list.filter(x=>x.startsWith(sub.value+' / ')).map(x=>[x,x.split(' / ')[1]]),r.lot)
    sub.onchange()
  }
  division.onchange=()=>{
    select(group,Object.keys(catalogFor(division.value)).filter(g=>division.value==='Youth'?g!=='Photography':g!=='Youth'),r.group)
    classes()
  }
  group.onchange=classes
  section.onchange=update
  division.onchange()
}
function entryForm(s,old){
  const r=old||{}
  const note=el('p')
  const f=form(old?'Review correction':'Review & save',(row,b)=>{
    const duplicate=s.rows.find(x=>x.tag===row.tag && x!==old)
    if(duplicate){
      note.replaceChildren('Tag already checked in. ',button('View '+row.tag,()=>alert(details(s,duplicate))))
      review('save',f)
      return tell('Duplicate tag. Check the existing record below.')
    }
    const clear=!!(old && s.role==='admin' && (old.award || latest(s,old.id)) &&
      (identity.some(k=>old[k]!==row[k]) || old.station!==(row.station||null)))
    if(!confirm([row.tag,row.person+' · '+row.fullname,row.address,row.division,row.group,row.section,row.lot,
      row.entry,row.description,station(s,row.station),clear?'Withdraw result and return to judging?':'Confirm and save?'].join('\n')))return
    const again=b===more
    const reuse=again?{station:row.station,...(row.samePerson?{person:row.person}:{}),
      ...(row.sameClass?{division:row.division,group:row.group,section:row.section,lot:row.lot}:{})}:{}
    save({action:'save',original:old?.tag,row,station:row.station,clear},'Saved '+row.tag+' · '+station(s,row.station),
      ()=>{
        if(!again)return
        const fields=document.querySelector('main form').elements
        for(const [key,value] of Object.entries(reuse)){
          const input=fields.namedItem(key)
          if(!value)continue
          if(key==='lot' && row.sub){
            fields.sub.value=row.sub
            fields.sub.onchange()
          }
          input.value=value
          if(key==='person')input.oninput()
          else input.onchange?.()
        }
        fields.tag.focus()
      })
  })
  f.dataset.action='save'
  const tag=field(f,'tag','Tag','text',r.tag)
  Object.assign(tag,{pattern:'[0-9]{5}',inputMode:'numeric'})
  const person=field(f,'person','Exhibitor number','text',r.person)
  Object.assign(person,{pattern:'[0-9]{1,10}',inputMode:'numeric'})
  const name=field(f,'fullname','Full name'),address=field(f,'address','Address')
  person.oninput=()=>{
    const p=s.rows.find(x=>x.person===person.value)
    name.value=p?.fullname||''
    address.value=p?.address||''
    name.readOnly=address.readOnly=!!p
    note.textContent=p?'Matched #'+p.person+' · Confirm the name and address before saving.':'New exhibitor'
  }
  person.oninput()
  category(f,r)
  field(f,'entry','Exhibit','text',r.entry)
  field(f,'description','Description','text',r.description)
  field(f,'station','Station',[['','Unplaced'],...tables(s)],r.station,false)
  const more=el('button','Save & add another',{type:'submit',className:'gold'})
  if(!old){
    field(f,'samePerson','Reuse exhibitor','checkbox')
    field(f,'sameClass','Reuse section','checkbox')
    f.append(more)
  }
  return box(scanner(tag),note,f)
}
const details=(s,r)=>[r.tag,r.entry,r.description,r.division,r.group,r.section,r.lot,station(s,r.station),
  '#'+r.person,r.fullname,r.status,r.reason,r.award||'Pending'].filter(Boolean).join(' · ')
export function checkin(s){
  return [entryForm(s),box(title('Recent tags'),...s.rows.slice(0,5).map(r=>el('p',details(s,r))))]
}
export function searchable(items){
  const input=el('input',null,{type:'search',placeholder:'Search records','ariaLabel':'Search records'})
  input.oninput=()=>items.forEach(node=>node.hidden=!node.textContent.toLowerCase().includes(input.value.toLowerCase()))
  return [input,...items]
}
export function records(s,people=false){
  const list=people?[...new Map(s.rows.map(r=>[r.person,r])).values()]:s.rows
  const items=list.map(r=>{
    if(people){
      const f=form('Update linked tags',data=>{
        if(confirm('Update all linked tags for #'+r.person+'?'))save({action:'person',person:r.person,...data})
      })
      field(f,'fullname','Name','text',r.fullname)
      field(f,'address','Address','text',r.address)
      return box(title('#'+r.person+' · '+r.fullname),s.rows.filter(x=>x.person===r.person).map(x=>x.tag).join(', '),f)
    }
    const item=box(el('p',details(s,r)))
    item.dataset.action='save'
    item.dataset.target=r.tag
    item.append(button('Correct '+r.tag,()=>item.replaceChildren(entryForm(s,r)),'mint'))
    const f=form('Change status',data=>save({action:'status',id:r.id,...data}))
    field(f,'status','Status',['Present','Missing','Withdrawn'],r.status)
    field(f,'reason','Reason')
    item.append(f)
    return item
  })
  return [button('Print filtered sheet',()=>print()),...searchable(items)]
}
