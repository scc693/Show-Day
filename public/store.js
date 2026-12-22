import {local} from './local.js'

async function remote(op) {
  let response,result
  try {
    response=await fetch('/api/desk',op?{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(op),signal:AbortSignal.timeout(20000)}:{cache:'no-store'})
    result=await response.json()
    if(response.status>=500) throw Error()
  } catch {
    throw Error(op?'Outcome unknown. Refresh and look up the record before retrying.':'Shared desk unavailable. Check sign-in and connection.')
  }
  if(!response.ok) throw Object.assign(Error(result.error),{status:response.status})
  return result
}

export function createStore(shared,actor) {
  let busy=false,blocked=false,state
  async function run(op) {
    if(busy) throw Error('Wait for the pending request.')
    if(op && blocked) throw Error('Refresh and review saved records first.')
    busy=true
    try {
      const request=op?{...op,revision:state.revision,protocol:4}:null
      state=await (shared?remote(request):local(request,actor))
      blocked=false
      return state
    } catch(e) {
      if(e.status===409 || e.status===403 || /Outcome unknown|another tab/.test(e.message)) blocked=true
      throw e
    } finally {busy=false}
  }
  return {load:()=>run(),refresh:()=>run(),submit:run,get busy(){return busy}}
}
