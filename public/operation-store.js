import {initial,change} from './platform.js'

// Both deployment models can use the same read/execute contract.
// The host selects a fair-specific repository before handling a command.
export function repository(storage,locks){
  const key=fair=>{
    const id=['pine-valley','cedar-county'][fair]
    if(!Number.isInteger(fair)||!id)throw Error('Unknown fair')
    return 'showday.operations.v1.'+id
  }
  const read=fair=>JSON.parse(storage.getItem(key(fair)))??initial()
  async function execute(fair,revision,command){
    if(!locks)throw Error('This browser needs Web Locks for local saves.')
    return locks.request(key(fair),()=>{
      const current=read(fair)
      if(current.revision!==revision)throw Error('This fair changed. Copy your draft and refresh.')
      const next=change(current,command)
      storage.setItem(key(fair),JSON.stringify(next))
      return next.revision
    })
  }
  return {key,read,execute}
}
