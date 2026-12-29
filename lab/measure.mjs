// Synthetic query characterization. Exclude fixture construction and browser I/O.
import {provision,view,apply,command} from '../src/domain.ts'
import {profiles} from '../src/catalog.ts'
const ctx={account:'practice',host:'cloud',now:Date.parse('2027-08-01T14:00Z')}
for(const [entries,people,passes] of [[500,250,1000],[5000,2500,15000],[25000,15000,100000]]){
  const s=provision('Synthetic','UTC','2027','practice',profiles.Enterprise)
  function fixture(module,i,data,status){
    s.rows.push({module,id:module+i,data,status,edition:s.edition})
  }
  for(let i=0;i<people;i++)fixture('exhibitors',i,{name:'Person '+i,number:String(i),contact:'Practice'},'Active')
  fixture('classes',1,{name:'Sample',division:'Adult',lot:'Sample',judge:'Recorder',premium:'1'},'Active')
  for(let i=0;i<entries;i++)fixture('exhibits',i,{tag:String(i).padStart(5,'0'),exhibitor:'exhibitors'+(i%people),category:'classes1',table:'A',name:'Sample'},'Checked in')
  for(let i=0;i<passes;i++)fixture('tickets',i,{code:'T'+i,method:'Cash',price:'4',kind:'Day',uses:'1',remaining:'1',validFrom:'2027-08-01',validTo:'2027-08-01'},'Issued')
  const start=performance.now()
  const last=view(s,'practice','exhibits',entries-100)
  const mid=performance.now()
  const next=apply(s,ctx,command(s,{type:'scan',code:s.rows.at(-1).id}))
  const end=performance.now()
  if(last.length!==100||next.rows.at(-1).status!=='Used')throw Error('Projection failed')
  console.log({entries,people,passes,pageMs:Math.round(mid-start),scanMs:Math.round(end-mid)})
}
