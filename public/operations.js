// Shared wire format. Hash JSON as transmitted, ignoring object key order.
export const protectedActions=['save','claim','reserve','release']
export async function digest(value){
  const json=JSON.stringify(value,(_,x)=>x && typeof x==='object' && !Array.isArray(x)
    ? Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])) : x)
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(json))
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}
export function fingerprint({revision,protocol,operationId,scope,generation,...intent}){
  return digest(intent)
}
