import {apply,allowed,identity} from '../public/rules.js'

// D1 batch gives the revision and the joined list the same snapshot.
export async function snapshot(db) {
  const [head,data]=await db.batch([
    db.prepare('SELECT coalesce(max(revision),0) AS revision FROM events'),
    db.prepare('SELECT tag,division,dept AS "group",class_name AS section,lot,entry,description,person,fullname,address,award FROM entries JOIN exhibitors USING(person) ORDER BY position DESC, tag')
  ])
  return {revision:head.results[0].revision,rows:data.results}
}
export function visible(state,role) {
  const rows=role==='judge'?state.rows.map(({tag,division,group,section,lot,entry,description,award})=>
    ({tag,division,group,section,lot,entry,description,award})):state.rows
  return {...state,role,rows}
}
export class Conflict extends Error {}
export class Invalid extends Error {}
function chunks(rows) {
  const parts=[]
  for(let i=0;i<rows.length;i+=120) parts.push(JSON.stringify(rows.slice(i,i+120)))
  return parts
}
export async function change(db,actor,op) {
  const {role,id}=actor
  if(!allowed(role,op.action)) throw new Invalid('Action not allowed.')
  const {rows,revision}=await snapshot(db)
  if(op.revision!==revision) throw new Conflict('Another desk saved changes. Refresh and retry.')
  let next
  try {next=apply(rows,op,role)} catch(e){throw new Invalid(e.message)}
  const before=rows.find(x=>x.tag===op.original)
  const after=op.action==='save'?next[0]:next.find(x=>x.tag===op.original)
  const describe=r=>r && Object.fromEntries([...identity,'award'].map(k=>[k,r[k]]))
  const summary=JSON.stringify({before:describe(before),after:describe(after),count:next.length,
    person:op.action==='person'?op.person:undefined})
  const seq=revision+1
  const statements=[db.prepare('INSERT INTO events(revision,actor,action,summary) VALUES(?,?,?,?)').bind(seq,id,op.action,summary)]
  if(op.action==='person'){
    statements.push(db.prepare('UPDATE exhibitors SET fullname=?,address=? WHERE person=?').bind(op.fullname,op.address,op.person))
  } else if(op.action==='award'){
    statements.push(db.prepare('UPDATE entries SET award=? WHERE tag=?').bind(op.award,op.original))
  } else {
    if(before) statements.push(db.prepare('DELETE FROM entries WHERE tag=?').bind(before.tag))
    const save=op.action==='restore'?next:[next[0]]
    const people=[...new Map(save.map(({person,fullname,address})=>[person,{person,fullname,address}])).values()]
    for(const chunk of chunks(people)){
      statements.push(db.prepare("INSERT INTO exhibitors(person,fullname,address) SELECT value->>'$.person',value->>'$.fullname',value->>'$.address' FROM json_each(?) WHERE true ON CONFLICT(person) DO NOTHING").bind(chunk))
    }
    const columns=['tag','person','division','group','section','lot','entry','description','award','position']
    const projection=columns.map(k=>"value->>'$."+k+"'").join(',')
    for(const chunk of chunks(save.map((r,i)=>({...r,position:seq*10000-i})))){
      statements.push(db.prepare('INSERT INTO entries(tag,person,division,dept,class_name,lot,entry,description,award,position) SELECT '+projection+' FROM json_each(?)').bind(chunk))
    }
    if(before && before.person!==next[0].person)
      statements.push(db.prepare('DELETE FROM exhibitors WHERE person=? AND NOT EXISTS(SELECT 1 FROM entries WHERE person=?)').bind(before.person,before.person))
  }
  try {await db.batch(statements)}
  catch(e){
    if(/UNIQUE constraint failed: events.revision/.test(String(e))) throw new Conflict('Desk changed. Refresh and retry.')
    throw e
  }
  return {rows:next,revision:seq}
}
