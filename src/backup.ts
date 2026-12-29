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
export function checkSize(bytes:number){
  check(bytes<=128*1024*1024,'Backup exceeds 128 MiB.')
}
export async function snapshot(pair:Installation){
  check(pair.online&&pair.cloud.head.authority==='cloud'&&!pair.pending.length,'Reconcile and return to cloud before backup.')
  check(JSON.stringify(pair.cloud)===JSON.stringify(pair.site),'Verify both replicas before backup.')
  const {base,journal,head}=pair.cloud
  const payload=JSON.stringify({base,journal,headDigest:await digest(JSON.stringify(head)),review:pair.review})
  const file={format:'show-day/2.0-journal',payload,digest:await digest(payload)}
  checkSize(encoder.encode(JSON.stringify(file,null,2)).length)
  return file
}
export async function restoreCopy(file:{format:string,payload:string,digest:string}){
  const legacy=file.format==='show-day/2.0-lab'
  checkSize(encoder.encode(JSON.stringify(file)).length)
  check((legacy||file.format==='show-day/2.0-journal')&&typeof file.payload==='string'&&await digest(file.payload)===file.digest,'Damaged or incompatible backup.')
  const {base,head,headDigest,journal,review}=JSON.parse(file.payload)
  const pristine=provision(base.name,base.zone,base.editions[0].name,'practice',base.enabled)
  pristine.id=base.id
  pristine.generation=base.generation
  pristine.edition=pristine.editions[0].id=base.edition
  check(JSON.stringify(base)===JSON.stringify(pristine),'Unexpected initial state.')
  const source=install(pristine).cloud
  for(const entry of journal){
    const {cmd}=entry
    if(cmd.change.type==='scan'&&cmd.change.code.trim().length<=24){
      const code=cmd.change.code.trim().toUpperCase()
      const pass=source.head.rows.find(r=>r.module==='tickets'&&r.edition===source.head.edition&&r.data.code===code)
      check(pass,'Missing historical pass.')
      cmd.change.code=pass.id
    }
    append(source,entry)
  }
  check(source.head.authority==='cloud'&&(legacy?JSON.stringify(source.head)===JSON.stringify(head):
    await digest(JSON.stringify(source.head))===headDigest),'Could not reconcile backup.')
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
