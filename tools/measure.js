// Local SQLite only. Counts exclude fixture construction and EXPLAIN.
import {sizedDatabase} from '../tests/sizing.js'
import {admin,id} from './fixture.js'
import {sharedDesk} from '../server/db.js'

const origin='https://test.example'
for(const size of [20,500,2500,10000]){
  const db=sizedDatabase(size)
  const decisions=db.d.prepare('SELECT count(*) AS n FROM decisions').get().n
  for(const actor of [admin,{id:id(2),role:'desk'},{id:id(10),role:'judge'}]){
    const {queries,...stats}=await db.measure(()=>sharedDesk(db,actor,origin))
    console.log(JSON.stringify({size,decisions,role:actor.role,...stats,...(process.argv.includes('--plans')?{queries}:{})}))
  }
  db.d.close()
}
