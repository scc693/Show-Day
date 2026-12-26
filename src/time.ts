import {requireThat} from './catalog.ts'

export function dateOK(s:string){
  return /^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().startsWith(s)
}
export function wallTime(ms:number,zone:string){
  const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,dateStyle:'short',timeStyle:'short',hourCycle:'h23'})
  return fmt.format(ms).replace(' ','T')
}
// Find valid offsets on both sides of a transition. Refuse ambiguous times.
export function instant(value:string,zone:string){
  requireThat(/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(value)&&dateOK(value.slice(0,10)),'Invalid local time')
  const naive=Date.parse(value+'Z')
  const candidates=new Set<number>()
  for(const probe of [naive-86400000,naive,naive+86400000]){
    const candidate=naive+probe-Date.parse(wallTime(probe,zone)+'Z')
    if(wallTime(candidate,zone)===value)candidates.add(candidate)
  }
  requireThat(candidates.size===1,'Choose an unambiguous time outside the daylight saving transition.')
  return [...candidates][0]
}
