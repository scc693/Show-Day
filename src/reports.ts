import {rows,cents} from './domain.ts'
import type {Fair} from './domain.ts'

export function balances(s:Fair){
  const accounts=new Map<string,number>()
  for(const {data:d} of rows(s,'finance')){
    if(d.kind==='Expense')continue
    const sign=['Payment','Deposit'].includes(d.kind)?-1:1
    accounts.set(d.reference,(accounts.get(d.reference)||0)+sign*cents(d.amount))
  }
  return accounts
}
export function book(s:Fair,edition:string){
  const index=new Map(s.rows.filter(x=>x.edition===edition).map(x=>[x.id,x]))
  return [...index.values()].filter(x=>x.module==='exhibits').map(r=>{
    const person=index.get(r.data.exhibitor)!.data
    const category=index.get(r.data.category)!.data
    const award=r.status==='Released'?r.data.award:''
    return {tag:r.data.tag,number:person.number,exhibitor:person.name,category:category.name,lot:category.lot,
      entry:r.data.name,table:r.data.table,status:r.status,award,
      premium:award&&award!=='No award'?category.premium:'0.00'}
  }).sort((a,b)=>a.category.localeCompare(b.category)||a.tag.localeCompare(b.tag))
}
