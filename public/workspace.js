import {buildLabel} from './build.js'
import {books,backups} from './books.js'
import {find,fairNow} from './fair.js'
import {maps,vendors} from './hall.js'
import {decisions} from './judging.js'
import {people,schedule} from './schedule.js'
import {records,checkin} from './records.js'
import {createStore} from './store.js'

const shared=new URLSearchParams(location.search).has('shared')
const office={role:'admin',id:'practice'}
let actor=office,store=createStore(shared,actor),state,page='Today',dirty=false
let editedAfterSend=false
export function el(tag,text,attrs={}) {
  return Object.assign(document.createElement(tag),{textContent:text??''},attrs)
}
export const button=(label,onclick,className='')=>el('button',label,{onclick,className,type:'button'})
export function box(...children){
  const article=el('article')
  article.append(...children)
  return article
}
export const title=text=>el('h2',text)
export function field(form,name,label,options,value='',required=true){
  const wrap=el('label',label)
  const input=Array.isArray(options)?el('select'):el('input',null,{type:options||'text'})
  Object.assign(input,{name,required:required && options!=='checkbox'})
  if(input.type==='checkbox') input.checked=!!value
  else if(Array.isArray(options)) select(input,options,value)
  else input.value=value
  wrap.append(input)
  form.append(wrap)
  return input
}
export function select(input,options,value){
  input.replaceChildren(...options.map(v=>Array.isArray(v)?new Option(v[1],v[0]):new Option(v,v)))
  if([...input.options].some(o=>o.value===value)) input.value=value
}
export function form(label,submit){
  const f=el('form')
  f.onsubmit=e=>{
    e.preventDefault()
    const data=Object.fromEntries(new FormData(f))
    for(const key in data) if(typeof data[key]==='string') data[key]=data[key].trim()
    for(const c of f.querySelectorAll('[type=checkbox]')) data[c.name]=c.checked
    submit(data,e.submitter)
  }
  f.oninput=()=>{
    dirty=true
    editedAfterSend=true
    if(shared && !store.unresolved){
      status.textContent=''
      progress('Draft',f.dataset.action||page,f)
    }
  }
  if(label) f.append(el('button',label,{type:'submit'}))
  return f
}
const main=el('main'),nav=el('nav'),header=el('header'),shell=el('div','',{className:'shell'})
const status=el('p','',{role:'status'}),content=el('div'),mode=el('span')
let lastControl
// Touch browsers do not always focus a tapped button.
for(const event of ['click','submit'])main.addEventListener(event,e=>{
  lastControl=e.target.closest('form,article')
},true)
const help=el('dialog')
help.append(title('Office help'),el('p','Missing a section? Check division and class. Quilts have a separate section. Ask the office before substituting a lot.'),
  el('p','Claims need training, availability and a confirmed judge. Ask the secretary to check conflicts.'),
  el('p','Refresh to check an uncertain save. If unresolved, use a numbered paper log and ask the office to reconcile it before re-entry.'),button('Close',()=>help.close()))
header.append(el('strong','Show Day'),mode,button('Refresh',()=>load()),button('Help',()=>help.showModal()))
const indicator=el('span','',{'ariaLive':'polite'})
const nearby=el('strong','',{className:'save-state'})
header.append(indicator)
const labels={save:'Check-in / correction',claim:'Shift claim',reserve:'Booth reservation',release:'Class release'}
function progress(stage,action,container){
  indicator.textContent=nearby.textContent=stage ? (labels[action]||action)+' · '+stage : ''
  nearby.remove()
  if(stage && container)container.append(nearby)
}
function confirmation(ack,op){
  const time=new Date(ack.time).toLocaleString('en-US',{timeZone:ack.zone,timeZoneName:'short'})
  const target=op && (op.vendor||op.session||op.id||op.original||'')
  const card=op && [...content.querySelectorAll('[data-action]')].find(x=>
    x.dataset.action===ack.action && (x.dataset.target||'')===target)
  progress('Saved · '+time,ack.action,card)
  return time
}
main.append(status,content)
shell.append(nav,main)
const tour=el('dialog')
const steps=[
  ['Today','Review coverage and outstanding entries. Refresh before starting a task.'],
  ['Maps','Add the hall and tables. Use a table for both the class and its exhibits.'],
  ['Check-in','Match the exhibitor number and verify each five-digit tag.'],
  ['Schedule','Select the judge and assign a trained recorder or publish the shift.'],
  ['Judging','Read back the tag and decision before submitting. Return mistakes for correction.'],
  ['Books','Review the whole class before release. Save a private backup.']
]
function guide(i=0){
  const [heading,copy]=steps[i]
  tour.replaceChildren(el('small','Show Day · '+(i+1)+' / 6'),title(heading),el('p',copy),
    button('Skip',()=>tour.close(),'mint'),button(i===5?'Finish':'Next',()=>i===5?tour.close():guide(i+1)))
  if(!tour.open)tour.showModal()
}
help.append(el('small','Show Day v0.4.0 · '+buildLabel))
help.prepend(button('Walkthrough',()=>guide()))
const menu=el('dialog','',{className:'menu'})
const openMenu=button('Menu',()=>menu.showModal(),'menu-toggle')
header.insertBefore(openMenu,mode)
document.body.append(header,shell,help,tour,menu)
export function tell(message){
  status.textContent=message
  if(message) status.scrollIntoView({block:'nearest'})
}
export function go(next){
  if(store.busy || dirty && !confirm('Discard unsaved changes?')) return
  dirty=false
  page=next
  tell('')
  if(!store.unresolved)progress('')
  render()
}
export async function save(op,message='Saved',after){
  if(store.busy)return
  const control=lastControl?.isConnected?lastControl:document.activeElement.closest('form,article')
  editedAfterSend=false
  if(shared)progress('Sending',op.action,control)
  main.inert=true
  try {
    state=await store.submit(op)
    dirty=false
    render()
    tell(message+' · '+(shared?confirmation(store.ack,op):new Date().toLocaleTimeString()))
    main.inert=false
    after?.()
  } catch(e){
    if(shared && e.status!==403)progress(e.stage||'Needs review',op.action,control)
    failure(e)
  }
  finally {main.inert=false}
}
function failure(e){
  if(e.status===409 && state?.role==='judge'){
    content.replaceChildren()
    nav.replaceChildren()
    menu.replaceChildren()
    menu.close()
    state=null
  }
  if(e.status===403){
    dirty=false
    state=null
    progress('')
    content.replaceChildren()
    nav.replaceChildren()
    menu.replaceChildren()
    menu.close()
    mode.textContent='Access denied'
  }
  tell(e.message)
  if(!state && shared && e.status!==409) status.append(el('a','Sign in',{href:'/api/login'}))
}
async function load(){
  const role=state?.role,scope=state?.scope,generation=state?.generation
  const draft=dirty && page==='Check-in' && role && Object.fromEntries(new FormData(content.querySelector('form')))
  if(store.busy || dirty && !draft && !confirm('Refresh and discard this unsaved form? Cancel to keep editing.'))return
  main.inert=true
  try{
    state=await store.refresh()
    dirty=false
    render()
    tell('')
    progress('')
    if(store.ack){
      tell('Saved · '+confirmation(store.ack))
    }
    if(draft && state.generation!==generation){
      tell('Database replaced. Reconcile the previous draft with the office before re-entering it.')
    }else if(draft && state.role===role && state.scope===scope && (!store.ack || editedAfterSend)){
      const f=content.querySelector('form')
      for(const k of ['tag','person','fullname','address','division','group','section','sub','lot','entry','description','station','samePerson','sameClass']){
        const input=f.elements.namedItem(k)
        if(!input || input.readOnly || !(k in draft))continue
        if(input.type==='checkbox')input.checked=true
        else input.value=draft[k]
        if(k==='person')input.oninput()
        if(['division','group','section','sub'].includes(k) && input.onchange)input.onchange()
      }
      dirty=true
      if(shared)progress('Draft','save',f)
      const note=state.rows.some(r=>r.tag===draft.tag)?'Tag found. Compare it in Exhibits before continuing.':'Draft retained. Check the refreshed records and confirm before saving.'
      tell((store.ack?status.textContent+' · ':'')+note)
    }
    if(store.notice){
      progress(store.notice.stage,store.notice.action,content.querySelector('form'))
      tell((dirty?'Draft retained. ':'')+store.notice.message)
      if(store.unresolved)status.append(button('Office reconciliation',()=>{
        if(!confirm('Only after office reconciliation on a numbered sheet. Clear this device reference without resending or confirming the save?'))return
        try{
          store.reconcile()
          progress('')
          tell('Reference cleared. Refresh before any new entry.')
        }catch(e){failure(e)}
      }))
    }
  }catch(e){failure(e)}
  finally{main.inert=false}
}
function today(s){
  const admin=s.role==='admin',blind=s.role==='judge'
  const cards=el('div','',{className:'cards'})
  function card(page,name,count,attention=false){
    const b=button('',()=>go(page),attention && count?'gold':'mint')
    b.append(el('strong',count),el('span',name+' ›'))
    cards.append(b)
  }
  if(admin){
    const work=s.sessions.filter(t=>!t.cancelled)
    card('Schedule','Open seats',work.reduce((n,t)=>n+t.capacity-s.seats.filter(a=>a.session===t.id && a.accepted && find(s.staff,a.staff).active).length,0),true)
    card('Schedule','Judges overdue',work.filter(t=>t.response==='Confirmed' && !t.arrived && t.start<=fairNow(s)).length,true)
    card('Review','Submitted',[...new Map(s.decisions.map(d=>[d.exhibit,d.state])).values()].filter(v=>v==='Submitted').length,true)
    card('Vendors','Confirmed without booth',s.vendors.filter(v=>v.response==='Confirmed' && !s.reservations.some(b=>b.vendor===v.id && b.state==='Assigned')).length,true)
  }
  if(blind)card('Schedule','Open shifts',s.sessions.filter(t=>t.published && t.claimable && !t.cancelled && t.response==='Confirmed' && t.filled<t.capacity).length)
  if(blind)card('My shifts','Confirmed shifts',s.seats.filter(a=>a.accepted && s.sessions.some(t=>t.id===a.session && !t.cancelled && t.response==='Confirmed')).length)
  card(blind?'Judging':'Exhibits',blind?'Assigned tags':'Exhibits',s.rows.length)
  if(!blind)card('Exhibits','Missing or unplaced',s.rows.filter(r=>r.status==='Missing'||r.status==='Present' && !r.station).length,true)
  if(admin)card('Review','Awaiting release',s.rows.filter(r=>r.status==='Present' && !r.award).length)
  if(admin)card('Books','Released results',s.rows.filter(r=>r.award).length)
  return [el('small','BENEWAH COUNTY FAIR · INDOOR OPEN CLASS'),button(blind?'Open judging ›':'Check in an exhibit ›',()=>go(blind?'Judging':'Check-in')),cards,
    ...(admin && !s.locations.length?[box(title('Set up the hall'),el('p','Add a table to connect entries, judging and shifts.'),button('Open maps ›',()=>go('Maps')))]:[])]
}
function browse(s,blind){
  const output=el('div'),controls=box(title(blind?'Assigned session':'Find an exhibit'))
  async function show(url,base=url){
    output.replaceChildren(el('p','Loading…'))
    try{
      const data=await store.read(url)
      if(!output.isConnected || state!==s)return
      if(!data){output.replaceChildren(el('p','Wait for refresh or reconcile the pending save.'));return}
      const rows='exhibit' in data?[data.exhibit].filter(Boolean):data.rows
      output.replaceChildren()
      if(!rows.length)output.append(el('p','No matching exhibits.'))
      else if(blind)output.append(...decisions({...s,rows,decisions:data.decisions,
        sessions:s.sessions.filter(t=>t.id===new URL(url,location.origin).searchParams.get('session'))}))
      else for(const r of rows)output.append(box(title(r.tag+' · '+r.status),
        el('p',[r.division,r.group,r.section,r.lot,r.entry,r.description,r.award].filter(Boolean).join(' · '))))
      if(data.next)output.append(button('Next page',()=>show(base+'&after='+data.next,base)))
    }catch(e){
      output.replaceChildren()
      failure(e)
    }
  }
  if(blind){
    for(const t of s.sessions.filter(t=>!t.cancelled && t.response==='Confirmed' &&
      s.seats.some(a=>a.session===t.id && a.accepted)))
      controls.append(button(t.section+' · '+t.start,()=>show('/api/queue?session='+encodeURIComponent(t.id))))
    if(controls.children.length===1)controls.append(el('p','No confirmed assignments.'))
  }else{
    const f=el('form')
    const tag=field(f,'tag','Five-digit tag','text')
    Object.assign(tag,{pattern:'[0-9]{5}',inputMode:'numeric'})
    f.append(el('button','Look up',{type:'submit'}))
    f.onsubmit=e=>{e.preventDefault();show('/api/exhibit?tag='+encodeURIComponent(tag.value))}
    controls.append(f,button('Browse by tag',()=>show('/api/entries?')))
  }
  return [controls,output]
}
function completeBackup(s){
  if(!s.partial)return backups(s,shared)
  const panel=el('div','Loading private backup…')
  async function prepare(){
    try{
      const history=await store.log(s,'history')
      if(!panel.isConnected)return
      const decisions=await store.log(s,'decisions')
      if(panel.isConnected && state===s)
        panel.replaceChildren(...backups({...s,partial:false,history,decisions},shared))
    }catch(e){
      panel.replaceChildren()
      failure(e)
    }
  }
  prepare()
  return [panel]
}
async function loadHistory(s,id){
  try{return await store.log(s,'decisions',id)}
  catch(e){failure(e)}
}
function render(){
  const s=state,admin=s.role==='admin',blind=s.role==='judge'
  mode.textContent=(shared?'Shared':'Local · this browser')+' · '+(blind?'recorder':s.role)+' · r'+s.revision
  const views={Today:()=>today(s)}
  if(shared)views[blind?'Session queue':'Tag lookup']=()=>browse(s,blind)
  if(!blind)Object.assign(views,{'Check-in':()=>checkin(s),Exhibitors:()=>records(s,true),Exhibits:()=>records(s)})
  if(admin)Object.assign(views,{Volunteers:()=>people(s,true),Judges:()=>people(s,false)})
  if(admin || blind)views.Schedule=()=>schedule(s)
  views.Maps=()=>maps(s)
  if(!blind)views.Books=()=>books(s)
  if(admin)views.Backups=()=>completeBackup(s)
  if(admin)views.Vendors=()=>vendors(s)
  if(admin || blind)views[admin?'Review':'Judging']=()=>decisions(s,loadHistory)
  if(blind)views['My shifts']=()=>schedule(s,true)
  if(!shared && (admin || blind)){
    const switchTo=async next=>{
      if(dirty && !confirm('Discard unsaved changes and switch practice roles?'))return
      dirty=false
      actor=next
      store=createStore(false,actor)
      page='Today'
      state=null
      content.replaceChildren()
      nav.replaceChildren()
      menu.replaceChildren()
      await load()
    }
    views['Role preview']=()=>admin?[el('p','Local simulation only. Add an active, trained volunteer with a subject ID first.'),...s.staff.filter(p=>p.active && p.trained && p.account).map(p=>
      button('Record as '+p.name,()=>switchTo({role:'judge',id:p.account})))]:[button('Office',()=>switchTo(office))]
  }
  if(!views[page])page='Today'
  nav.replaceChildren(...Object.keys(views).map(p=>button(p,()=>go(p),p===page?'active':'')))
  nav.querySelector('.active')?.scrollIntoView({inline:'nearest',block:'nearest'})
  function signIn(){
    if(dirty && !confirm('Leave this form and sign in?'))return
    location.assign('/api/login')
  }
  if(!shared)nav.append(button('Shared sign-in ↗',signIn))
  menu.replaceChildren(button('Close menu',()=>menu.close(),'gold'),...Object.keys(views).map(p=>
    button(p,()=>{menu.close();go(p)},p===page?'mint':'')))
  if(!shared)menu.append(button('Shared sign-in ↗',signIn))
  content.replaceChildren(el('h1',page),...views[page]())
}
if(shared){
  let seatIndex=0
  async function sync(){
    if(document.hidden || !state || store.busy || store.unresolved)return
    const assigned=state.role==='judge'?state.seats.filter(a=>a.accepted &&
      state.sessions.some(t=>t.id===a.session && t.response==='Confirmed' && !t.cancelled)):[]
    const seat=assigned.length?assigned[seatIndex++%assigned.length]:null
    try{await store.read('/api/revision'+(seat?'?session='+encodeURIComponent(seat.session):''))}
    catch(e){
      if(e.status===409){
        if(state.role==='judge'){failure(e);return load()}
        if(!dirty && page==='Today')return load()
        tell(e.message+(dirty?' Draft retained.':''))
      }else if(e.status===403)failure(e)
      else tell('Connection interrupted. Check the connection before saving.')
    }
  }
  setInterval(sync,30000)
  document.addEventListener('visibilitychange',sync)
  window.addEventListener('online',()=>{
    if(store.unresolved && !store.busy && !dirty)load()
    else sync()
  })
}
await load()

export function review(action,form){
  if(shared && !store.unresolved)progress('Needs review',action,form)
}
