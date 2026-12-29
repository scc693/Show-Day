import {catalog,roles,admin,can,expand,keys,requireThat as check} from './catalog.ts'
import type {Member,Module,Role} from './catalog.ts'
import {instant,dateOK,wallTime} from './time.ts'

type Fields=Record<string,string>
type DocumentFile={name:string,base64:string}
export type Brand={name:string,accent:string,editionLabel:string}
export type Row={id:string,module:Module,edition:string|null,status:string,data:Fields,file?:DocumentFile,from?:number,to?:number}
type Change=
  | {type:'schedule',start:number,end:number}
  | {type:'brand',brand:Brand}
  | {type:'configure',enabled:Module[]}
  | {type:'edition',name:string}
  | {type:'access',account:string,role:Role|'Remove',modules:Module[]}
  | {type:'add',module:Module,fields:Fields,file?:DocumentFile}
  | {type:'step'|'cancel'|'adjust'|'judge'|'correct'|'count'|'replace'|'return',id:string,value?:string}
  | {type:'scan',code:string}
  | {type:'handoff',target:'cloud'|'site',checkpoint:number}
export type Command={fair:string,generation:string,operation:string,revision:number,epoch:number,change:Change}
export type Receipt={operation:string,revision:number,account:string,action:string,target:string,at:number,epoch:number}
export type Fair={
  window?:{start:number,end:number},version:2,id:string,name:string,brand?:Brand,zone:string,enabled:Module[],members:Member[],
  editions:{id:string,name:string}[],edition:string,rows:Row[],revision:number,
  generation:string,authority:'cloud'|'site',epoch:number,audit:Receipt[],
  decisions:{id:string,award:string,by:string,at:number}[]
}
export type Context={account:string,host:'cloud'|'site',now:number}
export const uid=()=>crypto.randomUUID()
const clean=(s:string)=>{
  check(typeof s==='string'&&s.trim()&&s.length<=220&&!/[\x00-\x1f\x7f]/.test(s),'Enter a single line of 1–220 characters.')
  return s.trim()
}
export function provision(name:string,zone:string,edition:string,owner:string,enabled:Module[]):Fair {
  check(typeof zone==='string'&&zone.length>0&&owner!==':visitor','Invalid organization settings')
  wallTime(Date.now(),zone)
  const id=uid()
  return {version:2,id:uid(),name:clean(name),zone,enabled:expand(enabled),
    members:[{account:clean(owner),role:'Owner',modules:[]}],editions:[{id,name:clean(edition)}],
    edition:id,rows:[],revision:0,generation:uid(),authority:'cloud',epoch:1,audit:[],decisions:[]}
}
export function member(s:Fair,account:string){
  const m=s.members.find(m=>m.account===account)
  check(m,'Access denied')
  return m
}
export function current(s:Fair,r:Row){return !r.edition||r.edition===s.edition}
export function rows(s:Fair,key:Module){return s.rows.filter(r=>r.module===key&&current(s,r))}
function get(s:Fair,id:string,key?:Module){
  const r=s.rows.find(x=>x.id===id&&current(s,x)&&(!key||x.module===key))
  check(r,'Record unavailable')
  return r
}
export function visible(s:Fair,m:Member,r:Row){
  if(!can(m,r.module)||!s.enabled.includes(r.module))return false
  if(m.role==='Judge')return get(s,r.data.category,'classes').data.judge===m.account&&['Checked in','Submitted'].includes(r.status)
  if(m.role==='Volunteer')return get(s,r.data.volunteer,'volunteers').data.contact===m.account
  if(m.role==='Concession operator')return standFor(s,r).data.operator===m.account
  return true
}
export function view(s:Fair,account:string,key:Module,offset=0,limit=100){
  const m=member(s,account)
  check(keys.includes(key)&&can(m,key)&&s.enabled.includes(key),'Access denied')
  check(Number.isSafeInteger(offset)&&offset>=0&&Number.isSafeInteger(limit)&&limit>0&&limit<=250,'Invalid page')
  const page:Row[]=[]
  for(const row of s.rows){
    if(row.module!==key||!current(s,row)||!visible(s,m,row))continue
    if(offset>0){offset--;continue}
    page.push(row)
    if(page.length===limit)break
  }
  return page.map(r=>{
    if(m.role==='Judge')return {...r,data:{tag:r.data.tag,table:r.data.table,award:r.data.award||''}}
    if(m.role==='Gate attendant')return {...r,data:{code:r.data.code,kind:r.data.kind,remaining:r.data.remaining}}
    return structuredClone(r)
  })
}
function standFor(s:Fair,r:Row){
  if(r.module==='stands')return r
  const p=r.module==='products'?r:get(s,r.data.product,'products')
  return get(s,p.data.stand,'stands')
}
function integer(v:string,min=0,max=999999999){
  check(/^\d{1,9}$/.test(v)&&Number(v)>=min&&Number(v)<=max,'Check whole number range.')
  return Number(v)
}
export function cents(v:string){
  check(/^\d{1,7}(\.\d{1,2})?$/.test(v),'Enter a nonnegative amount with up to two decimal places.')
  return Math.round(Number(v)*100)
}
function drawerCents(value:string){
  check(/^\d{1,14}(\.\d{1,2})?$/.test(value),'Invalid drawer amount.')
  const [whole,fraction='']=value.split('.')
  const total=Number(whole+fraction.padEnd(2,'0'))
  check(Number.isSafeInteger(total),'Drawer total too large.')
  return total
}
function validate(s:Fair,key:Module,fields:Fields){
  const data:Fields={}
  for(const [field,kind] of Object.entries(catalog[key].fields)){
    const v=data[field]=clean(fields[field])
    if(kind.startsWith('@')){
      const ref=get(s,v,kind.slice(1) as Module)
      check(!['Archived','Reconciled','Counted'].includes(ref.status),'Inactive reference')
    }else if(kind.includes('|'))check(kind.split('|').includes(v),'Invalid option')
    else if(kind==='date')check(dateOK(v),'Invalid date')
    else if(kind==='money')cents(v)
    else if(kind==='integer'||kind==='positive')integer(v,kind==='positive'?1:0)
    else if(kind==='percent')integer(v,0,100)
    else if(kind==='minutes')integer(v,0,1440)
  }
  return data
}
function unique(s:Fair,key:Module,field:string,v:string,id=''){
  check(!rows(s,key).some(r=>r.id!==id&&r.data[field].toLowerCase()===v.toLowerCase()),'Identifier already in use.')
}
const busy=(r:Row)=>!['Requested','Cancelled','Complete','Checked out','Reopened'].includes(r.status)
function schedule(s:Fair,r:Row){
  const d=r.data
  r.from=instant(d.start,s.zone)-Number(d.setup||0)*60000
  r.to=instant(d.end,s.zone)+Number(d.cleanup||0)*60000
  check(d.start<d.end&&r.from<r.to,'End must follow start.')
  if(d.facility){
    const facility=get(s,d.facility,'facilities')
    check(facility.status==='Active','Facility is archived.')
    if(r.module==='camps')check(facility.data.kind==='Campsite','Choose a campsite.')
  }
  if(!busy(r))return
  const conflict=s.rows.some(x=>x.id!==r.id&&busy(x)&&x.from!==undefined&&x.to!==undefined&&
    (d.facility?x.data.facility===d.facility:x.data.volunteer===d.volunteer)&&x.from<r.to!&&r.from!<x.to)
  check(!conflict,'Already booked, including setup, closures or hidden commitments.')
}
function add(s:Fair,key:Module,fields:Fields,op:string,who:Member){
  const data=validate(s,key,fields)
  const spec=catalog[key]
  const r:Row={id:op,module:key,edition:spec.seasonal?s.edition:null,status:spec.stages[0],data}
  const uniqueField:Partial<Record<Module,string>>={facilities:'name',fleet:'name',exhibitors:'number',tickets:'code',parking:'code',exhibits:'tag'}
  const field=uniqueField[key]
  if(key==='tickets')data.code=data.code.toUpperCase()
  if(field)unique(s,key,field,data[field])
  if(key==='projects'&&data.dependency.toLowerCase()!=='none'){
    const task=rows(s,'projects').find(x=>x.data.name===data.dependency)
    check(task,'Enter an existing prerequisite task or none.')
    data.dependsOn=task.id
  }
  if(key==='projects')unique(s,key,'name',data.name)
  if(key==='exhibits')check(/^\d{5}$/.test(data.tag),'Use a five-digit tag.')
  if(key==='tickets'){
    check(/^[A-Z0-9.-]{1,24}$/.test(data.code),'Use 1–24 uppercase letters, digits, dots or hyphens.')
    check(data.validFrom<=data.validTo,'Invalid validity period.')
    check(data.method!=='Complimentary'||!cents(data.price),'Complimentary passes must be free.')
    data.remaining=data.uses
  }
  if(key==='parking')check(get(s,data.lot).data.kind==='Parking lot','Select a parking lot.')
  if(key==='vendors')check(get(s,data.booth).data.kind==='Booth','Select a booth.')
  if(key==='fuel'){
    const vehicle=get(s,data.vehicle)
    check(+data.miles>=+vehicle.data.miles,'Odometer cannot decrease.')
    vehicle.data.miles=data.miles
  }
  if(key==='sales'){
    const product=get(s,data.product)
    const stand=standFor(s,r)
    check(stand.status==='Open'&&visible(s,who,r),'Stand unavailable')
    check(+data.quantity<=+product.data.quantity,'Insufficient stock')
    const amount=cents(product.data.price)*Number(data.quantity)
    check(amount<=999999999,'Sale total too large.')
    if(data.method==='Cash')check(Number.isSafeInteger(expectedCash(s,stand)+amount),'Drawer total too large.')
    product.data.quantity=String(+product.data.quantity-Number(data.quantity))
    data.amount=(amount/100).toFixed(2)
  }
  if(data.start)schedule(s,r)
  s.rows.push(r)
  if(key==='events'){
    const count=integer(data.repeat,1,52)
    for(let i=1;i<count;i++){
      const shift=(v:string)=>new Date(Date.parse(v+'Z')+i*604800000).toISOString().slice(0,16)
      add(s,key,{...data,start:shift(data.start),end:shift(data.end),repeat:'1'},op+'-'+i,who)
    }
  }
  return r.id
}
export function expectedCash(s:Fair,stand:Row){
  return rows(s,'sales').filter(r=>r.status==='Sold'&&r.data.method==='Cash'&&standFor(s,r).id===stand.id)
    .reduce((n,r)=>n+cents(r.data.amount),cents(stand.data.opening))
}
export function awards(s:Fair,r:Row){
  return get(s,r.data.category,'classes').data.division==='Adult'?['First','Second','Third','No award']:['Blue','Red','White']
}
export function canAdd(m:Member,key:Module){
  return can(m,key)&&!['Volunteer','Judge','Gate attendant'].includes(m.role)&&
    (m.role!=='Concession operator'||key==='sales')
}
// Role and lifecycle eligibility. References, quantities and conflicts are checked at commit.
export function actionsFor(m:Member,r:Row){
  const key=r.module,flow=catalog[key].stages
  const actions:Record<string,string>={}
  if(!can(m,key)||!flow.includes(r.status)||m.role==='Gate attendant')return actions
  const next=flow[flow.indexOf(r.status)+1]
  if(r.file)actions.file='Download attachment'
  if(key==='exhibits'){
    if(r.status==='Checked in')actions.judge='Record decision'
    if(admin(m)&&['Submitted','Released'].includes(r.status))actions.return='Return for judging'
    if(admin(m)&&r.status!=='Released')actions.correct='Correct placement'
  }
  if(key==='tickets'&&r.status==='Issued'){
    actions.pass='Print pass'
    actions.replace='Replace pass'
  }
  if(key==='stands'&&r.status==='Open')actions.count='Count drawer'
  if(['products','inventory'].includes(key)&&r.status==='Active'&&m.role!=='Concession operator')
    actions.adjust='Adjust stock'
  if(next&&key!=='tickets'&&next!=='Submitted'&&next!=='Counted'&&m.role!=='Judge'&&
    (m.role!=='Concession operator'||key==='sales')&&
    (next!=='Released'||admin(m))&&(next!=='Reconciled'||admin(m)||m.role==='Department manager'))
    actions.step=next==='Voided'?'Void sale':next
  if(next&&['rentals','events','camps','tickets','shifts','parking'].includes(key)&&m.role!=='Volunteer')
    actions.cancel=key==='tickets'?'Void pass':'Cancel'
  return actions
}
function update(s:Fair,r:Row,c:Extract<Change,{id:string}>,m:Member,now:number,operation:string){
  check(visible(s,m,r),'Access denied')
  const key=r.module,d=r.data,v=c.value||''
  check(Object.hasOwn(actionsFor(m,r),c.type),'Action unavailable or access denied.')
  const flow=catalog[key].stages
  const next=flow[flow.indexOf(r.status)+1]
  if(c.type==='cancel'){
    r.status='Cancelled'
    return
  }
  if(c.type==='adjust'){
    if(key==='products')check(standFor(s,r).status==='Open','Stand closed.')
    check(/^-?\d{1,9}$/.test(v),'Enter a signed stock change.')
    d.quantity=String(integer(String(+d.quantity+Number(v))))
    return
  }
  if(c.type==='replace'){
    const code=v.trim().toUpperCase()
    check(/^[A-Z0-9.-]{1,24}$/.test(code),'Invalid replacement pass code.')
    unique(s,key,'code',code)
    const replacement={...r,id:operation,data:{...d,code,replaces:r.id}}
    r.status='Replaced'
    s.rows.push(replacement)
    return
  }
  if(c.type==='correct'){
    d.table=clean(v)
    return
  }
  if(c.type==='judge'){
    check(awards(s,r).includes(v),'Invalid judging decision.')
    if(['First','Second','Third'].includes(v))check(!rows(s,key).some(x=>x.data.category===d.category&&x.data.award===v),'Place already awarded.')
    d.award=v
    s.decisions.push({id:r.id,award:v,by:m.account,at:now})
    r.status='Submitted'
    return
  }
  if(c.type==='return'){
    s.decisions.push({id:r.id,award:'Returned',by:m.account,at:now})
    delete d.award
    r.status='Checked in'
    return
  }
  if(c.type==='count'){
    d.variance=((drawerCents(v)-expectedCash(s,r))/100).toFixed(2)
    d.counted=v
    r.status='Counted'
    return
  }
  check(c.type==='step'&&next,'Invalid status change.')
  if(key==='projects'&&d.dependsOn)check(get(s,d.dependsOn,'projects').status==='Complete','Complete the prerequisite first.')
  if(key==='sales'){
    check(standFor(s,r).status==='Open','Shift closed.')
    const p=get(s,d.product)
    p.data.quantity=String(integer(String(+p.data.quantity+ +d.quantity)))
  }
  if(key==='parking'&&next==='Parked'){
    const lot=get(s,d.lot)
    check(lot.status==='Active'&&rows(s,key).filter(x=>x.data.lot===lot.id&&x.status==='Parked').length<+lot.data.capacity,'Lot full or closed.')
  }
  if(key==='vendors'&&next==='Approved')check(!rows(s,key).some(x=>x.data.booth===d.booth&&['Approved','Checked in'].includes(x.status)),'Booth already allocated.')
  if(key==='shifts'){
    if(next==='Checked in')d.arrived=String(now)
    else d.hours=((now-Number(d.arrived))/3600000).toFixed(2)
  }
  if(key==='facilities')check(!s.rows.some(x=>current(s,x)&&busy(x)&&[x.data.facility,x.data.lot,x.data.booth].includes(r.id)&&!['Departed','Cancelled'].includes(x.status)),'Active commitments remain.')
  r.status=next
  if(key==='rentals'){
    if(next==='Agreement')d.agreement=clean(v)
    schedule(s,r)
  }
}
export function command(s:Fair,change:Change):Command {
  return {fair:s.id,generation:s.generation,operation:uid(),revision:s.revision,epoch:s.epoch,change}
}
export function apply(before:Fair,ctx:Context,cmd:Command):Fair {
  check(cmd.fair===before.id&&cmd.generation===before.generation,'Wrong fair or database generation.')
  check(before.authority===ctx.host&&cmd.epoch===before.epoch,'Writer is fenced.')
  check(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(cmd.operation),'Invalid operation.')
  check(before.revision===cmd.revision,'Stale revision. Refresh and review your draft.')
  check(!before.audit.some(x=>x.operation===cmd.operation),'Already committed. Check receipt.')
  const c=cmd.change
  // Gate scans touch one pass and append one receipt. Keep unmodified rows shared.
  const s=c.type==='scan'?{...before,rows:before.rows.slice(),audit:before.audit.slice()}:structuredClone(before)
  check(['schedule','brand','configure','access','edition','handoff','add','scan','step','cancel','correct','replace','count','return','judge','adjust'].includes(c.type),'Unknown operation')
  const visitor=ctx.account===':visitor'
  const m:Member=visitor?{account:ctx.account,role:'Staff',modules:['rentals']}:member(s,ctx.account)
  if(visitor)check(c.type==='add'&&c.module==='rentals'&&get(s,c.fields.facility,'facilities').data.published==='Published','Public requests only.')
  let target=s.id
  switch(c.type){
    case 'schedule':
      check(m.role==='Owner'&&ctx.host==='cloud','Owner in cloud mode required.')
      check(Number.isSafeInteger(c.start)&&Number.isSafeInteger(c.end)&&c.start<c.end&&
        Math.max(Math.abs(c.start),Math.abs(c.end))<=8640000000000000,'End must follow start.')
      s.window={start:c.start,end:c.end}
      break
    case 'brand':{
      check(admin(m)&&/^#[0-9a-f]{6}$/i.test(c.brand.accent),'Invalid branding or access denied.')
      s.name=clean(c.brand.name)
      s.brand={name:s.name,accent:c.brand.accent,editionLabel:clean(c.brand.editionLabel)}
      break
    }
    case 'configure':
      check(admin(m),'Access denied')
      s.enabled=expand(c.enabled)
      break
    case 'access':{
      const account=clean(c.account)
      check(admin(m)&&account!==':visitor'&&c.role!=='Owner'&&!s.members.some(x=>x.account===account&&x.role==='Owner'),'Owner protected.')
      check(c.role==='Remove'||roles.includes(c.role),'Unknown role')
      check(c.modules.every(k=>keys.includes(k)),'Unknown module')
      s.members=s.members.filter(x=>x.account!==account)
      if(c.role!=='Remove')s.members.push({account,role:c.role,modules:c.modules})
      target=account
      break
    }
    case 'edition':{
      const name=clean(c.name)
      check(admin(m)&&!s.editions.some(x=>x.name===name),'Choose a new edition.')
      check(!rows(s,'stands').some(x=>x.status!=='Reconciled')&&!rows(s,'parking').some(x=>x.status==='Parked'),'Close shifts and empty parking first.')
      s.edition=target=cmd.operation
      s.editions.push({id:target,name})
      break
    }
    case 'handoff':
      check(m.role==='Owner'&&c.checkpoint===s.revision&&c.target===(ctx.host==='cloud'?'site':'cloud'),'Invalid handoff.')
      if(c.target==='cloud')delete s.window
      s.authority=c.target
      s.epoch++
      target=c.target
      break
    case 'add':
      check(s.enabled.includes(c.module)&&can(m,c.module),'Module unavailable')
      check(canAdd(m,c.module),'Access denied')
      check(!c.file||c.module==='documents','Only documents can have attachments.')
      target=add(s,c.module,c.fields,cmd.operation,m)
      if(c.file){
        const {base64,name}=c.file
        check(typeof base64==='string'&&base64.length<=1400000&&base64.length>0&&
          /^[a-zA-Z0-9+/]+=*$/.test(base64)&&atob(base64).length<=1048576,'Choose a document up to 1 MiB.')
        check(/^[a-zA-Z0-9_. -]+\.(pdf|txt|png|jpg)$/i.test(name),'Use a simple PDF, TXT, PNG or JPG filename.')
        get(s,target).file={name:clean(name),base64}
      }
      break
    case 'scan':{
      check(s.enabled.includes('tickets')&&can(m,'tickets'),'Access denied')
      const code=c.code.trim().toUpperCase()
      const index=s.rows.findIndex(r=>r.module==='tickets'&&r.edition===s.edition&&r.id.toUpperCase()===code)
      check(index>=0,'Pass unavailable, expired or already used.')
      const pass=s.rows[index]=structuredClone(s.rows[index])
      const date=wallTime(ctx.now,s.zone).slice(0,10)
      check(pass&&pass.status==='Issued'&&+pass.data.remaining>0&&date>=pass.data.validFrom&&date<=pass.data.validTo,'Pass unavailable, expired or already used.')
      if(Number(pass.data.remaining)===1)pass.status='Used'
      pass.data.remaining=String(Number(pass.data.remaining)-1)
      target=pass.id
      break
    }
    default:
      target=c.id
      update(s,get(s,target),c,m,ctx.now,cmd.operation)
  }
  s.audit.push({operation:cmd.operation,revision:++s.revision,account:ctx.account,action:c.type,target,at:ctx.now,epoch:cmd.epoch})
  return s
}
export function portal(s:Fair,now=Date.now()){
  const places=s.enabled.includes('facilities')?rows(s,'facilities').filter(r=>r.status==='Active'&&r.data.published==='Published')
    .map(({id,data:{name,kind,x,y,details}})=>({id,name,kind,x,y,details,closed:rows(s,'closures').some(r=>r.data.facility===id&&r.status==='Closed'&&r.from!<=now&&now<r.to!)})):[]
  const events=s.enabled.includes('events')?rows(s,'events').filter(r=>r.status==='Scheduled'&&r.data.published==='Published'&&places.some(p=>p.id===r.data.facility))
    .map(({data:{name,start,end,facility}})=>({name,start,end,facility})).sort((a,b)=>a.start.localeCompare(b.start)):[]
  return {name:s.name,accent:s.brand?.accent,zone:s.zone,places,events,rentals:s.enabled.includes('rentals')}
}
