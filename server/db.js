import {digest,fingerprint,protectedActions} from '../public/operations.js'
import {tables,transition,visible,eligibleMember,Denied,rights,zone,find} from '../public/fair.js'
export {visible}
export class Conflict extends Error {}
export class Invalid extends Error {}

export async function snapshot(db){
  return (await read(db)).state
}

// Read current access, fair generation and any receipt in one transaction.
async function read(db,operationId,role='admin',op,subject,compact=false){
  const assignedOnly=role==='judge' && !op
  const single=role==='judge' && op?.decisionOnly===true && ['draft','submit'].includes(op.action)
  if(single && (typeof op.id!=='string' || !/^[\w-]{1,80}$/.test(op.id)))throw new Invalid('Invalid exhibit reference.')
  // Only office administrators consume the audit trail and older versions.
  // A recorder takeover still needs the latest decision on every entry.
  const selected=tables.filter(k=>role==='admin' ? !compact || k!=='history' :
    !['history','vendors','reservations'].includes(k) && !(assignedOnly && k==='decisions') &&
    (role!=='desk' || ['staff','settings','locations'].includes(k) ||
      k==='decisions' && (op?.action==='status' || op?.action==='save' && op.original)))
  function collection(k){
    if((single || assignedOnly) && k==='staff')
      return db.prepare("SELECT data FROM staff WHERE json_extract(data,'$.account')<>'' AND json_extract(data,'$.account')=?").bind(subject)
    if(single && k==='decisions')
      return db.prepare("SELECT data FROM decisions WHERE exhibit=? ORDER BY json_extract(data,'$.version') DESC LIMIT 1").bind(op.id)
    if(k==='decisions' && (role==='judge' || compact))
      return db.prepare(`SELECT data FROM decisions WHERE rowid IN
        (SELECT (SELECT d.rowid FROM decisions d WHERE d.exhibit=e.id
          ORDER BY json_extract(d.data,'$.version') DESC LIMIT 1) FROM entries e)`)
    if(k==='decisions' && role==='desk'){
      const byTag=op.action==='save'
      const key=byTag?op.original:op.id
      if(typeof key!=='string')throw new Invalid('Invalid exhibit reference.')
      return db.prepare(`SELECT data FROM decisions WHERE exhibit=${byTag?'(SELECT id FROM entries WHERE tag=?)':'?'}
        ORDER BY json_extract(data,'$.version') DESC LIMIT 1`).bind(key)
    }
    return db.prepare('SELECT data FROM '+k+' ORDER BY rowid')
  }
  const entrySQL='SELECT id,station,status,reason,origin,tag,division,dept AS "group",class_name AS section,lot,entry,description,person,fullname,address,award FROM entries JOIN exhibitors USING(person)'
  // Membership can change during a claim or takeover, so only narrow the
  // initial recorder read here. Never join exhibitor details on this path.
  let entries
  if(assignedOnly){
    entries=db.prepare(`SELECT e.id,e.station,e.status,e.tag,e.division,e.dept AS "group",e.class_name AS section,e.lot,
        (SELECT d.data FROM decisions d WHERE d.exhibit=e.id
         ORDER BY json_extract(d.data,'$.version') DESC LIMIT 1) AS decision
      FROM entries e WHERE (e.station,e.division,e.dept,e.class_name) IN (
        SELECT t.station,t.data->>'$.division',t.data->>'$.group',t.data->>'$.section'
        FROM staff p JOIN seats a ON a.staff=p.id JOIN sessions t ON t.id=a.session
        WHERE json_extract(p.data,'$.account')<>'' AND json_extract(p.data,'$.account')=?
          AND json_type(a.data,'$.accepted')='true' AND t.data->>'$.response'='Confirmed'
          AND NOT coalesce(t.data->>'$.cancelled',0))
      ORDER BY e.position DESC,e.tag`).bind(subject)
  }else entries=single?db.prepare(entrySQL+' WHERE id=?').bind(op.id):db.prepare(entrySQL+' ORDER BY position DESC, tag')
  const [head,data,...collections]=await db.batch([
    db.prepare('SELECT coalesce(max(revision),0) AS revision FROM events'),
    entries,
    ...selected.map(collection),
    db.prepare('SELECT generation FROM fair_generation WHERE singleton=1'),
    db.prepare('SELECT * FROM receipts WHERE operationId=?').bind(operationId||'')
  ])
  const receipt=collections.pop().results[0]
  const {generation}=collections.pop().results[0]
  const state={revision:head.results[0].revision,rows:data.results,...Object.fromEntries(tables.map(k=>
    [k,collections[selected.indexOf(k)]?.results.map(r=>JSON.parse(r.data))??[]]))}
  if(assignedOnly){
    state.decisions=state.rows.flatMap(r=>r.decision?[JSON.parse(r.decision)]:[])
  }
  return {state,receipt,generation,single}
}
function changed(before,after){
  const old=new Map(before.map(x=>[x.id,JSON.stringify(x)]))
  return after.filter(x=>old.get(x.id)!==JSON.stringify(x))
}
function acknowledgment({operationId,action,fingerprint,revision,time,zone}){
  return {operationId,action,fingerprint,revision,time,zone}
}
function authorizeReceipt(state,actor,receipt,scope,action,hash){
  visible(state,actor)
  if(receipt.scope!==scope || !rights[actor.role].includes(receipt.action))
    throw new Denied('Receipt unavailable.')
  if(receipt.action==='claim'){
    const seat=find(state.seats,receipt.target)
    const session=find(state.sessions,seat?.session)
    if(!seat?.accepted || session?.response!=='Confirmed' || session.cancelled || find(state.staff,seat.staff)?.account!==actor.id)
      throw new Denied('Assignment changed.')
  }
  if(receipt.action!==action || receipt.fingerprint!==hash)
    throw new Conflict('Operation details changed. Review before starting a new save.')
  return acknowledgment(receipt)
}

const actorScope=(origin,actor)=>digest(['benewah-2026',origin,actor.id,actor.role])

// Every assignment mutation commits an event. A recorder can also recheck
// one session at the same snapshot without enumerating seats or offers.
export async function revision(db,actor,origin,session=null){
  return (await readHead(db,actor,origin,session)).metadata
}

export async function exhibit(db,actor,origin,tags){
  if(!['desk','admin'].includes(actor.role))throw new Denied('Not authorized.')
  const valid=tags.length===1 && /^[0-9]{5}$/.test(tags[0])
  const queries=valid?[db.prepare(`SELECT id,tag,station,status,division,dept AS "group",
    class_name AS section,lot,entry,description,award FROM entries WHERE tag=? LIMIT 1`).bind(tags[0])]:[]
  const {metadata,extra}=await readHead(db,actor,origin,null,queries)
  if(!valid)throw new Invalid('Expected one five-digit tag.')
  return {...metadata,exhibit:extra[0].results[0]??null}
}

// Keep permission checks, revision and any projected row in one snapshot.
async function readHead(db,actor,origin,session,queries=[]){
  const checkSession=session!==null && actor.role==='judge' && /^[\w-]{1,80}$/.test(session)
  const assignment=checkSession?`,
    json_type(a.data,'$.accepted') AS accepted, t.data->>'$.response' AS response,
    t.data->>'$.cancelled' AS cancelled`:''
  const joins=checkSession?`
    LEFT JOIN seats a ON a.session=? AND a.staff=p.id
    LEFT JOIN sessions t ON t.id=a.session`:''
  // Match linked_account's partial predicate and the desk's first settings row.
  const sql=`SELECT g.generation, (SELECT coalesce(max(revision),0) FROM events) AS revision,
    p.id, json_type(p.data,'$.active') AS active, json_type(p.data,'$.trained') AS training,
    p.data->>'$.expiry' AS expiry, z.data->>'$.zone' AS zone ${assignment}
    FROM fair_generation g
    LEFT JOIN staff p ON json_extract(p.data,'$.account')<>'' AND json_extract(p.data,'$.account')=?
    LEFT JOIN settings z ON z.rowid=(SELECT min(rowid) FROM settings)
    ${joins}
    WHERE g.singleton=1`
  const args=checkSession?[actor.id,session]:[actor.id]
  const [{results:[head]},...extra]=await db.batch([db.prepare(sql).bind(...args),...queries])
  if(!head || !/^[a-f0-9]{32}$/.test(head.generation))throw Error('Missing fair generation')
  const {generation,revision,active,expiry,training,zone}=head
  eligibleMember({settings:[{zone}]},head.id===null?null:{active:active==='true',expiry,trained:training==='true'},actor)
  if(session!==null && !checkSession)throw new Invalid('Invalid session check.')
  const result={generation,revision,role:actor.role,scope:await actorScope(origin,actor)}
  if(checkSession)result.assigned=head.accepted==='true' && head.response==='Confirmed' && !head.cancelled
  return {metadata:result,extra}
}

// HTTP entry point. A new database must never accept an old unresolved intent.
export async function sharedDesk(db,actor,origin,op,lookup=false,routine=false){
  const scope=await actorScope(origin,actor)
  if(op){
    if(!rights[actor.role].includes(op.action) || ['actor','actorId','role'].some(k=>k in op))
      throw new Denied('Not authorized.')
    if(op.protocol!==5)throw new Conflict('Reload Show Day before saving.')
    if(op.scope!==scope)throw new Denied('Sign-in changed. Reload Show Day.')
    if(typeof op.operationId!=='string' || op.operationId===op.id || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(op.operationId))
      throw new Invalid('Missing or invalid operation ID.')
    if(lookup && !protectedActions.includes(op.action))throw new Invalid('No receipt for this action.')
  }
  const durable=op && protectedActions.includes(op.action)
  const hash=durable && (lookup?op.fingerprint:await fingerprint(op))
  // Restore must prove every collection empty. Older clients still expect
  // complete exports from /desk and must never receive a truncated book.
  const compact=routine && actor.role==='admin' && !['restore','recover'].includes(op?.action)
  const load=()=>read(db,op?.operationId,actor.role,op,actor.id,compact)
  const {state,receipt,generation,single}=await load()
  function view(s){
    const result={...visible(s,actor),scope,generation}
    if(compact){
      result.partial=true
      delete result.history
      if(s!==state)result.decisions=[...new Map(s.decisions.map(d=>[d.exhibit,d])).values()]
    }
    return result
  }
  const current=view(state)
  if(!op)return current
  if(single && !current.rows.length)throw new Denied('Assignment unavailable.')
  if(op.generation!==generation)throw new Conflict('Recovery target changed. Request office reconciliation.')
  if(receipt){
    const ack=authorizeReceipt(state,actor,receipt,scope,op.action,hash)
    return {...current,ack}
  }
  if(lookup)return {...current,ack:null}
  try{
    const next=await commit(db,actor,op,state,durable?hash:null)
    const ack={operationId:op.operationId,action:op.action,revision:next.revision,
      time:next.history.at(-1).time,zone:zone(next)}
    if(durable)ack.fingerprint=hash
    const projected=view(next)
    if(single)return {scope,generation,role:actor.role,revision:next.revision,ack,decision:projected.decisions[0]}
    return {...projected,ack}
  }catch(e){
    if(durable && e instanceof Conflict){
      const winner=await load()
      if(winner.receipt && winner.generation===generation){
        const ack=authorizeReceipt(winner.state,actor,winner.receipt,scope,op.action,hash)
        return {...view(winner.state),ack}
      }
    }
    throw e
  }
}

// Low-level transition helper for local SQLite fixtures.
export async function change(db,actor,op){
  const before=await snapshot(db)
  visible(before,actor)
  return commit(db,actor,op,before)
}
async function commit(db,actor,op,before,hash){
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
    if(k==='history' || k==='decisions'){
      // Transitions append immutable records. Never rewrite an earlier version.
      insert('INSERT INTO '+k+"(id,data) SELECT value->>'$.id',value FROM json_each(?)",s[k].slice(before[k].length))
      return
    }
    const ids=new Set(s[k].map(r=>r.id))
    for(const r of before[k]) if(!ids.has(r.id))batch.push(db.prepare('DELETE FROM '+k+' WHERE id=?').bind(r.id))
    insert('INSERT INTO '+k+"(id,data) SELECT value->>'$.id',value FROM json_each(?) WHERE true ON CONFLICT(id) DO UPDATE SET data=excluded.data",changed(before[k],s[k]))
  }
  persist('locations')
  const rows=changed(before.rows,s.rows)
  const prior=new Map(before.rows.map(r=>[r.person,r]))
  const people=new Map(rows.filter(r=>{
    const old=prior.get(r.person)
    return !old || old.fullname!==r.fullname || old.address!==r.address
  }).map(({person,fullname,address})=>[person,{person,fullname,address}]))
  insert("INSERT INTO exhibitors SELECT value->>'$.person',value->>'$.fullname',value->>'$.address' FROM json_each(?) WHERE true ON CONFLICT(person) DO UPDATE SET fullname=excluded.fullname,address=excluded.address",[...people.values()])
  const cols=['id','tag','person','division','dept','class_name','lot','entry','description','award','station','status','reason','origin','position']
  const projection=cols.map(k=>"value->>'$."+({dept:'group',class_name:'section'}[k]||k)+"'")
  insert('INSERT INTO entries('+cols+') SELECT '+projection+' FROM json_each(?) WHERE true ON CONFLICT(id) DO UPDATE SET '+
    cols.slice(1,-1).map(k=>k+'=excluded.'+k),rows.map((r,i)=>({...r,position:s.revision*10000-i})))
  if(op.original)batch.push(db.prepare('DELETE FROM exhibitors WHERE NOT EXISTS(SELECT 1 FROM entries WHERE entries.person=exhibitors.person)'))
  for(const k of tables.slice(1)) persist(k)
  if(hash){
    // Stable exhibit/seat ID, booth ID or class release anchor. The hash
    // binds all other target details, including original tag and version.
    const target=op.action==='reserve'?op.booth:op.action==='release'?op.id:event.affected
    batch.push(db.prepare('INSERT INTO receipts(operationId,revision,scope,action,target,fingerprint,time,zone) VALUES(?,?,?,?,?,?,?,?)')
      .bind(op.operationId,s.revision,op.scope,op.action,target,hash,event.time,zone(s)))
  }
  try {await db.batch(batch)}
  catch(e){
    if(/UNIQUE constraint failed: (events\.revision|receipts\.)/.test(String(e))) throw new Conflict('Desk changed. Refresh and review.')
    throw e
  }
  return s
}

// The cursor is the last delivered tag. Clients must discard partial pages
// when the generation, scope or revision changes between requests.
export async function entryPage(db,actor,origin,params,queue){
  if(queue?actor.role!=='judge':!['admin','desk'].includes(actor.role))
    throw new Denied('Not authorized.')
  const session=queue?params.get('session'):null
  const after=params.get('after')??''
  const valid=(!params.has('after') || params.getAll('after').length===1 && /^[0-9]{5}$/.test(after)) &&
    (!queue || params.getAll('session').length===1 && /^[\w-]{1,80}$/.test(session))
  const fields='e.id,e.tag,e.station,e.status,e.division,e.dept AS "group",e.class_name AS section,e.lot'
  const office=`SELECT ${fields},e.entry,e.description,e.award,e.reason,e.origin,e.person,p.fullname,p.address
    FROM entries e CROSS JOIN exhibitors p ON p.person=e.person WHERE e.tag>? ORDER BY e.tag LIMIT 51`
  // No free text or contact fields in the recorder row. Seek the latest
  // decision per exhibit without reading older versions into the Worker.
  const assigned=`SELECT ${fields},
      (SELECT d.data FROM decisions d WHERE d.exhibit=e.id
       ORDER BY json_extract(d.data,'$.version') DESC LIMIT 1) AS decision,
      a.id AS seat,p.id AS member,
      (SELECT count(*) FROM seats b WHERE b.session=t.id) AS capacity
    FROM sessions t CROSS JOIN staff p CROSS JOIN seats a CROSS JOIN entries e
    WHERE t.id=? AND json_extract(p.data,'$.account')<>'' AND json_extract(p.data,'$.account')=?
      AND a.session=t.id AND a.staff=p.id AND json_type(a.data,'$.accepted')='true'
      AND t.data->>'$.response'='Confirmed' AND NOT coalesce(t.data->>'$.cancelled',0)
      AND e.tag>? AND e.station=t.station AND e.division=t.data->>'$.division'
      AND e.dept=t.data->>'$.group' AND e.class_name=t.data->>'$.section'
    ORDER BY e.tag LIMIT 51`
  const query=valid?[queue?db.prepare(assigned).bind(session,actor.id,after):db.prepare(office).bind(after)]:[]
  const {metadata,extra}=await readHead(db,actor,origin,valid?session:null,query)
  if(!valid)throw new Invalid('Invalid page or session.')
  if(queue && !metadata.assigned)throw new Denied('Assignment unavailable.')
  const page=extra[0].results.slice(0,50)
  const next=extra[0].results.length>50?page.at(-1).tag:null
  if(!queue)return {...metadata,rows:page,next}
  const decisions=[]
  const rows=page.map(({decision,seat,member,capacity,...row})=>{
    if(decision){
      const d=JSON.parse(decision)
      const sameSeat=d.seat?d.seat===seat:d.recorder===member || capacity===1
      const editable=d.session===session && sameSeat && (d.recorder===member || d.state==='Returned')
      decisions.push({exhibit:row.id,state:d.state,version:d.version,session:d.session,editable,
        choice:editable||d.state==='Released'?d.choice:undefined,
        reason:editable && d.state==='Returned'?d.reason:''})
    }
    return row
  })
  return {...metadata,rows,decisions,next}
}

// Admin-only immutable logs. SQLite row order is the archive order.
// The caller checks the signed-in scope, generation and revision on every page.
export async function logPage(db,actor,origin,params){
  if(actor.role!=='admin')throw new Denied('Not authorized.')
  const table=params.get('table'),exhibit=params.get('exhibit')
  const after=params.get('after')??'0'
  if(!['history','decisions'].includes(table) || !/^\d+$/.test(after) || !Number.isSafeInteger(Number(after)) ||
    (exhibit!==null && (table!=='decisions' || !/^[\w-]{1,80}$/.test(exhibit))))
    throw new Invalid('Invalid log request.')
  const query=exhibit===null?
    db.prepare('SELECT rowid AS cursor,data FROM '+table+' WHERE rowid>? ORDER BY rowid LIMIT 251').bind(Number(after)):
    db.prepare(`SELECT json_extract(data,'$.version') AS cursor,data FROM decisions
      WHERE exhibit=? AND json_extract(data,'$.version')>? ORDER BY json_extract(data,'$.version') LIMIT 251`)
      .bind(exhibit,Number(after))
  const queries=[query]
  if(Number(after)===0 && exhibit===null)queries.push(db.prepare('SELECT count(*) AS total FROM '+table))
  const {metadata,extra}=await readHead(db,actor,origin,null,queries)
  const rows=extra[0].results
  return {...metadata,total:extra[1]?.results[0].total,records:rows.slice(0,250).map(r=>JSON.parse(r.data)),next:rows.length>250?rows[249].cursor:null}
}
