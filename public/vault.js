// All writes run inside one IndexedDB transaction. No storage fallback or automatic retries.
const opened=new Promise((resolve,reject)=>{
  const request=indexedDB.open('showday.suite.v2',2)
  request.onupgradeneeded=()=>{
    for(const name of ['installations','archives','access','attachments'])
      if(!request.result.objectStoreNames.contains(name))request.result.createObjectStore(name)
  }
  request.onsuccess=()=>{request.result.onversionchange=()=>request.result.close();resolve(request.result)}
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
const stores=['installations','attachments']
function visitFiles(pair,visit){
  for(const replica of [pair.cloud,pair.site]){
    for(const row of replica.head.rows)if(row.file)visit(row.id,row.file)
    for(const {cmd} of replica.journal)if(cmd.change.file)visit(cmd.operation,cmd.change.file)
  }
}
// Existing installations migrate atomically on their next successful write.
function save(store,pair,method){
  const id=pair.cloud.head.id
  const seen=new Set()
  visitFiles(pair,(key,file)=>{
    if(!file.base64)return
    if(!seen.has(key))store('attachments').put(file.base64,[id,key])
    seen.add(key)
    delete file.base64
  })
  store('installations')[method](pair,id)
}
function load(store,then,id,include,done){
  then(store('installations').get(id),pair=>{
    if(!include)return done(pair)
    const missing=new Map()
    visitFiles(pair,(key,file)=>{
      if(file.base64||include!==true&&include!==key)return
      if(!missing.has(key))missing.set(key,[])
      missing.get(key).push(file)
    })
    if(!missing.size)return done(pair)
    for(const [key,files] of missing)then(store('attachments').get([id,key]),bytes=>{
      if(!bytes)throw Error('Missing attachment.')
      for(const file of files)file.base64=bytes
      missing.delete(key)
      if(!missing.size)return done(pair)
    })
  })
}
export const read=(id,include=false)=>tx(stores,'readonly',(store,then)=>load(store,then,id,include,pair=>pair))
export const create=pair=>tx(stores,'readwrite',store=>save(store,structuredClone(pair),'add'))
export const update=(id,fn,include=false)=>tx(stores,'readwrite',(store,then)=>{
  load(store,then,id,include,pair=>{
    fn(pair)
    save(store,pair,'put')
  })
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
