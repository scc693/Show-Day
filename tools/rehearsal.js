// Synthetic, offline sizing and recovery check. No URL, login, or remote binding.
import assert from 'node:assert/strict'
import {database} from '../tests/database.js'
import {change,snapshot} from '../server/db.js'
import {initial,transition,full,recover,visible} from '../public/fair.js'
import {catalog} from '../public/catalog.js'
import {maxBytes} from '../public/backup.js'
import {validate} from '../public/rules.js'
import {reconcile} from '../public/reports.js'

const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const admin={id:id(1),role:'admin'}
const interval={start:'2099-08-01T10:00',end:'2099-08-01T11:00'}
const bytes=data=>Buffer.byteLength(JSON.stringify(data))
function fixture(size){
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
    for(const [step,action] of ['save','draft','submit','review'].entries()){
      const who=step===1||step===2?actor:admin.id
      state.history.push({id:id(100000+4*i+step),actor:who,action,affected:exhibit,time,reason:''})
      state.revision++
      if(step)state.decisions.push({id:id(200000+4*i+step),exhibit,session:t.id,tag,version:step,time,actor:who,
        choice,recorder:state.staff[j].id,seat:state.seats[j].id,readBack:step>1,state:['','Draft','Submitted','Reviewed'][step],
        ...(step>1?{confirmedVersion:1}:{}),...(step===3?{reviewer:admin.id,reason:''}:{})})
    }
  }
  for(const r of state.rows.slice(0,6))act({action:'release',id:r.id,version:3,confirm:true})
  return state
}

if(process.argv[2]==='--browser-fixture'){
  process.stdout.write(JSON.stringify(full(fixture(2500))))
}else for(const size of [20,500,2500]){
  const state=fixture(size)
  const {classes,people}=reconcile(state.rows)
  assert.equal(people.length,Math.min(size,150))
  assert.equal(classes.length,6)
  assert.equal(people.reduce((sum,p)=>sum+p.winners,0),18)
  assert.equal(classes.reduce((sum,c)=>sum+c.noAward,0),size-18)
  assert.equal(people.reduce((sum,p)=>sum+p.potentialUSD,0),36)
  if(size===2500)assert.throws(()=>validate([...state.rows,{...state.rows[0],tag:'99999'}]),/2,500/)
  const archive=full(state)
  const stats={entries:size,decisions:state.decisions.length,archiveBytes:bytes(archive),
    adminBytes:bytes(visible(state,admin)),deskBytes:bytes(visible(state,{role:'desk',id:id(2)})),
    recorderBytes:bytes(visible(state,{role:'judge',id:id(10)}))}
  if(stats.archiveBytes<=maxBytes){
    const db=database(),start=performance.now()
    await change(db,admin,{action:'recover',revision:0,archive})
    const restored=await snapshot(db)
    stats.localRestoreAndReadMs=Math.round(performance.now()-start)
    for(const [key,expected] of Object.entries(archive.data)){
      // A successful restore appends a new history event.
      const actual=key==='history'?restored[key].slice(0,-1):restored[key]
      assert.deepEqual(actual,JSON.parse(JSON.stringify(expected)))
    }
    db.d.close()
    stats.recovery='verified'
  }else{
    assert.throws(()=>recover(archive),/6 MiB/)
    const start=performance.now()
    const local=transition(initial(),admin,{action:'recover',archive},{local:true})
    stats.localRestoreAndReadMs=Math.round(performance.now()-start)
    local.history.pop()
    assert.deepEqual(full(local).data,archive.data)
    stats.recovery='verified locally only, exceeds shared 6 MiB'
  }
  console.log(JSON.stringify(stats))
}
