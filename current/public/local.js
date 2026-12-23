import {apply,check} from './rules.js'

const open=()=>new Promise((resolve,reject)=>{
  const q=indexedDB.open('showday-practice',1)
  q.onupgradeneeded=()=>q.result.createObjectStore('fair')
  q.onsuccess=()=>resolve(q.result)
  q.onerror=()=>reject(q.error)
})
// Use a single read/write transaction so two tabs cannot pass the same revision.
export async function local(op) {
  const db=await open()
  try {
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('fair',op?'readwrite':'readonly')
      const store=tx.objectStore('fair')
      const data=store.get('benewah'), version=store.get('revision')
      let state
      tx.oncomplete=()=>resolve(state)
      tx.onabort=()=>reject(tx.error||new Error('Browser storage unavailable.'))
      version.onsuccess=()=>{
        try {
          const rows=data.result||[]
          const revision=version.result||0
          state={rows,revision,role:'admin'}
          if(!op) return
          check(revision===op.revision,'Desk changed in another tab. Refresh first.')
          state.rows=op.action==='reset'?[]:apply(rows,op,'admin')
          state.revision++
          store.put(state.rows,'benewah')
          store.put(state.revision,'revision')
        } catch(e){reject(e);tx.abort()}
      }
    })
  } finally {db.close()}
}
