import {scope,value,placements,ribbons} from './rules.js'

export function reconcile(rows) {
  const byClass=new Map(),byPerson=new Map()
  for(const r of rows){
    const key=scope(r)
    if(!byClass.has(key)) byClass.set(key,{division:r.division,group:r.group,section:r.section,
      entries:0,unjudged:0,withdrawn:0,missing:0,top:0,middle:0,third:0,noAward:0,potentialUSD:0})
    const c=byClass.get(key)
    const p=byPerson.get(r.person)||{person:r.person,entries:0,winners:0,noAward:0,unjudged:0,withdrawn:0,missing:0,potentialUSD:0}
    byPerson.set(r.person,p)
    c.entries++
    p.entries++
    if(r.status==='Withdrawn' || r.status==='Missing'){
      const bucket=r.status==='Withdrawn'?'withdrawn':'missing'
      c[bucket]++
      p[bucket]++
      continue
    }
    c.potentialUSD+=value(r)
    p.potentialUSD+=value(r)
    if(!r.award) {
      c.unjudged++
      p.unjudged++
    } else if(r.award==='No award'){
      c.noAward++
      p.noAward++
    } else {
      const index=(r.division==='Youth'?ribbons:placements).indexOf(r.award)
      c[['top','middle','third'][index]]++
      p.winners++
    }
  }
  return {classes:[...byClass.values()],people:[...byPerson.values()].sort((a,b)=>a.person.localeCompare(b.person,'en',{numeric:true}))}
}
