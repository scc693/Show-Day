// Inject an authenticated S3-compatible B2 client with promise-based methods.
// Only the server holds the bucket and client. Verify writes before publishing a reference.
const bytes=new TextEncoder()
export async function hash(data){
  const digest=await crypto.subtle.digest('SHA-256',typeof data==='string'?bytes.encode(data):data)
  return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')
}
export function objects(client,bucket){
  const key=(fair,kind,digest)=>{
    if(!/^[a-f0-9-]{36}$/.test(fair)||!['documents','backups'].includes(kind)||!/^[a-f0-9]{64}$/.test(digest))
      throw Error('Invalid object reference')
    return {Bucket:bucket,Key:'suite/v1/'+fair+'/'+kind+'/'+digest}
  }
  async function read(fair,kind,digest){
    const {Body}=await client.getObject(key(fair,kind,digest))
    const data=await Body.transformToByteArray()
    if(await hash(data)!==digest)throw Error('Damaged object')
    return data
  }
  async function put(fair,kind,data){
    const digest=await hash(data)
    await client.putObject({...key(fair,kind,digest),Body:data,ContentType:'application/octet-stream'})
    await read(fair,kind,digest)
    return digest
  }
  return {read,put}
}
