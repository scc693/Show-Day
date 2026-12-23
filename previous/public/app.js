import {reconcile} from './reports.js'
import {fields,choices,catalogFor,changesResult,label,value,check,scope} from './rules.js'
import {archive,csv,restore,maxBytes} from './backup.js'
import {local} from './local.js'

const $=id=>document.getElementById(id)
const el=(tag,text)=>{const x=document.createElement(tag);x.textContent=text;return x}
const shared=new URLSearchParams(location.search).has('shared')
const tell=text=>$('status').textContent=text
const note=text=>$('receipt').textContent=text
const notice=text=>$('notice').textContent=text
const form=document.querySelector('#check form')
let rows=[],revision=0,role='',busy=false,editing=null,active=null,view='check',pending=null
const countPeople=list=>new Set(list.map(r=>r.person)).size

async function remote(op) {
  const response=await fetch('/api/desk',{cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(20000),
    ...(op?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(op)}:{})})
  if(response.type==='opaqueredirect' || [401,403].includes(response.status))
    throw Object.assign(Error('Shared access ended. Sign in again.'),{denied:true})
  if(!response.headers.get('content-type')?.includes('application/json'))
    throw new Error('Shared desk unavailable. Sign in through Access or check the deployment.')
  const result=await response.json()
  check(response.ok,result.error||'Save failed. Refresh first.')
  if(role && role!==result.role)
    throw Object.assign(Error('Your role changed. Reopen the shared desk.'),{denied:true})
  return result
}
async function sync(op,done) {
  if(busy) return
  busy=true
  notice('')
  $('refresh').disabled=true
  document.querySelector('main').inert=true
  try {
    const state=await (shared?remote:local)(op?{...op,revision}:null)
    $('signin').hidden=true
    rows=state.rows
    revision=state.revision
    role=state.role
    $('location').textContent=(shared?'Shared · '+role:'Local · this browser only')+' · revision '+revision
    $('desk').hidden=$('reports').hidden=role==='judge'
    $('blind').hidden=role==='desk'
    $('backups').hidden=role!=='admin'
    $('reset').hidden=shared
    if(!op){
      forgetFile()
      clearEdit(true)
      mode(role==='judge'?'judge':'check')
    }
    render()
    done?.()
  } catch(e) {
    if(shared && e.denied){
      // Remove private forms, printed reports, saved file previews and dialog contents together.
      rows=[]
      role=''
      editing=pending=null
      stopCamera()
      $('personDialog').close()
      const signin=$('signin')
      signin.hidden=false
      document.querySelector('main').replaceChildren(el('p',e.message),signin)
      return
    }
    if(shared && !role) $('signin').hidden=false
    if(!role) $('location').textContent=shared?'Shared desk unavailable':'Local desk unavailable'
    notice(e.message)
    if($('personDialog').open) $('profileError').textContent=e.message
    if(view==='judge') note(e.message)
    else tell(e.message)
  } finally {
    document.querySelector('main').inert=false
    if($('refresh')) $('refresh').disabled=false
    busy=false
  }
}
$('refresh').onclick=()=>{
  if(!role || confirm('Reload saved records and discard unsaved form changes?')) sync()
}
function options(id,values,selected) {
  const input=$(id)
  input.replaceChildren(...values.map(v=>new Option(v,v)))
  if(values.includes(selected)) input.value=selected
}
function categories(row={}) {
  const d=$('division').value, book=catalogFor(d)
  options('group',Object.keys(book).filter(k=>!(k==='Youth' && d==='Adult' || k==='Photography' && d==='Youth')),row.group)
  classes(row)
}
function classes(row={}) {
  options('section',Object.keys(catalogFor($('division').value)[$('group').value]),row.section)
  lots(row)
}
function lots(row={}) {
  options('lot',catalogFor($('division').value)[$('group').value][$('section').value],row.lot)
}
$('division').onchange=()=>categories()
$('group').onchange=()=>classes()
$('section').onchange=()=>lots()
function link() {
  const linked=rows.filter(r=>r.person===$('person').value)
  $('linked').textContent=linked.length?'Linked tags · '+linked.map(r=>r.tag).join(', ')+' · Edit details from the list.':'New exhibitor'
  for(const id of ['fullname','address']){
    $(id).readOnly=!!linked.length
    if(linked.length) $(id).value=linked[0][id]
  }
}
$('person').oninput=()=>{
  $('fullname').value=$('address').value=''
  link()
}
function clearEdit(reset=false) {
  editing=null
  if(reset) {
    form.reset()
    if(shared) $('person').value=$('fullname').value=$('address').value=''
    categories()
  }
  $('entry').value=$('description').value=''
  $('heading').textContent='New exhibit'
  $('save').textContent='Check in exhibit'
  $('cancel').hidden=true
  const used=new Set(rows.map(r=>r.tag))
  let n=7002
  while(used.has(String(n).padStart(5,'0'))) n++
  $('tag').value=String(n).padStart(5,'0')
  link()
  tell('')
}
$('cancel').onclick=()=>clearEdit(true)
function correct(r) {
  editing=r.tag
  $('division').value=r.division
  categories(r)
  for(const id of fields) $(id).value=r[id]
  link()
  $('heading').textContent='Correct '+editing
  $('save').textContent='Save correction'
  $('cancel').hidden=false
  tell('')
  $('tag').focus()
}
form.onsubmit=e=>{
  e.preventDefault()
  const row=Object.fromEntries(fields.map(k=>[k,$(k).value.trim()]))
  const old=rows.find(r=>r.tag===editing)
  if(rows.some(r=>r.tag===row.tag && r!==old)) return tell('Tag already checked in.')
  const clear=changesResult(old,row)
  if(clear && role!=='admin') return tell('Ask an administrator to change a judged classification, tag or exhibitor.')
  if(clear && !confirm('Tag '+old.tag+' has a saved result ('+old.award+'). Save this correction, clear the result and return it to judging?')) return
  sync({action:'save',original:editing,row,clear},()=>{
    clearEdit()
    tell(row.tag+(old?' corrected.':' checked in.')+(clear?' Result cleared. Rejudge this entry.':''))
  })
}
function editPerson(r) {
  const linked=rows.filter(x=>x.person===r.person)
  $('personTitle').textContent='Exhibitor #'+r.person
  $('newName').value=r.fullname
  $('newAddress').value=r.address
  $('affected').textContent='Updates '+linked.length+' linked tag(s). Existing results stay in place.'
  $('profileError').textContent=''
  $('profile').onsubmit=e=>{
    e.preventDefault()
    sync({action:'person',person:r.person,fullname:$('newName').value.trim(),address:$('newAddress').value.trim()},()=>{
      $('personDialog').close()
      link()
      tell('Updated exhibitor #'+r.person+'.')
    })
  }
  $('personDialog').showModal()
}
$('dismiss').onclick=()=>$('personDialog').close()
function filtered() {
  const term=$('search').value.trim().toLowerCase(),dep=$('filter').value, status=$('result').value
  return rows.filter(r=>(dep==='All departments'||dep===r.group) &&
    [r.tag,r.entry,r.person,r.fullname,r.description,r.lot,r.section].join(' ').toLowerCase().includes(term) &&
    (status==='All results'||(status==='Judged' && r.award)||(status==='Unjudged' && !r.award)||
      (status==='No award' && r.award==='No award')||(status==='Winners' && r.award && r.award!=='No award')))
}
function render() {
  if(role==='judge'){
    $('entries').replaceChildren()
    $('tables').replaceChildren()
    $('reconciliation').replaceChildren()
    return
  }
  options('filter',['All departments',...new Set(rows.map(r=>r.group).sort())],$('filter').value)
  const list=filtered()
  $('count').textContent=rows.length
  $('summary').textContent=list.length+' shown · '+countPeople(list)+' exhibitors · '+list.filter(r=>!r.award).length+' unjudged'
  $('empty').hidden=!!rows.length
  $('export').disabled=!list.length
  $('reset').disabled=$('zip').disabled=$('csv').disabled=!rows.length
  $('restore').disabled=!pending||!!rows.length
  $('entries').replaceChildren(...list.map(r=>{
    const item=el('article',''),info=el('div','')
    const result=el('b',label(r))
    if(!r.award) result.className='pending'
    info.append(el('strong',r.tag+' · #'+r.person+' '+r.fullname),r.entry,
      el('span',[r.division,r.group,r.section,r.lot].join(' / ')),result)
    const edit=el('button','Correct'),person=el('button','Edit exhibitor')
    edit.onclick=()=>correct(r)
    person.onclick=()=>editPerson(r)
    item.append(info,edit,person)
    return item
  }))
}
$('search').oninput=$('filter').onchange=$('result').onchange=render
$('reset').onclick=()=>{
  if(!shared && confirm('Clear all local practice entries and results? Keep a backup first.'))
    sync({action:'reset'},()=>{clearEdit(true);clearFilters();forgetFile()})
}
function clearFilters() {
  $('search').value=''
  $('result').selectedIndex=$('filter').selectedIndex=0
  render()
}
function reports() {
  const list=filtered().sort((a,b)=>scope(a).localeCompare(scope(b),'en',{numeric:true})||a.tag.localeCompare(b.tag))
  $('range').textContent=['Benewah County Fair · 2026 practice',$('filter').value,$('result').value,$('search').value].filter(Boolean).join(' · ')
  const pendingCount=list.filter(r=>!r.award).length
  const paid=list.reduce((sum,r)=>sum+value(r),0)
  $('totals').textContent=list.length+' entries · '+(list.length-pendingCount)+' judged · '+pendingCount+' unjudged · $'+paid+' potential premiums before eligibility review. Legacy samples excluded from dollars.'
  $('print').disabled=$('awardcsv').disabled=$('personcsv').disabled=$('classcsv').disabled=!list.length
  const {classes,people}=reconcile(list)
  const overview=el('table','')
  const headRow=overview.createTHead().insertRow()
  for(const h of ['Class','Open tags','1st / Blue','2nd / Red','3rd / White','No award']) headRow.append(el('th',h))
  const bodyRows=overview.createTBody()
  for(const c of classes){
    const tr=bodyRows.insertRow()
    for(const v of [[c.division,c.group,c.section].join(' · '),c.unjudged,c.top,c.middle,c.third,c.noAward])
      tr.insertCell().textContent=v
  }
  $('reconciliation').replaceChildren(overview)
  $('personcsv').onclick=()=>download('show-day-exhibitors.csv',csv(people,Object.keys(people[0])))
  $('classcsv').onclick=()=>download('show-day-classes.csv',csv(classes,Object.keys(classes[0])))
  const tables=$('tables')
  tables.replaceChildren()
  let current,body
  for(const r of list){
    if(current!==scope(r)){
      current=scope(r)
      const table=el('table','')
      const head=table.createTHead().insertRow()
      for(const h of ['Tag','Exhibitor','Lot','Entry','Result','Est.']) head.append(el('th',h))
      body=table.createTBody()
      tables.append(el('h3',[r.division,r.group,r.section].join(' · ')),table)
    }
    const tr=body.insertRow()
    for(const v of [r.tag,'#'+r.person+' '+r.fullname,r.lot,r.entry,label(r),'$'+value(r)]) tr.insertCell().textContent=v
  }
}
$('print').onclick=()=>window.print()
function download(name,data) {
  const a=el('a','')
  a.href=URL.createObjectURL(new Blob([data],{type:name.endsWith('.zip')?'application/zip':'text/csv;charset=utf-8'}))
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
const columns=fields.filter(k=>!['fullname','address'].includes(k))
$('export').onclick=()=>download('show-day-report.csv',csv(filtered(),[...columns,'award']))
$('awardcsv').onclick=()=>download('show-day-results.csv',csv(filtered().map(r=>({...r,result:label(r),potentialUSD:value(r)})),[...columns,'result','potentialUSD']))
function backup(zip) {
  if(!confirm('Save all '+rows.length+' entries including names and addresses to this device?')) return
  const data=csv(rows), name='show-day-v03-'+(shared?'shared':'local')+'-r'+revision
  download(name+(zip?'.zip':'.csv'),zip?archive(new TextEncoder().encode(data)):data)
}
$('csv').onclick=()=>backup(false)
$('zip').onclick=()=>backup(true)
function forgetFile() {
  pending=null
  $('file').value=''
  $('preview').textContent=''
  $('restore').disabled=true
}
$('file').onchange=async()=>{
  const file=$('file').files[0]
  pending=null
  $('restore').disabled=true
  if(!file) return forgetFile()
  try {
    check(file.size<=maxBytes,'Choose a backup under 6 MiB.')
    const bytes=new Uint8Array(await file.arrayBuffer())
    if(file!==$('file').files[0]) return
    pending=restore(bytes,/\.zip$/i.test(file.name))
    $('preview').textContent=pending.length+' entries · '+countPeople(pending)+' exhibitors · '+pending.filter(r=>r.award).length+' results.'+(rows.length?' Restore needs an empty desk.':' Ready to restore.')
    $('restore').disabled=!!rows.length
  } catch(e){$('preview').textContent=e.message}
}
$('restore').onclick=()=>{
  if(pending && !rows.length && confirm('Restore '+pending.length+' entries into this '+(shared?'shared':'local')+' desk?'))
    sync({action:'restore',rows:pending},()=>{forgetFile();clearFilters();clearEdit(true);notice('Restored '+rows.length+' entries.')})
}
function hide() {
  active=null
  $('exhibit').hidden=true
  note('')
}
function mode(next) {
  stopCamera()
  hide()
  view=next
  $('number').value=''
  $('title').textContent={check:'Exhibit check-in',judge:'Judging',book:'Books & awards'}[next]
  for(const [id,tab] of Object.entries({check:'desk',judge:'blind',book:'reports'})){
    $(id).hidden=id!==view
    $(tab).setAttribute('aria-pressed',id===view)
  }
  if(view==='book') reports()
}
$('desk').onclick=$('back').onclick=()=>mode('check')
$('blind').onclick=()=>mode('judge')
$('reports').onclick=()=>mode('book')
$('number').oninput=hide
function findTag(id) {
  hide()
  const r=rows.find(x=>x.tag===id)
  if(!r) return note('Tag '+id+' has not been checked in. Refresh for other desks.')
  stopCamera()
  active=id
  $('number').value=id
  $('exhibit').hidden=false
  $('code').textContent='Tag '+id
  $('details').textContent=[r.division,r.group,r.section,r.lot,r.entry,r.description].join(' · ')
  $('awards').replaceChildren(...[...choices(r.division),'Clear'].map(choice=>{
    const b=el('button',choice)
    b.setAttribute('aria-pressed',r.award===choice)
    b.onclick=()=>{
      const award=choice==='Clear'?'':choice
      note('Saving…')
      sync({action:'award',original:id,award},()=>{
        if(active===id){
          findTag(id)
          note((shared?'Saved to shared desk':'Saved on this device')+' · '+(award||'Cleared'))
        }
      })
    }
    return b
  }))
}
$('lookup').onsubmit=e=>{e.preventDefault();findTag($('number').value)}
// Keep the image on-device. Compare isolated digits with rendered type samples.
function recognize(event){
  const {pixels,w,h}=event.data
  function split(data,width,height){
    const lum=new Uint8Array(width*height)
    let low=255,high=0
    for(let i=0;i<lum.length;i++){
      const v=lum[i]=(data[i*4]+data[i*4+1]+data[i*4+2])/3
      low=Math.min(low,v)
      high=Math.max(high,v)
    }
    if(high-low<50)return []
    const dark=(x,y)=>lum[y*width+x]<(low+high)/2
    const glyphs=[]
    let left=-1,top=height,bottom=0
    for(let x=0;x<=width;x++){
      let count=0,min=height,max=0
      if(x<width)for(let y=0;y<height;y++)if(dark(x,y)){
        count++
        min=Math.min(y,min)
        max=y
      }
      if(count>=2){
        if(left<0)left=x
        top=Math.min(top,min)
        bottom=Math.max(bottom,max)
      }else if(left>=0){
        const dy=bottom-top+1,dx=x-left
        if(dy>height*.22 && dx>=2){
          const bits=[]
          for(let j=0;j<28;j++)for(let i=0;i<18;i++)
            bits.push(dark(left+Math.floor((i+.5)*dx/18),top+Math.floor((j+.5)*dy/28)))
          glyphs.push(bits)
        }
        top=height;bottom=0;left=-1
      }
    }
    return glyphs
  }
  const input=split(pixels,w,h)
  if(input.length!==5)return postMessage('')
  const ctx=new OffscreenCanvas(100,100).getContext('2d')
  const templates=[]
  for(const font of ['monospace','sans-serif','serif'])for(const weight of ['normal','bold']){
    for(let n=0;n<10;n++){
      ctx.fillStyle='white'
      ctx.fillRect(0,0,100,100)
      ctx.font=weight+' 76px '+font
      ctx.fillStyle='black'
      ctx.fillText(String(n),12,80)
      const [bits]=split(ctx.getImageData(0,0,100,100).data,100,100)
      if(bits)templates.push({n,bits})
    }
  }
  let result=''
  for(const glyph of input){
    const scores=templates.map(({n,bits})=>({n,error:bits.reduce((s,v,i)=>s+(v!==glyph[i]),0)})).sort((a,b)=>a.error-b.error)
    const best=scores[0]
    if(!best||best.error>110||scores.find(x=>x.n!==best.n).error-best.error<9)return postMessage('')
    result+=best.n
  }
  postMessage(result)
}
const video=document.querySelector('video')
let reader,session=0
function stopCamera(){
  session++
  reader?.terminate()
  video.srcObject?.getTracks().forEach(track=>track.stop())
  video.srcObject=null
  if(!$('scanner'))return
  $('scanner').hidden=true
  $('start').disabled=false
  $('grab').disabled=false
}
$('stop').onclick=()=>{stopCamera();note('')}
window.addEventListener('pagehide',stopCamera)
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCamera()})
$('start').onclick=async()=>{
  hide()
  $('start').disabled=true
  const current=++session
  try{
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
    if(current!==session)return stream.getTracks().forEach(t=>t.stop())
    video.srcObject=stream
    $('scanner').hidden=false
    await video.play()
  }catch{
    if(current===session){stopCamera();note('Camera unavailable. Type the tag number.')}
  }
}
$('grab').onclick=()=>{
  hide()
  note('Reading…')
  $('grab').disabled=true
  const retry=()=>{
    reader?.terminate()
    $('grab').disabled=false
    note('Could not read five digits. Try again or type the number.')
  }
  try{
    const canvas=document.createElement('canvas')
    const w=canvas.width=Math.floor(video.videoWidth*.6)
    const h=canvas.height=Math.floor(video.videoHeight*.24)
    const ctx=canvas.getContext('2d')
    ctx.drawImage(video,video.videoWidth*.2,video.videoHeight*.38,w,h,0,0,w,h)
    const pixels=ctx.getImageData(0,0,w,h).data
    const url=URL.createObjectURL(new Blob(['onmessage='+recognize.toString()],{type:'text/javascript'}))
    reader=new Worker(url)
    URL.revokeObjectURL(url)
    reader.onerror=retry
    reader.onmessage=e=>{
      if(!e.data)return retry()
      $('number').value=e.data
      reader.terminate()
      $('grab').disabled=false
      findTag(e.data)
    }
    reader.postMessage({pixels,w,h},[pixels.buffer])
  }catch{retry()}
}

sync()
