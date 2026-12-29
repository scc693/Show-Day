// Unmounted server boundary. Only trusted provisioning/maintenance code gets the store.
// D1 batch provides a consistent read or an atomic write with rollback on any error.
import {apply,member,view,portal,provision,visible} from '../src/domain.ts'
import {install,append} from '../src/replica.ts'
import {snapshot,restoreCopy} from '../src/backup.ts'
import {requireThat as check} from '../src/catalog.ts'
import {hash} from './objects.mjs'

const json=JSON.stringify
function metadata({rows,audit,...head}){return json(head)}
function decode(text){return JSON.parse(text)}
const bytes=base64=>Uint8Array.from(atob(base64),ch=>ch.charCodeAt(0))
function encode(data){
  let binary=''
  for(let i=0;i<data.length;i+=8192)binary+=String.fromCharCode(...data.subarray(i,i+8192))
  return btoa(binary)
}
export function suiteStore(db,storage){
  const query=(sql,...args)=>db.prepare(sql).bind(...args)
  async function batch(...queries){
    return (await db.batch(queries)).map(result=>result.results)
  }
  async function initialize(base,review=[]){
    await batch(query('INSERT INTO suite_fairs VALUES(?,?,?,?)',base.id,json(base),json(review),metadata(base)))
  }
  async function create(name,zone,edition,owner,modules){
    const base=provision(name,zone,edition,owner,modules)
    await initialize(base)
    return base.id
  }
  const prior=(fair,operation)=>query(
    'SELECT fingerprint,receipt FROM suite_operations WHERE fair=? AND operation=?',fair,operation)
  async function load(fair,cmd,scope){
    const scan=cmd?.change.type==='scan'
    const [[record],rows,[old]]=await batch(
      query('SELECT head FROM suite_fairs WHERE fair=?',fair),
      scope==='session'?query('SELECT record FROM suite_records WHERE fair=? AND 0',fair):
      scope==='guide'?query("SELECT record FROM suite_records WHERE fair=? AND json_extract(record,'$.module') IN ('facilities','events','closures') ORDER BY position",fair):
      scan?query('SELECT record FROM suite_records WHERE fair=? AND id=?',fair,cmd.change.code.trim().toLowerCase()):
        query('SELECT record FROM suite_records WHERE fair=? ORDER BY position',fair),
      prior(fair,cmd?.operation??''))
    check(record,'Access denied')
    return {state:{...decode(record.head),rows:rows.map(r=>decode(r.record)),audit:[]},old}
  }
  function retry(state,old,account,fingerprint){
    member(state,account)
    const receipt=decode(old.receipt)
    check(receipt.account===account&&fingerprint===old.fingerprint,'Operation ID reused.')
    return receipt
  }
  async function commit(ctx,cmd,importing=false){
    const fair=cmd.fair
    const {state,old}=await load(fair,cmd)
    if(!importing){
      member(state,ctx.account)
      check(cmd.change.type!=='handoff','Verified handoff required.')
    }
    const fingerprint=await hash(json(cmd))
    if(old)return retry(state,old,ctx.account,fingerprint)
    const next=apply(state,ctx,cmd)
    const receipt=next.audit[0]
    const change=cmd.change
    if(change.type==='add'&&change.file){
      const file=next.rows.at(-1).file
      const digest=await storage.put(fair,'documents',bytes(file.base64))
      const ref={name:file.name,digest}
      next.rows.at(-1).file=ref
      cmd={...cmd,change:{...change,file:ref}}
    }
    const writes=[
      query('INSERT INTO suite_operations VALUES(?,?,?,?,?,?)',fair,next.revision,cmd.operation,
        fingerprint,json({ctx,cmd}),json(receipt)),
      query('UPDATE suite_fairs SET head=? WHERE fair=?',metadata(next),fair)
    ]
    for(const [i,row] of next.rows.entries()){
      const record=json(row)
      if(!state.rows[i])writes.push(query('INSERT INTO suite_records VALUES(?,?,?,?)',fair,row.id,i,record))
      else if(record!==json(state.rows[i]))writes.push(query(
        'UPDATE suite_records SET record=? WHERE fair=? AND id=?',record,fair,row.id))
    }
    try{await batch(...writes)}
    catch(error){
      // A concurrent identical submission may have won, or the response was lost.
      const latest=await load(fair,cmd)
      if(latest.old)return retry(latest.state,latest.old,ctx.account,fingerprint)
      if(latest.state.revision!==state.revision)throw Error('Stale revision. Refresh.')
      throw error
    }
    return receipt
  }

  // Offline maintenance only. Replay and compare with current records before archiving.
  async function backup(fair){
    const [[record],rows,history]=await batch(
      query('SELECT * FROM suite_fairs WHERE fair=?',fair),
      query('SELECT record FROM suite_records WHERE fair=? ORDER BY position',fair),
      query('SELECT entry,receipt FROM suite_operations WHERE fair=? ORDER BY revision',fair))
    const pair=install(decode(record.initial))
    pair.review=decode(record.review)
    for(const event of history){
      const entry=decode(event.entry)
      const file=entry.cmd.change.type==='add'&&entry.cmd.change.file
      if(file){
        file.base64=encode(await storage.read(fair,'documents',file.digest))
        delete file.digest
      }
      check(json(append(pair.cloud,entry))===event.receipt,'Receipt mismatch')
    }
    const head=pair.cloud.head
    check(metadata(head)===record.head&&rows.length===head.rows.length,'Checkpoint mismatch')
    for(const [i,row] of head.rows.entries()){
      const stored=decode(rows[i].record)
      if(row.file){
        check(stored.file.digest===await hash(bytes(row.file.base64)),'Attachment mismatch')
        stored.file={name:stored.file.name,base64:row.file.base64}
      }
      check(json(row)===json(stored),'Record mismatch')
    }
    pair.site=structuredClone(pair.cloud)
    const file=await snapshot(pair)
    return storage.put(fair,'backups',new TextEncoder().encode(json(file)))
  }
  async function importCopy(file,owner='practice'){
    const pair=await restoreCopy(file,owner)
    const {base,journal}=pair.cloud
    await initialize(base,pair.review)
    for(const {ctx,cmd} of journal)await commit(ctx,cmd,true)
    await backup(base.id)
    return base.id
  }
  async function recover(fair,digest,owner){
    const data=await storage.read(fair,'backups',digest)
    return importCopy(decode(new TextDecoder().decode(data)),owner)
  }
  // authenticate must validate the request and bind its account to the requested fair.
  function boundary(fair,authenticate,now=Date.now){
    async function identity(request){
      const session=await authenticate(request)
      check(session?.fair===fair&&session.account&&session.account!==':visitor','Access denied')
      return session.account
    }
    async function authorized(request,scope){
      const account=await identity(request)
      const {state}=await load(fair,undefined,scope)
      return {state,account,m:member(state,account)}
    }
    return {
      async publicGuide(){return portal((await load(fair,undefined,'guide')).state,now())},
      async session(request){
        const {state:{generation,epoch,revision},m}=await authorized(request,'session')
        return {fair,generation,epoch,revision,role:m.role}
      },
      async records(request,key,offset=0){
        const {state,account}=await authorized(request)
        return view(state,account,key,offset)
      },
      async attachment(request,id){
        const {state,m}=await authorized(request)
        const row=state.rows.find(r=>r.id===id&&r.module==='documents')
        check(row?.file&&visible(state,m,row),'Access denied')
        return storage.read(fair,'documents',row.file.digest)
      },
      async execute(request){
        const account=await identity(request)
        const cmd=await request.json()
        check(cmd.fair===fair,'Wrong fair')
        return commit({host:'cloud',account,now:now()},cmd)
      }
    }
  }
  return {create,boundary,backup,importCopy,recover}
}
