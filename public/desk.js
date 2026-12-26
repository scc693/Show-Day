import * as adapter from './persistence.js'
import icons from './icons.js'
import {departments,fairs,roles,statuses} from './fixtures.js'
import {trailMap} from './trails.js'

const {environment,key,load,persist,officeTools:tools}=adapter
const $=s=>document.querySelector(s)
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
function icon(key,size=19){
  const paths=icons[key].map(([tag,props])=>'<'+tag+' '+Object.entries(props).filter(([k])=>k!=='key').map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`
}
const params=new URLSearchParams(location.search)
const kiosk=params.has('kiosk')
let fair=Number(params.get('fair')==='1'),role=0,page=kiosk?'Fair map':'Exhibits',data
let selectedStop=0
let search='',filter='',tab='',list=false,shown=[]
const menu=[
  ['Exhibits','Exhibitors','Team access','Booths','Fair map','Kiosk mode'],
  ['Check-in','Fair map'],['My stand','Fair map'],['My booth','Fair map'],['Fair map','Kiosk mode'],['Fairs']
]
const symbols=['award','users','shield-check','store','map','monitor','clipboard-check','store','tent','settings']
const navIcons=Object.fromEntries([...new Set(menu.flat())].map((k,i)=>[k,symbols[i]]))
const save=()=>persist(fair,data)
const options=(arr,v)=>arr.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('')
const action=(id,label,symbol='',cls='')=>`<button type="button" data-do="${id}" class="${cls}">${symbol?icon(symbol):''}${label}</button>`
const brand=`<strong class="brand">${icon('award',35)}Show Day</strong>`
const kioskLink=()=>`<a target="_blank" rel="noopener" href="?kiosk&fair=${fair}">${icon('monitor')}Kiosk mode ${icon('arrow-up-right',16)}</a>`
const people=()=>page==='Exhibitors'
const manager=()=>role===0
function navigate(next){
  selectedStop=0
  page=next
  search=filter=tab=''
  render()
}
function render(message=''){
  data=load(fair)
  const officeState=tools&&!kiosk?tools.read(fair):null
  const available=officeState?tools.pages(menu[role],manager(),officeState):menu[role]
  if(!kiosk&&!available.includes(page))page=available[0]
  document.title=page+' · '+(role===5?'Show Day':fairs[fair])
  if(kiosk){
    document.body.innerHTML=`<header>${brand}<b>${fairs[fair]} · 2027</b></header><main><h1>Fair map</h1></main>`
    map()
    return
  }
  document.body.innerHTML=`<aside>${brand}
    ${role===5?'<h3>Platform</h3>':`<label class="fair">${icon('tent',23)}<span>${fairs[fair]}<small>2027 season</small></span>${icon('chevrons-up-down',16)}<select aria-label="Preview fair">${options(fairs,fairs[fair])}</select></label>`}
    <nav>${available.map((p,i)=>(i===0?'<h3>Workspace</h3>':p==='Fair map'?'<h3>Fairgrounds</h3>':'')+(p==='Kiosk mode'?kioskLink():action('nav:'+p,p,navIcons[p]??tools?.icons[p],p===page?'active':''))).join('')}</nav>
    ${tools&&manager()?'<a href="?suite">Operations suite ↗</a>':''}
    <footer>${icon('flask-conical',17)} ${environment}</footer></aside>
    <section><header><span class="crumb">${role===5?'Platform':'Workspace'} ${icon('chevron-right',15)} <b>${page}</b></span>
    <label class="role"><small>Preview as</small>${icon('user-round',17)}${roles[role]}${icon('chevron-down',16)}<select aria-label="Preview as">${options(roles,roles[role])}</select></label></header>
    <main><div class="heading"><h1>${page}</h1></div></main></section><dialog aria-labelledby="modalTitle"></dialog>`
  $('.role select').onchange=e=>{role=roles.indexOf(e.target.value);navigate(menu[role][0])}
  if($('.fair select'))$('.fair select').onchange=e=>{fair=fairs.indexOf(e.target.value);navigate(menu[role][0])}
  if(['Exhibits','Exhibitors','Check-in'].includes(page))directory()
  else if(page==='Fair map')map()
  else if(manager()&&tools&&Object.hasOwn(tools.icons,page))
    tools.show({fair,page,state:officeState,append,modal,esc,render})
  else operations()
  if(message){
    const note=document.createElement('output')
    note.textContent=message
    document.body.append(note)
    setTimeout(()=>note.remove(),2800)
  }
}
const append=html=>$('main').insertAdjacentHTML('beforeend',html)
const rows=()=>people()?data.people:data.entries
const singular=()=>people()?'exhibitor':'exhibit'
const code=i=>(people()?'P-':'E-')+(1001+i)
function directory(){
  if(manager())$('.heading').insertAdjacentHTML('beforeend',action('bulk','Bulk edit','table-2')+action('new','Add '+singular(),'plus','primary'))
  else append('<p>Exhibit hall · Intake desk · Open an expected entry to check it in.</p>')
  const choices=people()?['Adult','Junior']:statuses
  append(`<div class="tabs">${['',...choices].map(t=>action('tab:'+t,(t||'All '+singular()+'s')+' <span>'+rows().filter(r=>!t||(r.group??r.status)===t).length+'</span>','',tab===t?'chosen':'')).join('')}</div>
    <div class="tools"><label>${icon('search')}<input type="search" aria-label="Search records" placeholder="${people()?'Search name or ID':'Search exhibit, exhibitor or ID'}" value="${esc(search)}"></label>
    <select aria-label="Department">${options(['All departments',...Object.keys(departments)],filter)}</select>
    <div>${['layout-grid','list'].map((k,i)=>`<button aria-label="${i?'List':'Grid'} view" aria-pressed="${list===!!i}" data-do="${k}">${icon(k,18)}</button>`).join('')}</div></div>
    <div id="cards"></div>`)
  $('.tools input').oninput=e=>{search=e.target.value;cards()}
  $('.tools select').onchange=e=>{filter=e.target.selectedIndex?e.target.value:'';cards()}
  cards()
}
const owned=i=>data.entries.filter(e=>e.owner===i)
function cards(){
  shown=[]
  $('#cards').className=list?'list':'grid'
  $('#cards').innerHTML=rows().map((r,i)=>{
    const items=people()?owned(i):[r]
    const sub=people()?r.group+' division':data.people[r.owner].name
    if(tab&&tab!==(r.group??r.status)||filter&&!items.some(e=>e.dept===filter)||
      ![code(i),r.name,sub,r.table,r.dept].join(' ').toLowerCase().includes(search.trim().toLowerCase()))return ''
    shown.push(i)
    const [symbol,bg,ink]=departments[r.dept]??['user-round','#e3ecea','#275848']
    const label=people()?items.length+(items.length===1?' exhibit':' exhibits'):r.status
    return `<button class="card" data-do="open:${i}">
      <span class="top"><i style="color:${ink};background:${bg}">${icon(symbol,22)}</i><small>${code(i)}</small><em class="s${statuses.indexOf(label)}">${label}</em></span>
      <span class="desc"><strong>${esc(r.name)}</strong>${esc(sub)}</span>
      <span class="bottom">${people()?items.filter(e=>e.status==='Expected').length+' expected':r.dept+' <span>Table '+esc(r.table)+'</span>'}${icon('chevron-right',16)}</span></button>`
  }).join('')||'<div class="panel">No matches. '+action('reset','Clear filters')+'</div>'
  if($('[data-do=bulk]'))$('[data-do=bulk]').disabled=!shown.length
}
function modal(title,html,submit,fn,wide=false){
  const d=$('dialog')
  d.className=wide?'wide':''
  d.innerHTML=`<form><div class="heading"><h2 id="modalTitle">${esc(title)}</h2>${action('close','Close','x')}</div>${html}
    ${submit?`<div class="end">${action('close','Cancel')}<button class="primary">${submit}</button></div>`:''}</form>`
  d.querySelector('form').onsubmit=e=>{
    e.preventDefault()
    const blank=[...e.target.querySelectorAll('input')].find(el=>!el.value.trim())
    if(blank){blank.setCustomValidity('Enter a value');blank.reportValidity();blank.oninput=()=>blank.setCustomValidity('');return}
    fn(new FormData(e.target))
  }
  if(!d.open)d.showModal()
}
function detail(i){
  const r=rows()[i]
  modal(r.name,`<p>${code(i)} · ${r.group??r.status}</p>`+(people()?
    '<h3>Exhibits</h3>'+ (owned(i).map(e=>action('linked:'+data.entries.indexOf(e),esc(e.name)+' · '+e.status,'award')).join('')||'No entries yet'):
    `<p>${esc(data.people[r.owner].name)}</p><p>${r.dept} · Table ${esc(r.table)}</p>`)+
    `<div class="end">${manager()?action('edit:'+i,'Edit '+singular(),'pencil'):''}${r.status==='Expected'?action('arrive:'+i,'Check in','check','primary'):''}</div>`)
}
const input=(name,value='')=>`<input required maxlength="54" name="${name}" value="${esc(value)}">`
const select=(name,values,v)=>`<select name="${name}">${options(values,v)}</select>`
function edit(ids,bulk=false){
  const adding=ids[0]===-1
  const fields=people()?['Name','Division']:['Title','Exhibitor','Department','Table','Status']
  const owners=data.people.map((p,i)=>p.name+' · P-'+(1001+i))
  const cells=ids.map(i=>{
    const r=rows()[i]??{status:'Expected'}
    const controls=[input('name'+i,r.name),...people()?[select('group'+i,['Adult','Junior'],r.group)]:
      [select('owner'+i,owners,owners[r.owner]),select('dept'+i,Object.keys(departments),r.dept),input('table'+i,r.table),select('status'+i,statuses,r.status)]]
    return bulk?'<tr><th>'+code(i)+'</th>'+controls.map((c,j)=>'<td>'+c.replace(' name=',` aria-label="${code(i)} ${fields[j]}" name=`)+'</td>').join('')+'</tr>':
      controls.map((c,j)=>'<label>'+fields[j]+c+'</label>').join('')
  }).join('')
  modal(bulk?'Bulk edit · '+ids.length+' records':(adding?'Add ':'Edit ')+singular(),bulk?
    `<p>${fairs[fair]} · Only matching records are included.</p><div class="sheet"><table><thead><tr><th>ID</th>${fields.map(k=>'<th>'+k+'</th>').join('')}</tr></thead><tbody>${cells}</tbody></table></div>`:cells,
    bulk?'Save sheet':'Save '+singular(),async fd=>{
      for(const i of ids){
        const get=k=>fd.get(k+i).trim()
        const record={name:get('name'),...people()?{group:get('group')}:{owner:owners.indexOf(fd.get('owner'+i)),dept:get('dept'),table:get('table'),status:get('status')}}
        if(adding)rows().push(record)
        else rows()[i]=record
      }
      await save()
      if(adding)search=tab=filter=''
      render('Saved')
    },bulk)
}
function operations(){
  if(role===5){
    append('<p>Assign a user administrator for each fair. Managers handle their own people and entries.</p>')
    fairs.forEach((name,i)=>append(`<article><div><h2>${name}</h2>Fair manager · ${esc(load(i).manager)}</div>${action('assign:'+i,'Assign manager','user-round')}</article>`))
  }else if(page==='Team access'){
    append(`<p>${esc(data.manager)} · Fair manager and user administrator</p>`)
    data.team.forEach((t,i)=>append(`<article><div><h2>${t.name}</h2>${t.role}</div>${action('access:'+i,'Change access','shield-check')}</article>`))
    append('<p>Vendors and renters have access through their assigned booth.</p>')
  }else{
    data.spaces.forEach((s,i)=>{
      if(!manager()&&i!==role-2)return
      append(`<article><div><h3>${i?'Rental':'Vendor'} · ${s.booth}</h3><h2>${s.name}</h2><p>${esc(s.note)}</p>${s.ready?'Ready':'Setup pending'}</div>
        ${manager()?action('locate:'+i,'Locate','map-pin'):action('setup:'+i,i?'Rental details':'Stand details','pencil','primary')}</article>`)
      if(!manager())append(`<article><div><h2>${i?'Craft pavilion':'Food court'}</h2>${i?'10 × 10 ft · Two chairs and one table · Load in at 8 am':'Power hookup · Load in at 7 am · Open by 10 am'}</div>${action('locate:'+i,'Find on map','map-pin')}</article>`)
    })
  }
}
function map(selected=selectedStop){
  trailMap($('main'),data,icon,role===4&&!kiosk,selected,async (id)=>{
    data.closed=data.closed.includes(id)?data.closed.filter(x=>x!==id):[...data.closed,id]
    await save()
    render('Map updated')
  },id=>{selectedStop=id})
}
document.addEventListener('click',async e=>{
  const btn=e.target.closest('[data-do]')
  if(!btn||kiosk)return
  const [cmd,arg]=btn.dataset.do.split(':'),i=Number(arg)
  switch(cmd){
    case 'nav':navigate(arg);break
    case 'close':$('dialog').close();break
    case 'tab':tab=arg;render();break
    case 'reset':navigate(page);break
    case 'list':case 'layout-grid':list=cmd==='list';render();break
    case 'open':detail(i);break
    case 'linked':navigate('Exhibits');detail(i);break
    case 'arrive':data.entries[i].status='Checked in';await save();render('Checked in · '+code(i));break
    case 'edit':case 'new':if(manager())edit([cmd==="new"?-1:i]);break
    case 'bulk':if(manager())edit(shown,true);break
    case 'locate':selectedStop=i+2;page='Fair map';render();break
    case 'assign':{
      const current=load(i)
      modal(fairs[i],'<label>Fair manager'+input('manager',current.manager)+'</label>','Assign manager',async fd=>{
        current.manager=fd.get('manager').trim()
        await persist(i,current)
        render('Manager assigned')
      })
      break
    }
    case 'access':{
      const member=data.team[i]
      modal(member.name,'<label>Access at '+fairs[fair]+select('role',['Volunteer','Map editor','No access'],member.role)+'</label>','Save access',async fd=>{
        member.role=fd.get('role')
        await save();render('Access updated')
      })
      break
    }
    case 'setup':{
      const space=data.spaces[i]
      modal(space.name,'<label>'+(i?'Booth activity':'Menu')+input('note',space.note)+'</label><label>Setup'+select('ready',['Pending','Ready'],space.ready?'Ready':'Pending')+'</label>','Save details',async fd=>{
        space.note=fd.get('note').trim()
        space.ready=fd.get('ready')==='Ready'
        await save();render('Details saved')
      })
    }
  }
})
window.addEventListener('storage',e=>{
  if(e.key!==key(fair)&&e.key!==tools?.key(fair)&&!(role===5&&fairs.some((_,i)=>e.key===key(i))))return
  const dialog=$('dialog[open]')
  if(!dialog)return render()
  if(dialog.querySelector(':scope > [role=alert]'))return
  dialog.insertAdjacentHTML('afterbegin','<p role="alert">Another tab changed this fair. Copy any drafts, then close to reload.</p>')
  dialog.querySelectorAll('button:not([data-do=close])').forEach(b=>b.disabled=true)
  dialog.querySelector('form').onsubmit=e=>e.preventDefault()
  dialog.onclose=()=>render()
})
render()
