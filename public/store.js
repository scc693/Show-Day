import {local} from './local.js'
import {fingerprint,protectedActions} from './operations.js'

const paper='Paper log required'
const instructions='1. Record the action and time on a numbered sheet. 2. Give it to the office. 3. Reconcile before entering it again.'
const issue=(message,stage)=>Object.assign(Error(message),{stage})
const unknown=()=>issue('Outcome unknown. Refresh to check the save.','Checking save')
const retryWindow=24*60*60*1000

async function remote(op,lookup=false,path=null){
  let response,result
  try{
    response=await fetch(path || (lookup?'/api/receipt':'/api/desk'),{
      cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(lookup || path?4000:20000),
      headers:{'X-Show-Day-View':'current',...(op?{'Content-Type':'application/json'}:{})},
      ...(op?{method:'POST',body:JSON.stringify(op)}:{})
    })
    if(response.status===403 || response.status===401)
      throw Object.assign(Error('Access denied. Sign in again.'),{status:403})
    if(response.type==='opaqueredirect' || response.redirected || response.status>=300 && response.status<400)throw Object.assign(Error('Sign in again.'),{status:403})
    if(response.status>=500)throw Error()
    result=await response.json()
  }catch(e){
    if(e.status===403)throw e
    throw op?unknown():Error('Shared desk unavailable. Check sign-in and connection.')
  }
  if(!response.ok && ![400,409,413,422].includes(response.status))throw unknown()
  if(!response.ok)throw Object.assign(Error(result.error),{status:response.status})
  if(!result.scope || !result.generation || !result.role || (!path && !op?.decisionOnly && !Array.isArray(result.rows)))throw unknown()
  return result
}

// Origin-scoped storage, one key per operation so tabs cannot overwrite one
// another. No form bodies, identity fields, tokens or practice database.
const prefix=scope=>'showday:5:'+scope+':'
const key=ref=>prefix(ref.scope)+ref.operationId
function pending(scope){
  try{
    return Object.keys(localStorage).filter(k=>k.startsWith(prefix(scope))).map(k=>{
      const ref=JSON.parse(localStorage.getItem(k))
      if(ref.scope!==scope || key(ref)!==k || !protectedActions.includes(ref.action) ||
        !Number.isFinite(ref.started) || !/^[a-f0-9]{64}$/.test(ref.fingerprint))throw Error()
      return ref
    })
  }catch{throw issue(instructions,paper)}
}
function remember(ref){
  try{
    const data=JSON.stringify(ref)
    localStorage.setItem(key(ref),data)
    if(localStorage.getItem(key(ref))!==data)throw Error()
  }catch{throw issue(instructions,paper)}
}
function forget(ref){
  try{localStorage.removeItem(key(ref))}catch{throw issue(instructions,paper)}
}
function matches(result,ref){
  const a=result.ack
  return result.scope===ref.scope && result.generation===ref.generation &&
    a?.operationId===ref.operationId && a.action===ref.action && a.fingerprint===ref.fingerprint &&
    a.revision===ref.revision+1 && a.revision<=result.revision && Number.isFinite(Date.parse(a.time)) && !!a.zone
}

export function createStore(shared,actor){
  let busy=false,blocked=false,state,ack,notice,uncertain,canRetry=false
  function accept(result,ref){
    if(!matches(result,ref))throw unknown()
    if(ref.fingerprint)forget(ref)
    ack=result.ack
    delete result.ack
    state=result
    uncertain=notice=null
  }
  async function check(ref){
    uncertain=ref
    canRetry=false
    if(ref.generation!==state.generation)
      throw issue('Database replaced. Ask the office to reconcile the old operation.','Needs review')
    if(ref.stopped)throw issue('Previous request denied or rejected. Ask the office to reconcile.','Needs review')
    for(const delay of [0,250,750]){
      if(delay)await new Promise(resolve=>setTimeout(resolve,delay+Math.random()*150))
      try{
        const result=await remote(ref,true)
        if(result.ack)return accept(result,ref)
        if(result.scope!==ref.scope || result.generation!==ref.generation)throw unknown()
        state=result
        canRetry=ref.revision===result.revision
      }catch(e){
        canRetry=false
        if(e.status)throw e
        if(e.stage===paper)throw e
      }
    }
    // Absence is not failure. Only a user-confirmed, identical check-in
    // may be sent again, with its original revision and operation ID.
    throw issue('No confirmation yet. '+instructions,paper)
  }
  async function refresh(){
    // No retry may rely on a lookup from before a failed refresh.
    canRetry=false
    state=await remote()
    uncertain=notice=null
    try{
      for(const ref of pending(state.scope))await check(ref)
    }catch(e){
      if(e.status===403){
        if(uncertain){
          uncertain.stopped=true
          try{remember(uncertain)}catch{} // Access denial must still clear the workspace.
        }
        throw e
      }
      ack=null
      notice={stage:e.stage||'Needs review',message:e.message,action:uncertain?.action||'Shared desk'}
    }
  }
  async function submit(op){
    const {revision,scope,generation}=state
    const durable=protectedActions.includes(op.action)
    if(!durable && uncertain)throw issue('Resolve the previous save with the office first.','Needs review')
    let ref={operationId:crypto.randomUUID(),protocol:5,action:op.action,revision,scope,generation}
    if(durable){
      ref.fingerprint=await fingerprint(op)
      ref.started=Date.now()
      const outstanding=pending(scope)
      if(uncertain && !outstanding.length)throw issue('Reference changed. Refresh before continuing.','Needs review')
      if(outstanding.length){
        const age=ref.started-uncertain?.started
        if(!canRetry || outstanding.length!==1 || outstanding[0].operationId!==uncertain?.operationId ||
          op.action!=='save' || op.original || uncertain.fingerprint!==ref.fingerprint ||
          generation!==uncertain.generation || !(age>=0 && age<=retryWindow) || notice?.stage!==paper)
          throw issue('Unconfirmed operation. Refresh and ask the office to reconcile before continuing.','Needs review')
        ref=uncertain
      }
      canRetry=false
      remember(ref)
    }
    const request={...op,operationId:ref.operationId,protocol:5,revision:ref.revision,scope,generation}
    try{
      if(state.role==='judge' && ['draft','submit'].includes(op.action))request.decisionOnly=true
      const result=await remote(request)
      if(request.decisionOnly && !Array.isArray(result.rows)){
        if(!matches(result,ref) || result.role!==state.role || result.revision!==revision+1 ||
          result.decision?.exhibit!==op.id || !state.rows.some(r=>r.id===op.id))throw unknown()
        accept({...state,revision:result.revision,ack:result.ack,
          decisions:[...state.decisions.filter(d=>d.exhibit!==op.id),result.decision]},ref)
      }else accept(result,ref)
    }catch(e){
      if(!durable && !e.status){
        blocked=true
        throw issue('Outcome unknown. This action has no receipt. '+instructions,paper)
      }
      if(durable){
        if(e.status && ref!==uncertain && e.status!==403)forget(ref)
        else{
          uncertain=ref
          if(e.status){
            ref.stopped=true
            try{remember(ref)}catch(storageError){if(e.status!==403)throw storageError}
          }
        }
      }
      throw e
    }
  }
  async function run(op){
    if(busy)throw Error('Wait for the pending request.')
    if(op && (blocked || !state))throw Error('Refresh and review saved records first.')
    busy=true
    ack=null
    try{
      if(!shared)state=await local(op?{...op,revision:state.revision}:null,actor)
      else if(op)await submit(op)
      else await refresh()
      blocked=false
      return state
    }catch(e){
      if(!op || e.status===409 || e.status===403 || e.stage==='Checking save' || /another tab/.test(e.message))blocked=true
      if(e.status===403)state=uncertain=notice=null
      throw e
    }finally{busy=false}
  }
  function reconcile(){
    if(busy || !notice || !uncertain)return
    forget(uncertain)
    uncertain=notice=null
    blocked=true
  }
  // Background reads never submit an intent or settle a pending receipt.
  let reading=false
  async function read(path){
    // A stale form blocks writes, but permission checks must continue.
    const poll=path.split('?')[0]==='/api/revision'
    if(!shared || !state || busy || reading || uncertain || (blocked && !poll))return
    const base=state
    reading=true
    try{
      const data=await remote(null,false,path)
      if(state!==base || busy || uncertain)return
      if(data.assigned===false || data.scope!==base.scope || data.role!==base.role || data.generation!==base.generation)
        throw Object.assign(Error('Assignment, sign-in or database changed. Reload and reconcile with the office.'),{status:403})
      if(blocked)return
      if(!Number.isSafeInteger(data.revision))throw Error('Invalid revision.')
      if(data.revision!==base.revision){
        blocked=true
        throw Object.assign(Error('Another station saved changes. Refresh before saving.'),{status:409})
      }
      return data
    }catch(e){
      if(state!==base || busy || uncertain)return
      if(e.status===403){
        state=null
        blocked=true
      }
      throw e
    }finally{reading=false}
  }
  async function log(base,table,exhibit){
    const records=[]
    const path='/api/log?table='+table+(exhibit?'&exhibit='+encodeURIComponent(exhibit):'')
    let after=0,total
    do{
      if(base!==state)throw Error('Desk changed. Refresh and try again.')
      const page=await read(path+'&after='+after)
      if(!page || base!==state)throw Error('Log unavailable. Refresh and try again.')
      if(!after)total=page.total
      if(!Array.isArray(page.records) || page.records.length>250 ||
        (page.next!==null && (!Number.isSafeInteger(page.next) || page.next<=after || page.records.length!==250)))
        throw Error('Incomplete log.')
      records.push(...page.records)
      after=page.next
    }while(after!==null)
    if(!exhibit && records.length!==total)throw Error('Incomplete log.')
    return records
  }
  return {read,log,reconcile,load:()=>run(),refresh:()=>run(),submit:run,get ack(){return ack},get notice(){return notice},
    get unresolved(){return !!uncertain},get busy(){return busy}}
}
