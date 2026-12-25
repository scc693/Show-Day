import {el,button,box,title,save,tell,field} from './workspace.js'
import {pack,unpack} from './package.js'
import {archive,csv,restore,maxBytes} from './backup.js'
import {full,recover,sharedArchiveLimit,localArchiveLimit} from './fair.js'
import {reconcile} from './reports.js'
import {value,fields,label} from './rules.js'
import {station} from './records.js'

function download(name,content){
  const href=URL.createObjectURL(new Blob([content]))
  el('a','',{href,download:name}).click()
  setTimeout(()=>URL.revokeObjectURL(href),10000)
}
export function backups(s,shared){
  const file=el('input','',{type:'file',accept:'.csv,.zip,.json,.sdz',ariaLabel:'Backup file'})
  const archiveData=full(s)
  const json=JSON.stringify(archiveData)
  const bytes=new TextEncoder().encode(json).length
  const size=el('p','Full JSON · '+(bytes/1024/1024).toFixed(2)+' MiB · '+s.rows.length+' exhibits')
  if(bytes>sharedArchiveLimit)size.append(el('strong',bytes>localArchiveLimit?
    ' · Over 12 MiB. Preserve the original workspace and contact the office before continuing.':
    ' · Local recovery only. Use an empty browser profile on a trusted computer. Shared restore is limited to 6 MiB.'))
  const card=box(title('Private backups'),size,el('p','Unencrypted. Store privately. Keep full JSON for records and application history. Receipts and sign-in settings are separate. Restored staff must be linked and activated again.'),
    button('Compressed backup',async()=>{
      try{download('show-day-r'+s.revision+'.sdz',await pack(archiveData))}
      catch(e){tell(e.message)}
    }),
    button('Full backup',()=>{
      try{
        recover(archiveData,{local:true})
        download('show-day-v04-r'+s.revision+'.json',json)
      }catch(e){tell(e.message)}
    }),el('p','Legacy files contain exhibits, exhibitors and official results only.'),
    button('Legacy CSV',()=>download('show-day-v03.csv',csv(s.rows)),'mint'),
    button('Legacy ZIP',()=>download('show-day-v03.zip',archive(new TextEncoder().encode(csv(s.rows)))),'mint'))
  if(shared && !s.canRestore){
    card.append(el('p','Shared restore is disabled here. Rehearse in an empty local profile or an isolated recovery workspace.'))
    return [card]
  }
  card.append(title('Restore to an empty isolated workspace'),file,button('Restore backup',async()=>{
      try{
        const f=file.files[0]
        if(!f)throw Error('Select a backup.')
        const isJSON=/\.json$/i.test(f.name)
        const limit=isJSON && !shared?localArchiveLimit:maxBytes
        if(f.size>limit)throw Error('Select a backup up to '+limit/1024/1024+' MiB.')
        const data=/\.sdz$/i.test(f.name)?{action:'recover',archive:await unpack(new Uint8Array(await f.arrayBuffer()))}:
          isJSON?{action:'recover',archive:JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()))}:
          {action:'restore',rows:restore(new Uint8Array(await f.arrayBuffer()),/\.zip$/i.test(f.name))}
        const rows=data.rows||recover(data.archive,{local:!shared}).rows
        if(confirm('Restore '+rows.length+' exhibits into this empty workspace?'))save(data,'Restored')
      }catch(e){tell(e.message)}
    }))
  if(!shared)card.append(button('Clear local workspace',()=>{
    if(confirm('Erase all local exhibits, results, staffing, locations, vendors and history on this browser?') &&
      prompt('Type CLEAR to erase all local data')==='CLEAR')save({action:'reset'})
  },'gold'))
  return [card]
}
export function books(s){
  const filters=el('form'),out=el('div','',{className:'agenda'})
  const query=field(filters,'search','Search','search','',false)
  const dept=field(filters,'department','Department',['All',...new Set(s.rows.map(r=>r.group))])
  const result=field(filters,'result','Result',['All','Judged','Winners','No award','Unjudged','Missing','Withdrawn'])
  filters.onsubmit=e=>e.preventDefault()
  function render(){
    const list=s.rows.filter(r=>(dept.value==='All'||dept.value===r.group) &&
      (result.value==='All'||label(r)===result.value||result.value==='Judged' && r.award||result.value==='Winners' && r.award && r.award!=='No award') &&
      fields.some(k=>r[k].toLowerCase().includes(query.value.toLowerCase())))
    const {classes,people}=reconcile(list)
    const rows=list.map(r=>({...r,station:station(s,r.station),result:label(r),potentialUSD:value(r)}))
    function exportRows(name,data,cols=Object.keys(data[0]||{})){
      const item=button(name+' CSV',()=>download(name+'.csv',csv(data,cols)),'mint')
      item.disabled=!data.length
      return item
    }
    out.replaceChildren(title(list.length+' exhibits · '+people.length+' exhibitors · $'+people.reduce((n,p)=>n+p.potentialUSD,0)+' estimated'),
      button('Print book',()=>print()),exportRows('Awards',rows,[...fields.filter(k=>!['fullname','address'].includes(k)),'award','status','station','result','potentialUSD']),
      exportRows('Classes',classes),exportRows('Exhibitors',people),
      ...classes.map(c=>box(title([c.division,c.group,c.section].join(' · ')),
        el('p',[c.entries+' entries',c.unjudged+' unjudged',c.missing+' missing',c.withdrawn+' withdrawn',c.top+' first / blue',c.middle+' second / red',c.third+' third / white',c.noAward+' no award'].join(' · ')))),
      ...rows.map(r=>box(title(r.tag+' · '+r.result),el('p',[r.person,r.fullname,r.entry,r.section,r.lot,r.station,r.status].join(' · ')))))
  }
  filters.oninput=render
  render()
  return [filters,out]
}
