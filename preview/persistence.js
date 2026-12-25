// The authenticated owner may simulate all roles. No preview data in browser storage.
export const environment='2.0 · Private test'
export const key=i=>'showday.preview.v2.'+i
const endpoint=i=>'/api/fairs/'+i
const channel=new BroadcastChannel('showday-preview')
async function read(i){
  const response=await fetch(endpoint(i),{redirect:'error',cache:'no-store'})
  if(!response.ok)throw Error('Unavailable')
  return response.json()
}
const cache=await Promise.all([read(0),read(1)])
export const load=i=>structuredClone(cache[i].state)
channel.onmessage=async ({data:i})=>{
  if(i!==0&&i!==1)return
  try{
    const next=await read(i)
    if(next.revision>cache[i].revision){
      cache[i]=next
      window.dispatchEvent(new StorageEvent('storage',{key:key(i)}))
    }
  }catch{location.reload()}
}
export async function persist(i,state){
  const revision=cache[i].revision
  const body=JSON.stringify({state,revision})
  document.body.inert=true
  try{
    const response=await fetch(endpoint(i),{method:'PUT',redirect:'error',
      headers:{'Content-Type':'application/json'},body})
    if(!response.ok)throw Error('Save failed')
    cache[i]={state:structuredClone(state),revision:revision+1}
    channel.postMessage(i)
  }catch(error){
    alert('Save could not be confirmed. Reloading the latest 2.0 data. Check your change before trying again.')
    location.reload()
    throw error
  }finally{document.body.inert=false}
}
