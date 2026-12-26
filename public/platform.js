// Stable keys are independent of labels and menu order.
export const modules={
  exhibits:{label:'Exhibits',pages:['Exhibits','Exhibitors','Check-in']},
  rentals:{label:'Rentals',icon:'tent',fields:['Rental','Renter'],scheduled:true},
  events:{label:'Events',icon:'award',fields:['Event','Organizer'],scheduled:true},
  personnel:{label:'Personnel',icon:'users',fields:['Name','Duty','Shift date']},
  projects:{label:'Projects',icon:'clipboard-check',fields:['Project / task','Assigned to','Due date']},
  maintenance:{label:'Maintenance',icon:'settings',fields:['Asset','Service performed','Service date']},
  fleet:{label:'Vehicles',icon:'store',fields:['Vehicle ID','Make and model','Odometer']}
}
export const facilities=['Building · Exhibition hall','Arena · Main ring','Campground · Site 01','Campground · Site 02']
export const initial=()=>({revision:0,enabled:['exhibits'],records:[]})
export function pages(base,manager,state){
  const visible=base.filter(p=>state.enabled.includes('exhibits')||!modules.exhibits.pages.includes(p))
  if(manager)visible.push(...Object.entries(modules).filter(([id,m])=>m.fields&&state.enabled.includes(id)).map(([,m])=>m.label),'Modules')
  return visible
}
function validDate(value){
  return /^\d{4}-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().startsWith(value)
}
function validTime(value){
  return /^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(value)&&validDate(value.slice(0,10))
}
export function change(state,command){
  const {type,id}=command
  const next=structuredClone(state)
  next.revision++
  if(type==='configure'){
    if(!Array.isArray(command.enabled)||command.enabled.some(k=>!Object.hasOwn(modules,k)))throw Error('Unknown module')
    next.enabled=[...new Set(command.enabled)]
    return next
  }
  const spec=modules[id]
  if(!state.enabled.includes(id)||!spec?.fields)throw Error('Module unavailable')
  if(type==='close'){
    const row=next.records.find(r=>r.id===id&&r.number===command.number)
    if(!row||row.closed)throw Error('Record unavailable')
    row.closed=true
    return next
  }
  if(type!=='add')throw Error('Unknown operation')
  const values=spec.fields.map((_,i)=>String(command.values[i]??'').trim())
  if(values.some(v=>!v||v.length>120))throw Error('Complete each field in 120 characters or fewer.')
  const row={id,values,number:next.revision,closed:false}
  if(spec.scheduled){
    const {facility,start,end}=command
    if(!facilities.includes(facility)||!validTime(start)||!validTime(end)||start>=end)
      throw Error('Choose a facility and an end after the start.')
    if(state.records.some(r=>!r.closed&&r.facility===facility&&start<r.end&&end>r.start))
      throw Error('Already booked. Check rentals and events, including disabled modules.')
    Object.assign(row,{facility,start,end})
  }else if(id==='fleet'){
    if(!/^\d{1,9}$/.test(values[2]))throw Error('Enter whole miles.')
    if(state.records.some(r=>r.id===id&&!r.closed&&r.values[0].toLowerCase()===values[0].toLowerCase()))
      throw Error('Vehicle ID already in use.')
  }else if(!validDate(values[2]))throw Error('Enter a valid date.')
  next.records.push(row)
  return next
}
