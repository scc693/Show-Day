import {localArchiveLimit,recover,sharedArchiveLimit} from './fair.js'

// SDZ1, SHA-256 of uncompressed UTF-8 JSON, one gzip stream.
// Integrity detects accidental corruption. This is not an authenticated export.
const magic=new TextEncoder().encode('SDZ1')
const header=36
async function transform(bytes,codec,limit){
  const reader=new Blob([bytes]).stream().pipeThrough(codec).getReader()
  const parts=[]
  let length=0
  for(;;){
    const {done,value}=await reader.read()
    if(done)break
    length+=value.length
    if(length>limit){
      await reader.cancel()
      throw Error('Backup exceeds the size limit.')
    }
    parts.push(value)
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer())
}
export async function pack(archive){
  recover(archive,{local:true})
  const raw=new TextEncoder().encode(JSON.stringify(archive))
  const compressed=await transform(raw,new CompressionStream('gzip'),sharedArchiveLimit-header)
  const bytes=new Uint8Array(header+compressed.length)
  bytes.set(magic)
  bytes.set(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),4)
  bytes.set(compressed,header)
  return bytes
}
async function decode(bytes){
  if(!(bytes instanceof Uint8Array) || bytes.length<=header || bytes.length>sharedArchiveLimit ||
    !magic.every((b,i)=>bytes[i]===b))throw Error('Invalid backup package or version.')
  const raw=await transform(bytes.subarray(header),new DecompressionStream('gzip'),localArchiveLimit)
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',raw))
  if(!digest.every((b,i)=>bytes[i+4]===b))throw Error('Backup integrity check failed.')
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))
}
export async function unpackForRecovery(bytes){
  return recover(await decode(bytes),{local:true})
}
export async function unpack(bytes){
  const archive=await decode(bytes)
  recover(archive,{local:true})
  return archive
}
