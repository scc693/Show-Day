// All writes run inside one IndexedDB transaction. No storage fallback or automatic retries.
const opened=new Promise((resolve,reject)=>{
  const request=indexedDB.open('showday.suite.v2',1)
  request.onupgradeneeded=()=>{
    for(const name of ['installations','archives','access'])request.result.createObjectStore(name)
  }
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error)
})
export async function tx(names,mode,run){
  const db=await opened
  return new Promise((resolve,reject)=>{
    const t=db.transaction(names,mode)
    let result
    t.oncomplete=()=>resolve(result)
    t.onabort=()=>reject(t.error||Error('Transaction failed'))
    const store=name=>t.objectStore(name)
    function then(req,next){
      req.onsuccess=()=>{
        try{result=next(req.result)}
        catch(error){t.abort();reject(error)}
      }
    }
    run(store,then)
  })
}
export const list=()=>tx(['installations'],'readonly',(store,then)=>then(store('installations').getAll(),rows=>rows.map(({cloud})=>({id:cloud.head.id,name:cloud.head.name}))))
export const read=id=>tx(['installations'],'readonly',(store,then)=>then(store('installations').get(id),pair=>pair))
export const create=pair=>tx(['installations'],'readwrite',store=>store('installations').add(pair,pair.cloud.head.id))
export const update=(id,fn)=>tx(['installations'],'readwrite',(store,then)=>{
  const table=store('installations')
  then(table.get(id),pair=>{fn(pair);table.put(pair,id)})
})
export function archive(id,account,action,file){
  return tx(['installations','archives','access'],'readwrite',(store,then)=>{
    then(store('installations').get(id),pair=>{
      const {members}=pair[pair.cloud.head.authority].head
      if(!members.some(m=>m.account===account&&['Owner','Administrator'].includes(m.role)))throw Error('Access denied')
      store('access').add({account,action,at:Date.now()},[id,crypto.randomUUID()])
      const files=store('archives')
      if(action==='import')files.add(file,[id,file.id])
      else then(files.getAll(IDBKeyRange.bound([id,''],[id,'~'])),rows=>rows)
    })
  })
}
