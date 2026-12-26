import {modules,pages,facilities} from './platform.js'

import {repository} from './operation-store.js'
const store=repository(localStorage,navigator.locks)
export const {key,read}=store
export {pages}
export const icons=Object.fromEntries([['Modules','settings'],...Object.values(modules).filter(m=>m.icon).map(m=>[m.label,m.icon])])

export function show({fair,page,state,append,modal,esc,render}){
  const main=document.querySelector('main')
  const submit=command=>async fd=>{
    const dialog=document.querySelector('dialog')
    const error=dialog.querySelector('.issue')
    try{
      await store.execute(fair,state.revision,command(fd))
      render('Saved')
    }catch(e){error.textContent=e.message}
  }
  const issue='<p role="alert" class="issue"></p>'
  if(page==='Modules'){
    append('<p>Choose tools for this fair. Turning a tool off keeps its records and holds its bookings.</p>')
    for(const [id,m] of Object.entries(modules)){
      const on=state.enabled.includes(id)
      append(`<article><div><h2>${m.label}</h2>${on?'Enabled':'Off'}</div><button aria-label="Turn ${m.label} ${on?'off':'on'}">Turn ${on?'off':'on'}</button></article>`)
      main.lastElementChild.querySelector('button').onclick=()=>modal(m.label,
        '<p>Turn this module '+(on?'off':'on')+' for this fair?</p>'+issue,'Confirm',
        submit(()=>({type:'configure',enabled:on?state.enabled.filter(k=>k!==id):[...state.enabled,id]})))
    }
    return
  }
  const [id,m]=Object.entries(modules).find(([,spec])=>spec.label===page)
  const input=(name,label,type='text')=>`<label>${label}<input required maxlength="120" name="${name}" type="${type}"></label>`
  append('<button class="primary">Add record</button>')
  main.lastElementChild.onclick=()=>modal('Add · '+page,
    m.fields.map((label,i)=>input(i,label,i===2&&id!=='fleet'?'date':'text')).join('')+
    (m.scheduled?'<label>Facility<select name="facility">'+facilities.map(f=>'<option>'+f+'</option>').join('')+'</select></label>'+
      input('start','Start · fair local time','datetime-local')+input('end','End · fair local time','datetime-local'):'')+issue,
    'Save',submit(fd=>({type:'add',id,values:m.fields.map((_,i)=>fd.get(String(i))),facility:fd.get('facility'),start:fd.get('start'),end:fd.get('end')})))
  if(m.scheduled)append('<p>Shared agenda · Fair local time. Each facility can host one booking at a time.</p>')
  const rows=state.records.filter(r=>r.id===id||(m.scheduled&&r.facility&&!r.closed))
    .sort((a,b)=>Number(a.closed)-Number(b.closed)||(a.start??'').localeCompare(b.start??''))
  if(!rows.length)append('<div class="panel">No records yet.</div>')
  for(const r of rows){
    const schedule=r.facility?`<p>${esc(r.facility)} · ${esc(r.start.replace('T',' '))} – ${esc(r.end.replace('T',' '))}</p>`:''
    const visible=state.enabled.includes(r.id)
    const details=visible?r.values.map((v,i)=>esc(modules[r.id].fields[i])+': '+esc(v)).join(' · '):'Reserved'
    const close=m.scheduled?'Cancel booking':id==='projects'?'Complete':'Archive'
    append(`<article><div><h3>${modules[r.id].label}${r.closed?(m.scheduled?' · Cancelled':id==='projects'?' · Completed':' · Archived'):''}</h3>${details}${schedule}</div>${r.id===id&&!r.closed?'<button>'+close+'</button>':''}</article>`)
    if(r.id===id&&!r.closed)main.lastElementChild.querySelector('button').onclick=()=>modal(close,'<p>'+esc(r.values[0])+'</p>'+issue,'Confirm',submit(()=>({type:'close',id,number:r.number})))
  }
}
