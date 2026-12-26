// Field keys are persisted. Labels and their order are presentation details.
type FieldMap = Record<string,string>
type Spec = {name:string, group:string, fields:FieldMap, stages:string[], needs:string[], seasonal:boolean}
function tool(group:string,name:string,fields:FieldMap,flow='Open|Complete',needs:string[]=[],seasonal=false):Spec {
  return {group,name,fields,stages:flow.split('|'),needs,seasonal}
}
const site='Fairgrounds', office='Office', show='Exhibition', sales='Fair day'
const contact={name:'Name',contact:'Contact'}
const time={facility:'@facilities',start:'datetime-local',end:'datetime-local'}
const job={name:'Task',assignee:'Assigned to',due:'date'}
const progress='Open|In progress|Complete'
const directory='Active|Archived'
export const catalog={
  facilities:tool(site,'Facilities',{name:'Name',kind:'Building|Arena|Campsite|Booth|Room|Entrance|Parking lot',capacity:'positive',details:'Amenities and directions',x:'percent',y:'percent',published:'Private|Published'},directory),
  rentals:tool(site,'Rentals',{...time,...contact,reason:'Purpose'},'Requested|Held|Agreement|Confirmed|In use|Complete',['facilities']),
  events:tool(site,'Events',{name:'Event',...time,setup:'minutes',cleanup:'minutes',repeat:'positive',published:'Private|Published'},'Scheduled|Complete',['facilities']),
  camps:tool(site,'Campgrounds',{...time,...contact,hookups:'Hookup needs'},'Reserved|Checked in|Checked out',['facilities']),
  closures:tool(site,'Closures',{...time,name:'Reason'},'Closed|Reopened',['facilities']),
  fleet:tool(site,'Vehicles',{name:'Vehicle ID',model:'Make and model',miles:'integer',assigned:'Assigned to'},directory),
  fuel:tool(site,'Fuel log',{vehicle:'@fleet',miles:'integer',gallons:'positive',cost:'money',date:'date'},'Recorded',['fleet']),
  maintenance:tool(site,'Maintenance',{...job,asset:'Asset or vehicle ID',kind:'Repair|Inspection|Preventive',cost:'money'},progress),
  inventory:tool(site,'Inventory',{name:'Item',quantity:'integer',minimum:'integer',location:'Storage location'},directory),
  personnel:tool(office,'Personnel',{...contact,department:'Department',skills:'Qualifications',availability:'Availability'},directory),
  volunteers:tool(office,'Volunteers',{...contact,skills:'Training',availability:'Availability'},'Enrolled|Trained|Archived'),
  shifts:tool(office,'Volunteer shifts',{volunteer:'@volunteers',name:'Assignment',start:'datetime-local',end:'datetime-local'},'Assigned|Checked in|Checked out',['volunteers']),
  projects:tool(office,'Projects',{...job,milestone:'Milestone',dependency:'Prerequisite task or none'},progress),
  documents:tool(office,'Documents',{name:'Title',owner:'Responsible party',expiry:'date',reference:'Private file reference'},directory),
  sponsors:tool(office,'Sponsors',{...contact,package:'Sponsor package',benefits:'Benefits',amount:'money'},'Pledged|Approved|Fulfilled'),
  incidents:tool(office,'Incidents',{name:'Incident',date:'date',location:'Location',followup:'Follow-up',assignee:'Assigned to'},progress),
  finance:tool(office,'Finance',{reference:'Record ID or reference',kind:'Charge|Payment|Deposit|Refund|Expense',amount:'money',method:'Cash|External|Invoice'},'Recorded'),
  vendors:tool(show,'Vendors',{...contact,booth:'@facilities',documents:'Insurance reference',fee:'money'},'Applied|Approved|Checked in|Complete',['facilities'],true),
  exhibitors:tool(show,'Exhibitors',{...contact,number:'Exhibitor number'},directory,[],true),
  classes:tool(show,'Classes',{name:'Department and class',division:'Adult|Youth',lot:'Lot',judge:'Recorder account',premium:'money'},directory,[],true),
  exhibits:tool(show,'Exhibits',{tag:'Tag',exhibitor:'@exhibitors',category:'@classes',name:'Description',table:'Placement'},'Registered|Checked in|Submitted|Released',['exhibitors','classes'],true),
  tickets:tool(sales,'Admissions',{code:'Pass code',kind:'Day|Season|Staff',price:'money',method:'Cash|External|Complimentary',uses:'positive',validFrom:'date',validTo:'date'},'Issued|Used',['finance'],true),
  parking:tool(sales,'Parking',{lot:'@facilities',code:'Permit',vehicle:'Vehicle'},'Issued|Parked|Departed',['facilities'],true),
  stands:tool(sales,'Concessions',{name:'Stand',operator:'Operator account',opening:'money'},'Open|Counted|Reconciled',['finance'],true),
  products:tool(sales,'Products',{stand:'@stands',name:'Product',price:'money',quantity:'integer'},directory,['stands'],true),
  sales:tool(sales,'Sales',{product:'@products',quantity:'positive',method:'Cash|External'},'Sold|Voided',['products'],true)
}
export type Module = keyof typeof catalog
export const keys=Object.keys(catalog) as Module[]
export const profiles:Record<string,Module[]>={
  Essentials:['exhibits','personnel','volunteers','shifts'],
  Fairgrounds:['facilities','rentals','camps','events','closures','maintenance','projects','finance'],
  County:['exhibits','events','vendors','tickets','parking','volunteers','shifts','stands','sales','incidents','rentals'],
  Enterprise:keys,Custom:[]
}
export function requireThat(value:unknown,message:string):asserts value {
  if(!value)throw Error(message)
}
export function expand(list:Module[]){
  const enabled=new Set<Module>()
  function visit(key:Module){
    requireThat(keys.includes(key),'Unknown module')
    if(enabled.has(key))return
    enabled.add(key)
    catalog[key].needs.forEach(k=>visit(k as Module))
  }
  list.forEach(visit)
  return keys.filter(k=>enabled.has(k))
}
export const roles=['Owner','Administrator','Department manager','Staff','Volunteer','Judge','Gate attendant','Concession operator'] as const
export type Role=typeof roles[number]
export type Member={account:string,role:Role,modules:Module[]}
export const admin=(member:Member)=>['Owner','Administrator'].includes(member.role)
export function can(member:Member,key:Module){
  if(admin(member))return true
  switch(member.role){
    case 'Gate attendant':return key==='tickets'
    case 'Judge':return key==='exhibits'
    case 'Volunteer':return key==='shifts'
    case 'Concession operator':return ['stands','products','sales'].includes(key)
    default:return member.modules.includes(key)
  }
}
