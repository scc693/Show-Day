const key = 'showday.practice.035'
const seen = key + '.tour'
const read = () => {
  let data
  try { data = JSON.parse(localStorage.getItem(key) || '{}') }
  catch { return {} }
  if (!data || typeof data!=='object' || Array.isArray(data)) return {}
  if (data.place && !['1st','2nd','3rd','None'].includes(data.place)) return {}
  if (typeof data.saved==='string') data.saved=data.saved.replace(/[\u00a0\u202f]/g,' ')
  if (data.saved!=null && (typeof data.saved!=='string' || !/^[0-9: APM]+$/.test(data.saved))) return {}
  return data
}
let s = read(), choice = '', step = -1, page = 'Today'
const sections = ['Today','Schedule','Maps','Volunteers','Judges','Exhibitors','Exhibits','Vendors','Support']
const tour = [
  ['Today','Start with Today','The yellow card shows the next decision. Quilts needs a recorder at 10 AM. Open the slot to check coverage.'],
  ['Schedule','Fill the shift','Dana is trained and free. Sam overlaps by 30 minutes. Assign Dana here or enable self-assignment for the volunteer exercise.'],
  ['Maps','Find the table','Table 4 links to the Quilts session. A booth appears on this map once confirmed.'],
  ['Volunteers','Try Dana’s phone','Choose Volunteer view above. Check in Q-101, then record a placing and confirm the judge’s read-back.'],
  ['Exhibits','Review before release','Return to Admin view to review Q-101. Only the simulated secretary releases the result. The full practice desk keeps its own records.'],
  ['Support','Practice again','Replay this guide or reset the sample in Support. Your full desk records stay intact.']
]
const btn = (action,label,style='',extra='') => `<button class="${style}" data-do="${action}" ${extra}>${label}</button>`
const desk = '<a href="/?desk=1">Full practice desk ↗</a>'
const details = 'Sewing · Class 4 Quilts · D Paper Pieced · Lot 2 Lap'
const session = 'Jo Reed · Quilts · 10–11 AM · Hall A, table 4'
const person = () => s.assigned ? 'Dana Kline' : 'Open'
const check = (id,label,on) => `<label><input type="checkbox" id="${id}" ${on?'checked':''}> ${label}</label>`
function vendors(){
  return `<article><h2>Vendors</h2><p>9 of 12 confirmed · ${s.sent?7:6} arrived</p>${[['Invited',12],['Confirmed',9],['Arrived',s.sent?7:6]].map(([name,n])=>`<div><div class="row"><b>${name}</b>${n}</div><progress max="12" value="${n}"></progress></div>`).join('')}<small>A booth hold can precede confirmation.</small></article>`
}
function result(){
  return `<article><h2>Results · Quilts, class 4</h2>${s.sent?`<p>Q-101 · ${s.place} <span class="tag">${s.released?'Released':s.reviewed?'Reviewed':'Awaiting review'}</span></p><p>Jo Reed · Read-back confirmed by Dana Kline</p>${s.released?'<p>Exhibitor · Pat M. (sample)</p>':btn(s.reviewed?'release':'review',s.reviewed?'Release as secretary':'Mark reviewed')}`:`<p>${s.saved?'Q-101 · Checked in · Waiting for judge review':'No sample entries yet. Check in Q-101 in Volunteer view.'}</p>`}<small>Exhibitor names stay hidden until release.</small></article>`
}
function today(){
  const shifts = [['9:30 AM','Poultry judging · Barn C','Mika L.'],['10:00 AM','Quilts · Hall A, table 4',person()],['10:30 AM','Baked goods · Hall B','Sam T.'],['11:00 AM','Photography · Gallery','Open']]
  return `<div class="grid"><article class="gold"><h2>${s.sent?'11:05 AM · Quilts results '+(s.released?'released':s.reviewed?'reviewed':'ready for review'):'9:15 AM · Quilts '+(s.assigned?'is covered':'needs a recorder')}</h2>
  <p>Judge Jo Reed ${s.sent?'arrived':'is confirmed'} · Hall A, table 4 · 10–11 AM · Recorder · ${person()}</p>
  <div class="actions">${s.sent?btn('Exhibits','View results'):s.assigned?btn('Home','Volunteer view'):btn('Schedule','Assign volunteer')}${btn('Schedule','View slot','light')}</div></article>
  <div class="stats panel"><div><b>${s.assigned?2:3}</b>Open slots</div><div><b>${s.sent?19:18}</b>On site</div><div><b>9/12</b>Confirmed</div></div>
  ${s.sent?result():`<article><h2>Morning shifts</h2><table><thead><tr><th>Time</th><th>Class and location</th><th>Volunteer</th><th>Status</th></tr></thead><tbody>${shifts.map(([time,name,who],i)=>`<tr class="${i===1?'gold':''}"><td><b>${time}</b></td><td>${name}</td><td>${who}</td><td><span class="tag">${who==='Open'?i===1?'Needs recorder':'Open':'Covered'}</span></td></tr>`).join('')}</tbody></table></article>`}
  ${vendors()}</div>`
}
function schedule(){
  return `<div class="grid"><article><h2>Saturday · Morning sessions</h2><table><thead><tr><th>Hall</th><th>9 AM</th><th>10 AM</th><th>11 AM</th></tr></thead><tbody><tr><th>Hall A</th><td>Crafts · 2</td><td class="gold">Quilts · 4</td><td>Preserves · 5</td></tr><tr><th>Hall B</th><td>—</td><td colspan="2">10:30 · Baked goods · Sam T.</td></tr></tbody></table>
  <p>Sam T. can’t take this slot. Baked goods overlaps by 30 minutes.</p>${btn('Maps','View Hall A')}</article>
  <article><h2>Quilts · Table 4</h2><p>${session} · Confirmed</p><b>Recorder · ${person()}</b>
  ${s.assigned?btn('Home','Open Dana’s view'):`<p>Dana Kline · Trained · Free 10–11</p>${btn('assign','Assign Dana Kline')}${check('allow','Allow self-assignment',s.allow)}<small>Trained volunteers only</small>`}</article></div>`
}
function map(){
  return `<div class="grid"><article><h2>Hall A · Schematic</h2><div class="map"><span>Table 1</span><span>Table 2</span><span>Booth B2<br>Prairie Thread</span><b class="gold">Table 4<br>Quilts</b><span>Table 5</span><span>Table 6</span></div><p>↑ Entrance · Gate 2</p></article><article><h2>Session detail</h2><p>${session}</p><p>Recorder · ${person()}</p><p>Booth B2 · Prairie Thread confirmed</p>${page==='Maps'?btn('Schedule','Open schedule'):''}</article></div>`
}
function admin(){
  switch(page){
    case 'Today': return today()
    case 'Schedule': return schedule()
    case 'Maps': return map()
    case 'Volunteers': return `<article><h2>Dana Kline · Trained</h2><p>Quilts · ${s.assigned?'Assigned':'Available'} · 10–11 AM</p><p>Sam T. · Baked goods · 10:30 AM</p><p>Mika L. · Poultry · 9:30 AM</p>${btn('Schedule','Manage Quilts shift')}</article>`
    case 'Judges': return `<article><h2>Jo Reed · Confirmed</h2><p>${session}</p><p>Lee Park · Crafts · 1–2 PM · Hall A</p>${btn('Schedule','View Quilts slot')}</article>`
    case 'Exhibitors': return `<article><h2>${s.released?'Pat M. · Q-101':'Sample identity hidden until release'}</h2><p>Manage separate local exhibitors and tags in the full desk.</p>${desk}</article>`
    case 'Exhibits': return result()
    case 'Vendors': return vendors()+'<article>Booth B2 · Prairie Thread · Confirmed in Hall A</article>'
    case 'Support': return `<article><h2>Practice controls</h2><p>Assign Dana, switch to Volunteer view and check in Q-101. Save a draft, confirm it with Jo, then return to Today for secretary review.</p><div class="actions">${btn('tour','Replay tutorial')}${btn('reset','Reset sample','gold')}</div><p>Reset affects this walkthrough only. Use the full desk for local books, awards and backups.</p>${desk}</article>`
  }
}
function phone(){
  switch(page){
    case 'Home': return `<h1>Hi, Dana</h1>${btn('Check-in','<strong>Check-in</strong>Tag entries as they arrive','tile')}${btn('Judging','<strong>Judging</strong>Record a judge’s decision','tile light')}
      ${btn('Shifts',`<strong>${s.assigned?'Assigned to Dana':'Open shift'}</strong>${session}`,'tile gold')}
      ${s.crafts?'<article>Assigned · Lee Park · Crafts · 1–2 PM</article>':''}<div class="actions">${btn('Map','Map')}${btn('Help','Help','light')}</div>`
    case 'Help': return '<article><h2>Practice help</h2><p>Ask the admin to assign Dana or enable self-assignment in Schedule. Use Q-101 for Quilts. Confirm the section on the tag before saving.</p><p>Chat with Stuart is unavailable in practice.</p></article>'
    case 'Map': return map()
    case 'Shifts': return `<h2>Hall A · Choose a judge</h2>${!s.allow?'<p>Self-assignment is off. Ask the admin to assign you in Schedule.</p>':''}${[['jo','Jo Reed','Quilts · 10–11 AM · Table 4',s.assigned],['lee','Lee Park','Crafts · 1–2 PM',s.crafts]].map(([id,name,time,taken])=>btn(id,`<strong>${name}</strong>${time}${taken?' · Assigned to Dana':''}`,'tile light',`aria-pressed="${choice===id}" ${taken||!s.allow?'disabled':''}`)).join('')}${btn('claim','Claim slot','',choice?'':'disabled')}`
    case 'Check-in': return `<form id="entry" class="panel"><label>Type the exhibition tag<input id="tag" required pattern="[Qq]-101" placeholder="Q-101" title="Use sample tag Q-101" autocomplete="off"></label><p>Department · Sewing<br>Class · 4 Quilts</p><label>Section<select required><option value="">Check the tag</option><option>D Paper Pieced</option></select></label><p>Exhibit lot · Lot 2 Lap</p><div id="repeat" role="status"></div><button id="save">Save check-in</button></form>${btn('Help','Help','light')}`
    case 'Saved': return `<article class="mint"><h2>✓ Q-101 checked in</h2><p>${details}</p><p>Saved by Dana K. · ${s.saved}</p>${btn('Judging','Judging')}</article>`
    case 'Judging':
      if(!s.assigned)return '<p>Quilts requires an assigned recorder.</p>'+btn('Shifts','Choose a judge')
      if(!s.saved)return '<p>Check in Q-101 first.</p>'+btn('Check-in','Check-in')
      if(s.sent)return `<article class="mint">Q-101 · ${s.place} · ${s.released?'Released':'Submitted to secretary'}</article>`
      return `<article><h2>Q-101 · Sewing</h2><p>Jo Reed · Class 4 Quilts<br>Exhibitor hidden</p><p>Placing</p><div class="actions">${['1st','2nd','3rd','None'].map(v=>btn(v,v,'',`aria-pressed="${choice===v}"`)).join('')}</div>${btn('draft','Save draft','',choice?'':'disabled')}${s.place?`<p>Draft saved · ${s.place}</p>${btn('Review','Review with judge','gold',choice===s.place?'':'disabled')}`:''}</article>`
    case 'Review': return `<article><h2>Q-101 · ${s.place}</h2><p>Jo Reed · Sewing · Class 4 Quilts</p>${check('agree','Judge read-back confirmed',false)}${btn('send','Submit for review','','disabled')}${btn('Judging','Back to draft','light')}<p>Only the secretary releases awards.</p></article>`
  }
}
function render(){
  const mobile = !sections.includes(page)
  document.body.innerHTML = `<header><strong>Show-Day</strong><span>Benewah County Fair · Practice v0.3.5</span>${btn(mobile?'Today':'Home',mobile?'Admin view':'Volunteer view')}${mobile?'':btn('tour','Tour')}</header>
  ${mobile?`<main class="phone">${page==='Home'?'':btn('Home','← Dashboard','light')+'<h1>'+page+'</h1>'}${phone()}`:`<div class="shell"><nav>${sections.map(n=>btn(n,n,page===n?'active':'')).join('')}${desk}</nav><main><h1>${page}${['Schedule','Today'].includes(page)?' · Saturday, Show-Day':''}</h1>${admin()}`}
  <footer>Sample event · This browser only · Fictional records</footer></main>${mobile?'':'</div>'}`
  if(step>=0){
    const [,title,copy]=tour[step]
    const dialog=document.createElement('dialog')
    dialog.setAttribute('aria-label',title)
    dialog.innerHTML=`<small>SHOW-DAY GUIDE · ${step+1} / ${tour.length}</small><h2>${title}</h2><p>${copy}</p><div class="actions">${btn('finish','Skip','light')}${step?btn('back','Back','light'):''}${btn('next',step===tour.length-1?'Finish':'Next')}</div>`
    document.body.append(dialog)
    document.querySelector('main article').classList.add('focus')
    dialog.oncancel=finish
    dialog.showModal()
    if(innerWidth>900)dialog.style.margin='auto 5% 5% auto'
  }
}
function go(next){
  page=next
  choice=page==='Judging'?s.place||'':''
  render()
  window.scrollTo(0,0)
}
function finish(){
  localStorage.setItem(seen,'yes')
  step=-1
  go('Today')
}
function save(data,next=page){
  Object.assign(s,data)
  localStorage.setItem(key,JSON.stringify(s))
  go(next)
}
document.onchange=e=>{
  if(e.target.id==='allow')save({allow:e.target.checked})
  if(e.target.id==='agree')document.querySelector('[data-do=send]').disabled=!e.target.checked
}
document.oninput=e=>{
  if(e.target.id!=='tag')return
  const duplicate=s.saved && e.target.value.toUpperCase()==='Q-101'
  document.querySelector('#repeat').innerHTML=duplicate?`Q-101 is already checked in · ${s.saved} by Dana K. ${btn('Saved','Review existing entry')}`:''
  document.querySelector('#save').disabled=!!duplicate
}
document.onsubmit=e=>{
  e.preventDefault()
  if(e.target.id==='entry'&&!read().saved)save({saved:new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})},'Saved')
}
document.onclick=e=>{
  const action=e.target.closest('[data-do]')?.dataset.do
  if(!action)return
  e.preventDefault()
  switch(action){
    case 'tour':step=0;return go('Today')
    case 'finish':return finish()
    case 'back':case 'next':
      step+=action==='back'?-1:1
      return step===tour.length?finish():go(tour[step][0])
    case 'assign':return save({assigned:true},'Today')
    case 'jo':case 'lee':case '1st':case '2nd':case '3rd':case 'None':choice=action;return render()
    case 'claim':if(s.allow&&choice)save(choice==='jo'?{assigned:true}:{crafts:true},'Home');return
    case 'draft':return save({place:choice})
    case 'send':if(document.querySelector('#agree').checked)save({sent:true},'Judging');return
    case 'review':return save({reviewed:true})
    case 'release':if(s.reviewed)save({released:true});return
    case 'reset':if(confirm('Reset sample shifts, check-in and results?')){s={};save({},'Today')}return
    default:go(action)
  }
}
window.onstorage=e=>{if(e.key===key){s=read();go(sections.includes(page)?page:'Home')}}
if(!localStorage.getItem(seen))step=0
render()
