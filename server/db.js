import {tables,transition,visible,Denied} from '../public/fair.js'
export {visible}
export class Conflict extends Error {}
export class Invalid extends Error {}

export async function snapshot(db){
  const [head,data,...collections]=await db.batch([
    db.prepare('SELECT coalesce(max(revision),0) AS revision FROM events'),
    db.prepare('SELECT id,station,status,reason,origin,tag,division,dept AS "group",class_name AS section,lot,entry,description,person,fullname,address,award FROM entries JOIN exhibitors USING(person) ORDER BY position DESC, tag'),
    ...tables.map(k=>db.prepare('SELECT data FROM '+k+' ORDER BY rowid'))
  ])
  return {revision:head.results[0].revision,rows:data.results,...Object.fromEntries(tables.map((k,i)=>
    [k,collections[i].results.map(r=>JSON.parse(r.data))]))}
}
function changed(before,after){
  const old=new Map(before.map(x=>[x.id,JSON.stringify(x)]))
  return after.filter(x=>old.get(x.id)!==JSON.stringify(x))
}
export async function change(db,actor,op){
  const before=await snapshot(db)
  visible(before,actor)
  if(op.revision!==before.revision) throw new Conflict('Another desk saved changes. Refresh and review.')
  let s
  try {s=transition(before,actor,op)} catch(e){
    if(e instanceof Denied)throw e
    throw new Invalid(e.message)
  }
  const event=s.history.at(-1)
  const batch=[db.prepare('INSERT INTO events(revision,actor,action,summary) VALUES(?,?,?,?)')
    .bind(s.revision,actor.id,op.action,JSON.stringify({affected:event.affected,reason:event.reason}))]
  function insert(sql,list){
    for(let i=0;i<list.length;i+=120) batch.push(db.prepare(sql).bind(JSON.stringify(list.slice(i,i+120))))
  }
  function persist(k){
    const ids=new Set(s[k].map(r=>r.id))
    for(const r of before[k]) if(!ids.has(r.id))batch.push(db.prepare('DELETE FROM '+k+' WHERE id=?').bind(r.id))
    insert('INSERT INTO '+k+"(id,data) SELECT value->>'$.id',value FROM json_each(?) WHERE true ON CONFLICT(id) DO UPDATE SET data=excluded.data",changed(before[k],s[k]))
  }
  persist('locations')
  const rows=changed(before.rows,s.rows)
  const people=new Map(rows.map(({person,fullname,address})=>[person,{person,fullname,address}]))
  insert("INSERT INTO exhibitors SELECT value->>'$.person',value->>'$.fullname',value->>'$.address' FROM json_each(?) WHERE true ON CONFLICT(person) DO UPDATE SET fullname=excluded.fullname,address=excluded.address",[...people.values()])
  const cols=['id','tag','person','division','dept','class_name','lot','entry','description','award','station','status','reason','origin','position']
  const projection=cols.map(k=>"value->>'$."+({dept:'group',class_name:'section'}[k]||k)+"'")
  insert('INSERT INTO entries('+cols+') SELECT '+projection+' FROM json_each(?) WHERE true ON CONFLICT(id) DO UPDATE SET '+
    cols.slice(1,-1).map(k=>k+'=excluded.'+k),rows.map((r,i)=>({...r,position:s.revision*10000-i})))
  if(op.original)batch.push(db.prepare('DELETE FROM exhibitors WHERE NOT EXISTS(SELECT 1 FROM entries WHERE entries.person=exhibitors.person)'))
  for(const k of tables.slice(1)) persist(k)
  try {await db.batch(batch)}
  catch(e){
    if(/UNIQUE constraint failed: events.revision/.test(String(e))) throw new Conflict('Desk changed. Refresh and review.')
    throw e
  }
  return s
}
