import {install,append} from './replica.ts'
import type {Installation} from './replica.ts'
import {provision,uid} from './domain.ts'
import {requireThat as check} from './catalog.ts'

// A verified, offline checkpoint. Never promote the old writer or replay pending requests.
const encoder=new TextEncoder()
async function digest(payload:string){
  const hash=await crypto.subtle.digest('SHA-256',encoder.encode(payload))
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
}
export async function snapshot(pair:Installation){
  check(pair.online&&pair.cloud.head.authority==='cloud'&&!pair.pending.length,'Reconcile and return to cloud before backup.')
  check(JSON.stringify(pair.cloud)===JSON.stringify(pair.site),'Verify both replicas before backup.')
  const payload=JSON.stringify({...pair.cloud,review:pair.review})
  return {format:'show-day/2.0-lab',payload,digest:await digest(payload)}
}
export async function restoreCopy(file:{format:string,payload:string,digest:string}){
  check(file.format==='show-day/2.0-lab'&&typeof file.payload==='string'&&await digest(file.payload)===file.digest,'Damaged or incompatible backup.')
  const {base,head,journal,review}=JSON.parse(file.payload)
  const pristine=provision(base.name,base.zone,base.editions[0].name,'practice',base.enabled)
  pristine.id=base.id
  pristine.generation=base.generation
  pristine.edition=pristine.editions[0].id=base.edition
  check(JSON.stringify(base)===JSON.stringify(pristine),'Unexpected initial state.')
  const source=install(pristine).cloud
  for(const entry of journal)append(source,entry)
  check(source.head.authority==='cloud'&&JSON.stringify(source.head)===JSON.stringify(head),'Could not reconcile backup.')
  // Restore into a distinct workspace. Rebuild the journal with a fresh generation and fair ID.
  pristine.id=uid()
  pristine.generation=uid()
  pristine.name='Recovered · '+pristine.name.slice(0,200)
  const copy=install(pristine)
  for(const entry of journal){
    entry.cmd.fair=pristine.id
    entry.cmd.generation=pristine.generation
    append(copy.cloud,entry)
  }
  check(Array.isArray(review),'Invalid review queue.')
  copy.review=review
  if(source.head.brand){
    const {command}=await import('./domain.ts')
    const cmd=command(copy.cloud.head,{type:'brand',brand:{...source.head.brand,name:'Recovered · '+source.head.name.slice(0,200)}})
    append(copy.cloud,{ctx:{account:'practice',host:'cloud',now:Date.now()},cmd})
  }
  copy.site=structuredClone(copy.cloud)
  return copy
}
