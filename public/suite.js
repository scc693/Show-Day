import {balances,book} from './core/reports.js'
import {barcode} from './passes.js'
import icons from './icons.js'
import {catalog,keys,profiles,admin,roles,can,expand} from './core/catalog.js'
import {uid,current,provision,member,command,rows,view,portal,awards,cents,expectedCash,visible} from './core/domain.js'
import {instant,wallTime} from './core/time.js'
import {install,active,append,sync,submitRequest,transfer} from './core/replica.js'
import {snapshot,restoreCopy} from './core/backup.js'
import * as vault from './vault.js'
import {decodeArchive,searchArchive} from './history.js'

const $=selector=>document.querySelector(selector)
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const title=k=>catalog[k]?.name||k
const label=k=>k.replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase())
const btn=(action,text,cls='')=>`<button type="button" data-action="${esc(action)}" class="${cls}">${esc(text)}</button>`
const options=(items,value)=>items.map(([id,name])=>`<option value="${esc(id)}" ${id===value?'selected':''}>${esc(name)}</option>`).join('')
const select=(k,name,items,value)=>`<label>${esc(name)}<select required name="${k}">${options(items,value)}</select></label>`
const input=(k,name,type='text',v='')=>`<label>${esc(name)}<input required name="${k}" type="${type}" value="${esc(v)}" maxlength="220"></label>`
const pairs=items=>items.map(x=>[x,x])
const dl=fields=>'<dl>'+Object.entries(fields).map(([k,v])=>`<div><dt>${esc(label(k))}</dt><dd>${esc(v)}</dd></div>`).join('')+'</dl>'
const svg=(k,size)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+
  icons[k].map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).filter(([k])=>k!=='key').map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')+'</svg>'
const query=new URLSearchParams(location.search)
const visitor=query.has('visit')
let id=visitor?query.get('visit'):sessionStorage.getItem('suite-id')
let account='practice',page='Overview',pair,s,m,fairs,offset=0
let saving=false
document.body.innerHTML='<div id="app"></div><dialog aria-labelledby="modal"></dialog><output aria-live="polite"></output>'
const dialog=$('dialog')
function notice(message){
  $('output').textContent=message
  clearTimeout(notice.timer)
  notice.timer=setTimeout(()=>$('output').textContent='',5000)
}
function modal(name,html,save,submit='Save'){
  dialog.innerHTML=`<form><div class="line"><h2 id="modal">${esc(name)}</h2>${btn('close','Close')}</div>${html}<p role="alert"></p><button class="primary">${esc(submit)}</button></form>`
  dialog.querySelector('form').onsubmit=async event=>{
    event.preventDefault()
    if(saving)return
    saving=true
    try{
      const fd=new FormData(event.target)
      await save(Object.fromEntries(fd),fd)
      dialog.close()
      await render()
      notice(visitor?'Request received. Staff approval is required.':'Saved')
    }catch(e){dialog.querySelector('[role=alert]').textContent=e.message}
    finally{saving=false}
  }
  dialog.showModal()
}
const checks=enabled=>'<div class="fields">'+keys.map(k=>`<label class="check"><input type="checkbox" name="enabled" value="${k}" ${enabled.includes(k)?'checked':''}>${esc(title(k))}</label>`).join('')+'</div>'
function setup(){
  modal('Set up a fair',input('name','Fair name')+input('edition','First edition','text',new Date().getFullYear())+
    input('zone','IANA time zone','text',Intl.DateTimeFormat().resolvedOptions().timeZone)+
    select('profile','Starting configuration',pairs(Object.keys(profiles)),'Enterprise')+
    '<p>Local rehearsal only. Use fictional records. You can change modules at any time.</p>',async d=>{
      const fair=provision(d.name,d.zone,d.edition,'practice',profiles[d.profile])
      await vault.create(install(fair))
      choose(fair.id)
    },'Create fair')
}
function choose(next){
  id=next
  sessionStorage.setItem('suite-id',id)
  account='practice'
  page='Overview'
  offset=0
}
async function write(change){
  const cmd=command(s,change)
  const ctx={account,host:s.authority,now:Date.now()}
  await vault.update(id,p=>{
    append(active(p),{ctx,cmd})
    if(p.online)sync(p)
  })
}
function reference(k){
  const records=rows(s,k).filter(r=>visible(s,m,r)&&!['Archived','Reconciled','Counted'].includes(r.status))
  return records.map(r=>[r.id,r.data.name||r.data.code||r.id])
}
function field(key,k,kind){
  if(kind[0]==='@'){
    const refs=reference(kind.slice(1)).filter(([id])=>{
      const r=s.rows.find(x=>x.id===id)
      const required={parking:'Parking lot',vendors:'Booth',camps:'Campsite'}[key]
      return !required||r.data.kind===required
    })
    return select(k,label(k),refs.length?refs:[['','Add an available '+label(k).toLowerCase()+' first']])
  }
  if(kind.includes('|'))return select(k,label(k),pairs(kind.split('|')))
  const name={setup:'Setup minutes',cleanup:'Teardown minutes',repeat:'Weekly occurrences',x:'Map X (%)',y:'Map Y (%)',uses:'Allowed entries',contact:key==='volunteers'?'Volunteer account':'Contact'}[k]
  return input(k,name||(['date','datetime-local','money','integer','positive','percent'].includes(kind)?label(k):kind),
    ['date','datetime-local'].includes(kind)?kind:'text',{minutes:0,percent:50,positive:1,money:'0.00',integer:0}[kind]??'')
}
function addForm(){
  const spec=catalog[page]
  modal('Add · '+spec.name,`<div class="fields">${Object.entries(spec.fields).map(([k,kind])=>field(page,k,kind)).join('')}</div>`+
    (spec.fields.start?'<p>Fair local time · '+esc(s.zone)+'</p>':'')+
    (page==='documents'?'<label>Optional attachment · up to 1 MiB<input type="file" name="attachment" accept=".txt,.pdf,.png,.jpg"></label>':''),
    async ({attachment,...fields})=>{
      const change={type:'add',module:page,fields}
      if(attachment?.size){
        if(attachment.size>1048576)throw Error('File exceeds 1 MiB.')
        const reader=new FileReader()
        await new Promise((resolve,reject)=>{
          reader.onload=resolve
          reader.onerror=()=>reject(reader.error)
          reader.readAsDataURL(attachment)
        })
        change.file={name:attachment.name,base64:reader.result.split(',')[1]}
      }
      await write(change)
    })
}
function display(data){
  return Object.fromEntries(Object.entries(data).map(([k,v])=>{
    const r=s.rows.find(r=>r.id===v)
    return [k,r&&visible(s,m,r)?r.data.name||v:v]
  }))
}
function actions(r){
  const a=(type,name)=>btn(type+':'+r.id,name)
  const k=r.module,flow=catalog[k].stages
  if(r.file&&r.status==='Archived')return a('file','Download attachment')
  if(!flow.includes(r.status)||m.role==='Gate attendant')return ''
  const next=flow[flow.indexOf(r.status)+1]
  const controls=r.file?[a('file','Download attachment')]:[]
  if(k==='exhibits'){
    if(r.status==='Checked in')controls.push(a('judge','Record decision'))
    if(admin(m)&&['Submitted','Released'].includes(r.status))controls.push(a('return','Return for judging'))
    if(admin(m)&&r.status!=='Released')controls.push(a('correct','Correct placement'))
  }
  if(k==='tickets'&&next)controls.push(a('pass','Print pass'),a('replace','Replace pass'))
  if(k==='stands'&&r.status==='Open')controls.push(a('count','Count drawer'))
  if(['products','inventory'].includes(k)&&next&&m.role!=='Concession operator')controls.push(a('adjust','Adjust stock'))
  if(next&&k!=='tickets'&&next!=='Submitted'&&next!=='Counted'&&m.role!=='Judge'&&
    (next!=='Released'||admin(m))&&(next!=='Reconciled'||admin(m)||m.role==='Department manager'))
    controls.push(a('step',next==='Voided'?'Void sale':next))
  if(next&&['rentals','events','camps','tickets','shifts','parking'].includes(k)&&m.role!=='Volunteer')
    controls.push(a('cancel',k==='tickets'?'Void pass':'Cancel'))
  return controls.join('')
}
function records(){
  const result=view(s,account,page,offset,50)
  const add=!['Volunteer','Judge','Gate attendant'].includes(m.role)&&(m.role!=='Concession operator'||page==='sales')
  const extra=page==='tickets'?'<form id="scan" class="actions"><input required aria-label="Pass code" placeholder="Scan or enter code" name="code"><button class="primary">Admit</button></form>':''
  return `<div class="line"><h1>${title(page)}</h1>${add?btn('add','Add record','primary'):''}</div>${extra}
    <div class="line"><input id="filter" placeholder="Search this page" aria-label="Search this page">
    <div class="actions">${offset?btn('prev','Previous'):''}${result.length===50?btn('next','Next'):''}</div></div>`+
    (result.map(r=>`<article data-row="${esc(r.id)}"><div class="line"><h2>${esc(r.data.name||r.data.tag||r.data.code||r.data.reference||title(page))}</h2><em>${esc(r.status)}</em></div>
    ${dl(display(r.data))}${r.module==='stands'?'<p>Expected cash · $'+(expectedCash(s,r)/100).toFixed(2)+'</p>':''}
    <div class="actions">${actions(r)}</div><small>${esc(r.id)}</small></article>`).join('')||'<article>No records on this page.</article>')
}
function publicPage(){
  const p=portal(pair.cloud.head)
  document.documentElement.style.setProperty('--accent',p.accent||'#ffda81')
  return `<main><div class="banner"><h1>${esc(p.name)}</h1><p>Visitor guide · ${esc(p.zone)} · Local rehearsal</p></div>
    <div class="line"><h2>Fairgrounds</h2>${p.rentals&&p.places.length?btn('request','Request a rental','primary'):''}</div>
    ${p.places.length?'<div class="map" aria-label="Schematic map">'+p.places.map((r,i)=>`<a href="#place-${i}" aria-label="${esc(r.name)}" style="left:${+r.x}%;top:${+r.y}%">${i+1}</a>`).join('')+'</div>':''}
    ${p.places.map((r,i)=>`<article id="place-${i}" tabindex="-1"><h2>${i+1}. ${esc(r.name)}${r.closed?' · Closed':''}</h2><p>${esc(r.kind)} · ${esc(r.details)}</p></article>`).join('')}
    <h2>Published schedule</h2>${p.events.map(r=>`<article><h2>${esc(r.name)}</h2><p>${esc(r.start.replace('T',' '))} – ${esc(r.end.replace('T',' '))} · ${esc(p.places.find(x=>x.id===r.facility).name)}</p></article>`).join('')||'<p>No published events.</p>'}</main>`
}
function request(){
  const op=uid()
  modal('Request a rental',select('facility','Facility',portal(pair.cloud.head).places.map(x=>[x.id,x.name]))+
    input('start','Start · fair local time','datetime-local')+input('end','End · fair local time','datetime-local')+
    input('name','Name')+input('contact','Contact')+input('reason','Purpose')+'<p>Staff must approve your request. Use fictional details.</p>',
    fields=>vault.update(id,p=>submitRequest(p,fields,Date.now(),op)),'Send request')
}
function printSheet(name,html){
  dialog.innerHTML='<h2 id="modal">'+esc(name)+'</h2>'+html+'<div class="actions">'+btn('close','Close')+btn('print','Print','primary')+'</div>'
  dialog.showModal()
}
function report(){
  const totals={}
  function sum(key,value){totals[key]=(totals[key]||0)+cents(value)}
  for(const r of rows(s,'finance'))sum(r.data.kind,r.data.amount)
  for(const r of rows(s,'sales'))if(r.status==='Sold')sum('Concessions · '+r.data.method,r.data.amount)
  for(const r of rows(s,'tickets'))if(!['Cancelled','Replaced'].includes(r.status))sum('Passes · '+r.data.method,r.data.price)
  totals['Ledger balance due']=(totals.Charge||0)-(totals.Payment||0)-(totals.Deposit||0)+(totals.Refund||0)
  const outstanding=[...balances(s)].map(([ref,n])=>'<p>'+esc(ref)+' · $'+(n/100).toFixed(2)+'</p>').join('')
  return '<h1>Reports</h1><article><h2>Entry and award books</h2><p>Premiums use the class amount for each released placing or ribbon.</p><div class="actions">'+
    s.editions.map(x=>btn('book:'+x.id,x.name)).join('')+'</div></article><article><h2>Balances by reference</h2>'+(outstanding||'<p>No charges or payments.</p>')+'</article><article><h2>Finance register and current edition sales</h2>'+dl(Object.fromEntries(Object.entries(totals).map(([k,v])=>[k,'$'+(v/100).toFixed(2)])))+
    '<p>Sales are separate from manual ledger entries.</p></article><article><h2>Admissions</h2>'+s.audit.filter(a=>a.action==='scan'&&rows(s,'tickets').some(r=>r.id===a.target)).length+
    ' scans</article>'+btn('export','Export current records')+'<h2>Recent activity</h2>'+s.audit.slice(-25).reverse().map(a=>'<article>'+esc(new Date(a.at).toLocaleString()+' · '+a.account+' · '+a.action+' · '+a.target)+'</article>').join('')
}
function settings(){
  return '<h1>Administration</h1><article><h2>'+esc(s.name)+'</h2>'+dl({zone:s.zone,edition:s.editions.at(-1).name,revision:s.revision})+
    '<div class="actions">'+btn('setup','New fair')+btn('brand','Fair identity')+btn('edition','New edition')+btn('modules','Configure modules','primary')+btn('backup','Save backup')+btn('recover','Recover a copy')+'</div></article>'+
    '<article><div class="line"><h2>Team access</h2>'+btn('access','Manage account')+'</div>'+
    s.members.map(x=>'<p>'+esc(x.account)+' · '+esc(x.role)+'</p>').join('')+'</article>'+
    '<article><h2>On-site rehearsal</h2>'+dl({writer:s.authority,connection:pair.online?'Connected':'Offline',cloud:pair.cloud.head.revision,site:pair.site.head.revision,pending:pair.pending.length,window:pair.window?wallTime(pair.window.start,s.zone)+' – '+wallTime(pair.window.end,s.zone):'Unscheduled'})+
    (pair.review||[]).map(entry=>'<p>Needs manual follow-up · '+esc(Object.values(entry.cmd.change.fields).join(' · '))+'</p>').join('')+
    (m.role==='Owner'?'<div class="actions">'+(s.authority==='cloud'?btn('schedule','Schedule window'):btn('network',pair.online?'Disconnect':'Reconnect'))+btn('transfer',s.authority==='cloud'?'Transfer to site':'Return to cloud')+'</div>':'')+'</article>'
}
function dashboard(available){
  const now=Date.now()
  const today=wallTime(now,s.zone).slice(0,10)
  const upcoming=s.rows.filter(r=>r.to>now&&r.data.facility&&!['Cancelled','Complete','Reopened','Checked out','Requested'].includes(r.status)).sort((a,b)=>a.from-b.from)
  const groups=[...new Set(available.map(k=>catalog[k].group))]
  const alerts=[]
  for(const r of s.rows){
    if(!available.includes(r.module)||!current(s,r)||!visible(s,m,r))continue
    const d=r.data
    const reason=r.status==='Requested'?'Review request':r.module==='inventory'&&r.status==='Active'&&+d.quantity<=+d.minimum?'Reorder':
      d.due&&d.due<=today&&r.status!=='Complete'?'Due':
      r.module==='documents'&&r.status==='Active'&&d.expiry<=today?'Expired':
      r.status==='Counted'?'Review drawer':null
    if(reason)alerts.push(btn('nav:'+r.module,reason+' · '+(d.name||title(r.module))))
  }
  const emblem=svg('ferris-wheel',112)
  const stats=groups.map((g,i)=>{
    const count=available.filter(k=>catalog[k].group===g).reduce((n,k)=>n+rows(s,k).filter(r=>visible(s,m,r)).length,0)
    return `<div class="stat"><i>${svg(['warehouse','users','award','flag'][i],23)}</i><div><small>${esc(g)}</small><b>${count} ${count===1?'record':'records'}</b></div></div>`
  }).join('')
  const agenda=upcoming.map(r=>{
    const time=wallTime(r.from,s.zone),end=wallTime(r.to,s.zone)
    const place=getName(r.data.facility)
    return `<div class="appointment"><time>${esc(time.slice(5,10))}<b>${esc(time.slice(11))}</b></time>
      <div><strong>${esc(visible(s,m,r)?r.data.name:'Reserved')}</strong>
      <p>${esc(place)} · Until ${esc(time.slice(0,10)===end.slice(0,10)?end.slice(11):end.replace('T',' '))}</p></div></div>`
  }).join('')
  const quick=['facilities','rentals','events','exhibits','tickets','projects','sales','shifts'].filter(k=>available.includes(k))
  return `<div class="banner hero"><div><small>${esc(s.brand?.editionLabel||'Edition')} ${esc(s.editions.at(-1).name)} · ${esc(today)}</small><h1>${esc(s.name)}</h1>
    <p>${esc(s.zone)} · ${available.length} modules · ${esc(m.role)}</p></div>${emblem}</div>
    <div class="stats">${stats}</div>
    <label class="find">${svg('search',19)}<input id="find" placeholder="Find a module or record" aria-label="Find a module or record"></label><div id="results" class="actions"></div>
    <div class="panels"><article><div class="line"><h2>${available.includes('facilities')?'Shared agenda':'Workspace'}</h2>
    ${available.includes('events')?btn('nav:events','Events'):''}</div>
    ${available.includes('facilities')?agenda||'<p>No upcoming bookings. Add a facility to start scheduling events and rentals.</p>':''}
    <div class="actions">${quick.map(k=>btn('nav:'+k,title(k))).join('')}</div></article>
    <article><h2>Needs attention</h2>${alerts.length?'<div class="actions">'+alerts.join('')+'</div>':'<p>No outstanding items for your role.</p>'}
    ${admin(m)?'<hr><h3>Setup</h3><div class="actions">'+btn('modules','Modules')+btn('access','Team access')+'</div>':''}</article></div>`
}
function getName(id){return s.rows.find(x=>x.id===id)?.data.name||''}
function findRecords(available,input){
  const q=input.trim().toLowerCase(),results=[]
  if(q)for(const k of available){
    if(title(k).toLowerCase().includes(q))results.push(btn('nav:'+k,title(k)))
    let at=0
    for(let start=0;results.length<12;start+=100){
      const batch=view(s,account,k,start)
      for(const r of batch){
        if(Object.values(r.data).join(' ').toLowerCase().includes(q)){
          results.push(btn('find:'+k+','+at+','+r.id,title(k)+' · '+(r.data.name||r.data.tag||r.data.code||r.id)))
          if(results.length>=12)break
        }
        at++
      }
      if(batch.length<100)break
    }
    if(results.length>=12)break
  }
  $('#results').innerHTML=results.join('')||(q?'<p>No matching records.</p>':'')
}
function content(available){
  if(page==='Administration')return settings()
  if(page==='Reports')return report()
  if(page==='Archive')return '<h1>Historical archive</h1><p>Fictional backups only. Read-only records stay separate from active editions.</p>'+btn('import','Import backup')+
    '<form class="actions" id="lookup"><input name="term" placeholder="Year, tag, class, award or name" aria-label="Archive search"><button>Search archive</button></form><div id="matches"></div>'
  if(page==='Overview')return dashboard(available)
  return records()
}
function download(name,value){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}))
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
async function lookup(event){
  event.preventDefault()
  const term=new FormData(event.target).get('term')
  const files=await vault.archive(id,account,'search')
  const results=searchArchive(files,term)
  $('#matches').innerHTML=`<p>${files.length} backups · ${results.length} matches</p>`+
    btn('download','Export matches')+results.slice(0,100).map(({decisions,...r})=>'<article>'+dl(r)+'<p>'+esc(JSON.stringify(decisions))+'</p></article>').join('')
  $('[data-action=download]').onclick=async()=>{
    await vault.archive(id,account,'export')
    download('archive-results.json',results)
  }
}
async function render(){
  const app=$('#app')
  if(visitor){
    pair=await vault.read(id)
    app.innerHTML=pair?publicPage():'<main>Fair unavailable.</main>'
    return
  }
  fairs=await vault.list()
  if(!fairs.length){
    app.innerHTML='<main><div class="banner"><h1>Show Day 2.0</h1><p>Operations suite · Local rehearsal</p></div><h2>Create your first workspace</h2><p>Start with a fresh edition and choose the tools your fair needs. Use synthetic records only.</p>'+btn('setup','Set up a fair','primary')+btn('recover','Recover a copy')+'</main>'
    return
  }
  if(!fairs.some(f=>f.id===id))choose(fairs[0].id)
  pair=await vault.read(id)
  s=active(pair).head
  if(!s.members.some(x=>x.account===account)){
    app.innerHTML='<main>Access revoked. Reload to restart the rehearsal.</main>'
    return
  }
  m=member(s,account)
  document.documentElement.style.setProperty('--accent',s.brand?.accent||'#ffda81')
  const available=s.enabled.filter(k=>can(m,k))
  const core=['Overview',...admin(m)?['Administration','Reports','Archive']:[]]
  if(![...available,...core].includes(page))page='Overview'
  const nav=k=>btn('nav:'+k,title(k),k===page?'active':'')
  const groups=[...new Set(available.map(k=>catalog[k].group))]
  app.innerHTML=`<aside><div class="brand">Show Day <b>2.0</b></div>
    <select aria-label="Practice fair" id="org">${options(fairs.map(f=>[f.id,f.name]),id)}</select>
    <nav>${core.map(nav).join('')}${groups.map(group=>'<h3>'+group+'</h3>'+available.filter(k=>catalog[k].group===group).map(nav).join('')).join('')}</nav></aside>
    <section><header><small>Local rehearsal · ${s.authority} ${pair.online?'':'offline'}</small><div class="actions">
    <a href="?visit=${id}" target="_blank" rel="noopener">Visitor guide</a>${btn('refresh','Refresh')}
    <select id="actor" aria-label="Simulate account">${options(s.members.map(x=>[x.account,x.account+' · '+x.role]),account)}</select></div></header>
    <main>${content(available)}</main></section>`
  $('#org').onchange=e=>{choose(e.target.value);render()}
  $('#actor').onchange=e=>{account=e.target.value;page='Overview';offset=0;render()}
  if($('#find'))$('#find').oninput=e=>findRecords(available,e.target.value)
  if($('#filter'))$('#filter').oninput=e=>document.querySelectorAll('[data-row]').forEach(a=>a.hidden=!a.textContent.toLowerCase().includes(e.target.value.toLowerCase()))
  if($('#scan'))$('#scan').onsubmit=async e=>{
    e.preventDefault()
    try{
      await write({type:'scan',code:new FormData(e.target).get('code')})
      await render()
      notice('Admitted')
      $('#scan input').focus()
    }catch(err){notice(err.message)}
  }
  if($('#lookup'))$('#lookup').onsubmit=e=>lookup(e).catch(err=>notice(err.message))
}
async function action(type,key){
  if(type==='close')return dialog.close()
  if(visitor)return type==='request'?request():undefined
  if(type==='print')return window.print()
  if(type==='pass'){
    const fresh=active(await vault.read(id)).head
    const row=fresh.rows.find(r=>r.id===key&&r.module==='tickets'&&r.status==='Issued'&&current(fresh,r))
    if(!row||!visible(fresh,member(fresh,account),row))throw Error('Pass unavailable.')
    const d=row.data
    return printSheet(fresh.name,'<p>'+esc(d.kind+' · '+d.validFrom+' – '+d.validTo)+'</p>'+barcode(d.code)+'<h2>'+esc(d.code)+'</h2>')
  }
  if(type==='book'){
    const fresh=active(await vault.read(id)).head
    if(!admin(member(fresh,account)))throw Error('Access denied')
    const list=book(fresh,key)
    return printSheet('Private entry and award book',list.map(r=>'<article>'+dl(r)+'</article>').join('')||'<p>No entries.</p>')
  }
  if(type==='setup')return setup()
  if(type==='brand')return modal('Fair identity',input('name','Fair name','text',s.name)+
    input('accent','Accent','color',s.brand?.accent||'#ffda81')+input('editionLabel','Edition label','text',s.brand?.editionLabel||'Edition'),
    brand=>write({type:'brand',brand}))
  if(type==='file'){
    const fresh=active(await vault.read(id)).head
    const r=fresh.rows.find(x=>x.id===key&&x.file)
    if(!r||!visible(fresh,member(fresh,account),r))throw Error('File unavailable.')
    const a=document.createElement('a')
    a.download=r.file.name
    a.href='data:application/octet-stream;base64,'+r.file.base64
    a.click()
    return
  }
  if(type==='backup'){
    const fresh=await vault.read(id)
    if(!admin(member(active(fresh).head,account)))throw Error('Access denied')
    return download('show-day-rehearsal.json',await snapshot(fresh))
  }
  if(type==='recover')return modal('Recover a separate fair',input('file','Local rehearsal backup','file')+
    '<p>Use only trusted fictional backups. This creates a separate copy and leaves all current desks intact.</p>',async d=>{
      if(d.file.size>32*1024*1024)throw Error('Backup exceeds 32 MiB.')
      const copy=await restoreCopy(JSON.parse(await d.file.text()))
      await vault.create(copy)
      choose(copy.cloud.head.id)
    },'Verify and recover')
  if(type==='find'){
    const [module,index,row]=key.split(',')
    page=module
    offset=Math.floor(Number(index)/50)*50
    await render()
    const item=[...document.querySelectorAll('[data-row]')].find(el=>el.dataset.row===row)
    if(item){item.classList.add('highlight');item.scrollIntoView({block:'center'})}
    return
  }
  if(type==='nav'){page=key;offset=0;return render()}
  if(type==='prev'||type==='next')offset+=type==='prev'?-50:50
  if(type==='add')return addForm()
  if(type==='edition')return modal('Start a new edition',input('name','Edition name')+'<p>Seasonal records will move out of the active desk. Year-round records stay available.</p>',d=>write({type:'edition',name:d.name}),'Start edition')
  if(type==='modules'){
    modal('Configure modules',select('preset','Apply a preset',pairs(['Current',...Object.keys(profiles)]))+
      '<p>Required modules are enabled automatically. Turning a module off keeps its records and bookings.</p>'+checks(s.enabled),
      (_,fd)=>write({type:'configure',enabled:fd.getAll('enabled')}))
    $('[name=preset]').onchange=e=>{
      const set=e.target.value==='Current'?s.enabled:expand(profiles[e.target.value])
      dialog.querySelectorAll('[name=enabled]').forEach(box=>box.checked=set.includes(box.value))
    }
    return
  }
  if(type==='access')return modal('Assign or remove access',input('account','Fictional account')+select('role','Role',pairs([...roles.slice(1),'Remove']),'Staff')+
    '<p>Choose module access for department managers and staff. Other roles have fixed permissions.</p>'+checks([]),
    (d,fd)=>write({type:'access',account:d.account,role:d.role,modules:fd.getAll('enabled')}))
  if(type==='schedule')return modal('Operating window',input('start','Start','datetime-local',wallTime(Date.now()-60000,s.zone))+input('end','End','datetime-local',wallTime(Date.now()+86400000,s.zone)),
    d=>vault.update(id,p=>{
      if(member(active(p).head,account).role!=='Owner'||active(p).head.authority!=='cloud')throw Error('Owner in cloud mode required.')
      const start=instant(d.start,s.zone),end=instant(d.end,s.zone)
      if(start>=end)throw Error('End must follow start.')
      p.window={start,end}
    }))
  if(type==='network'||type==='transfer')return modal('Confirm operating change','<p>'+esc(type==='transfer'?'Verify replication and transfer exclusive write authority.':pair.online?'Simulate a lost internet connection.':'Reconnect and reconcile requests.')+'</p>',
    ()=>vault.update(id,p=>{
      if(member(active(p).head,account).role!=='Owner'||active(p).head.epoch!==s.epoch||p.online!==pair.online)throw Error('Refresh the workspace.')
      if(type==='transfer')transfer(p,account,Date.now())
      else {p.online=!p.online;if(p.online)sync(p)}
    }),'Confirm')
  if(type==='import')return modal('Import historical backup',input('year','Year')+input('file','Original synthetic backup','file'),
    async d=>vault.archive(id,account,'import',await decodeArchive(d.file,d.year)),'Import')
  if(type==='export'&&admin(m)){
    const fresh=active(await vault.read(id)).head
    if(!admin(member(fresh,account)))throw Error('Access denied')
    return download('operations.json',fresh)
  }
  if(['step','cancel','judge','correct','replace','count','adjust','return'].includes(type)){
    const r=s.rows.find(x=>x.id===key)
    const prompts={step:r.module==='rentals'&&r.status==='Held'?'Agreement reference':'',correct:'New table',replace:'Replacement pass code',count:'Counted cash',adjust:'Signed quantity change'}
    const form=type==='judge'?select('value','Decision',pairs(awards(s,r))):prompts[type]?input('value',prompts[type]):''
    const next=catalog[r.module].stages[catalog[r.module].stages.indexOf(r.status)+1]
    return modal(type==='step'?next:label(type),'<p>'+esc(m.role==='Judge'?r.data.tag:r.data.name||r.data.code||r.data.tag||r.id)+'</p>'+form,
      d=>write({type,id:key,value:d.value}),'Confirm')
  }
  await render()
}
document.addEventListener('click',e=>{
  const button=e.target.closest('[data-action]')
  if(!button||saving||button.dataset.action==='download')return
  action(...button.dataset.action.split(':')).catch(err=>notice(err.message))
})
await render()
