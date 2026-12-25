// Local SQLite only. Counts exclude fixture construction and EXPLAIN.
import {sizedDatabase} from '../tests/sizing.js'
import {admin,id} from './fixture.js'
import {sharedDesk,revision} from '../server/db.js'

const origin='https://test.example'
for(const size of [20,500,2500,10000]){
  const db=sizedDatabase(size)
  const decisions=db.d.prepare('SELECT count(*) AS n FROM decisions').get().n
  const session=db.d.prepare('SELECT id FROM sessions ORDER BY rowid LIMIT 1').get().id
  for(const actor of [admin,{id:id(2),role:'desk'},{id:id(10),role:'judge'}]){
    const operations={
      desk:()=>sharedDesk(db,actor,origin),
      revision:()=>revision(db,actor,origin)
    }
    if(actor.role==='admin')operations.current=()=>sharedDesk(db,actor,origin,null,false,true)
    if(actor.role==='judge')operations.session=()=>revision(db,actor,origin,session)
    for(const [path,operation] of Object.entries(operations)){
      const {queries,...stats}=await db.measure(operation)
      console.log(JSON.stringify({size,decisions,role:actor.role,path,...stats,...(process.argv.includes('--plans')?{queries}:{})}))
    }
  }
  db.d.close()
}
