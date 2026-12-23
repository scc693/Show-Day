import {database} from './database.js'
import {fixture} from '../tools/fixture.js'
import {tables} from '../public/fair.js'

// Seed SQLite directly, independent of archive ceilings and request validation.
export function sizedDatabase(size){
  const db=database(),{d}=db,state=fixture(size)
  d.exec('BEGIN; PRAGMA defer_foreign_keys=ON')
  const person=d.prepare('INSERT OR IGNORE INTO exhibitors VALUES(?,?,?)')
  const entry=d.prepare(`INSERT INTO entries(tag,person,division,dept,class_name,lot,entry,description,award,
    position,id,station,status,reason,origin) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
  for(const [i,r] of state.rows.entries()){
    person.run(r.person,r.fullname,r.address)
    entry.run(r.tag,r.person,r.division,r.group,r.section,r.lot,r.entry,r.description,r.award,
      size-i,r.id,r.station,r.status,r.reason,r.origin)
  }
  for(const table of tables){
    const insert=d.prepare('INSERT INTO '+table+'(id,data) VALUES(?,?)')
    for(const item of state[table])insert.run(item.id,JSON.stringify(item))
  }
  const event=d.prepare('INSERT INTO events(revision,actor,action,summary) VALUES(?,?,?,?)')
  for(const [i,h] of state.history.entries())event.run(i+1,h.actor,h.action,'{}')
  d.exec('COMMIT')
  return db
}
