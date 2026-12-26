// The archive has no path to operational records. Preserve source bytes separately.
import {restore} from './backup.js'
import {recover,localArchiveLimit} from './fair.js'
import {unpack} from './package.js'

export async function decodeArchive(file,year){
  if(!/^\d{4}$/.test(year)||file.size>localArchiveLimit)throw Error('Check the year and file size.')
  const source=new Uint8Array(await file.arrayBuffer())
  const format=file.name.toLowerCase().split('.').pop()
  if(!['sdz','json','csv','zip'].includes(format))throw Error('Choose an original Show Day backup.')
  const data=['zip','csv'].includes(format)?{rows:restore(source,format==='zip'),decisions:[]}:
    recover(format==='sdz'?await unpack(source):JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(source)),{local:true})
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',source)),b=>b.toString(16).padStart(2,'0')).join('')
  return {id:digest,year,format,source,rows:data.rows,decisions:data.decisions}
}
export function searchArchive(files,query){
  const term=query.trim().toLowerCase()
  return files.flatMap(file=>file.rows.filter(row=>[file.year,row.fullname,row.person,row.tag,row.group,row.section,row.award]
    .join(' ').toLowerCase().includes(term)).map(row=>({year:file.year,...row,decisions:file.decisions.filter(d=>d.exhibit===row.id)})))
}
