import {initial,transition,visible} from './fair.js'
import {check} from './rules.js'

const open=()=>new Promise((resolve,reject)=>{
  const q=indexedDB.open('showday-practice',2)
  q.onblocked=()=>reject(Error('Close older Show Day tabs, then refresh.'))
  q.onupgradeneeded=()=>{
    const store=q.transaction.db.objectStoreNames.contains('fair')?
      q.transaction.objectStore('fair'):q.result.createObjectStore('fair')
    const rows=store.get('benewah'),revision=store.get('revision')
    revision.onsuccess=()=>{
      store.put(initial(rows.result,revision.result),'workspace')
      store.delete('benewah')
      store.delete('revision')
    }
  }
  q.onsuccess=()=>resolve(q.result)
  q.onerror=()=>reject(q.error)
})
export async function local(op,actor={role:'admin',id:'practice'}) {
  const db=await open()
  try {
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('fair',op?'readwrite':'readonly')
      const store=tx.objectStore('fair'),q=store.get('workspace')
      let result
      tx.oncomplete=()=>resolve(result)
      tx.onabort=()=>reject(tx.error||Error('Browser storage unavailable.'))
      q.onsuccess=()=>{
        try {
          let s=q.result
          if(op){
            check(s.revision===op.revision,'Desk changed in another tab. Refresh first.')
            s=op.action==='reset' && actor.role==='admin'?initial([],s.revision+1):transition(s,actor,op,{local:true})
            store.put(s,'workspace')
          }
          result=visible(s,actor)
        }catch(e){reject(e);tx.abort()}
      }
    })
  } finally {db.close()}
}
