import {initial,transition} from '../public/fair.js'
import {catalog} from '../public/catalog.js'

export const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
export const admin={id:id(1),role:'admin'}
const interval={start:'2099-08-01T10:00',end:'2099-08-01T11:00'}
export function fixture(size){
  let state=initial()
  const act=(op,actor=admin)=>{state=transition(state,actor,op)}
  const sections=Object.keys(catalog.Baking).slice(0,6)
  for(let i=0;i<8;i++)act({action:'staff',name:'Recorder '+i,account:id(10+i),active:true,trained:true,group:'Baking',...interval})
  for(const [i,section] of sections.entries()){
    act({action:'location',name:'Table '+i,kind:'Table'})
    act({action:'judge',name:'Judge '+i,group:'Baking',...interval})
    act({action:'session',division:'Adult',group:'Baking',section,station:state.locations[i].id,judge:state.judges[i].id,
      published:true,claimable:true,capacity:1,response:'Confirmed',...interval})
    act({action:'claim',session:state.sessions[i].id},{role:'judge',id:id(10+i)})
  }
  for(let i=0;i<12;i++){
    act({action:'location',name:'Booth '+i,kind:'Booth'})
    act({action:'vendor',name:'Vendor '+i,response:'Confirmed'})
    act({action:'reserve',vendor:state.vendors[i].id,booth:state.locations.at(-1).id,state:'Assigned'})
  }
  // Generate fixed-width rows and the first three decision versions directly.
  // Exercise the real release, validation, reporting, SQLite and recovery code below.
  const time='2099-08-01T17:35:00.000Z'
  for(let i=0;i<size;i++){
    const j=i%6,t=state.sessions[j],actor=state.staff[j].account,person=String(i%150+1).padStart(4,'0')
    const tag=String(10000+i),exhibit=id(10000+i)
    const choice=['First','Second','Third'][Math.floor(i/6)]||'No award'
    state.rows.push({id:exhibit,tag,station:t.station,division:'Adult',group:'Baking',section:t.section,
      lot:catalog.Baking[t.section][0],person,fullname:'Practice '+person,address:'1 Practice Lane',
      entry:'Sample '+tag,description:'Fictional exhibit',status:'Present',origin:'',reason:'',award:''})
    // Storage-only stress case. Never pass oversized data through business operations.
    if(size===10000){
      for(let version=1;version<=10;version++){
        const n=i*10+version
        state.decisions.push({id:id(300000+n),exhibit,session:t.id,tag,version,time,actor,
          choice,recorder:state.staff[j].id,seat:state.seats[j].id,readBack:false,state:'Draft'})
        state.history.push({id:id(500000+n),actor,action:'draft',affected:exhibit,time,reason:''})
        state.revision++
      }
      continue
    }
    for(const [step,action] of ['save','draft','submit','review'].entries()){
      const who=step===1||step===2?actor:admin.id
      state.history.push({id:id(100000+4*i+step),actor:who,action,affected:exhibit,time,reason:''})
      state.revision++
      if(step)state.decisions.push({id:id(200000+4*i+step),exhibit,session:t.id,tag,version:step,time,actor:who,
        choice,recorder:state.staff[j].id,seat:state.seats[j].id,readBack:step>1,state:['','Draft','Submitted','Reviewed'][step],
        ...(step>1?{confirmedVersion:1}:{}),...(step===3?{reviewer:admin.id,reason:''}:{})})
    }
  }
  if(size===10000)return state
  for(const r of state.rows.slice(0,6))act({action:'release',id:r.id,version:3,confirm:true})
  return state
}
