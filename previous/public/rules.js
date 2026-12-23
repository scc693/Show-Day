import {catalog} from './catalog.js'

export const fields = ['tag','division','group','section','lot','entry','description','person','fullname','address']
export const placements = ['First','Second','Third']
export const ribbons = ['Blue','Red','White']
export const identity = ['tag','person','division','group','section','lot']
export const sample = {
  '01 · Horticulture': {Vegetables:['01 · Carrots','02 · Potatoes'], Fruit:['01 · Apples','02 · Pears']},
  '02 · Home arts': {Baking:['01 · Bread','02 · Cookies'], Textiles:['01 · Quilt','02 · Scarf']}
}
export const catalogFor = d => ['Open','Junior'].includes(d) ? sample : catalog
export const choices = d => d==='Youth' ? ribbons : [...placements,'No award']
export const changesResult = (a,b) => !!a?.award && identity.some(k=>a[k]!==b[k])
export const scope = r => JSON.stringify([r.division,r.group,r.section])
export const label = r => r.award || 'Unjudged'
export const value = r => ["Adult","Youth"].includes(r.division) ? ({First:3,Second:2,Third:1,Blue:3,Red:2,White:1}[r.award]||0) : 0

export function check(ok,message) {
  if(!ok) throw new Error(message)
}
function validateRow(r) {
  check(r && fields.every(k=>typeof r[k]==='string' && r[k].trim()===r[k] && r[k] && !/[\x00-\x1f\x7f]/.test(r[k])), 'Complete all fields with single-line text.')
  check(/^\d{5}$/.test(r.tag) && /^\d{1,10}$/.test(r.person),'Check tag and exhibitor numbers.')
  check(r.fullname.length<=64 && r.address.length<=100 && r.entry.length<=48 && r.description.length<=120,'Field too long.')
  check(['Youth','Adult','Open','Junior'].includes(r.division),'Unknown division.')
  const book=catalogFor(r.division)
  check(Object.hasOwn(book,r.group) && Object.hasOwn(book[r.group],r.section) &&
    book[r.group][r.section].includes(r.lot),'Unknown fairbook category.')
  check(r.group!=='Youth' || r.division==='Youth','Choose the Youth division.')
  check(r.group!=='Photography' || r.division==='Adult','Use Youth → Class 5 for youth photography.')
  check(r.award==='' || choices(r.division).includes(r.award),'Invalid result for division.')
}

export function validate(rows) {
  check(Array.isArray(rows) && rows.length<=2500,'Maximum 2,500 practice entries per fair.')
  const tags=new Set(), people=new Map(), awards=new Set(), counts=new Map(), categories=new Set()
  for(const r of rows) {
    validateRow(r)
    check(!tags.has(r.tag),'Tag already checked in.')
    tags.add(r.tag)
    const p=people.get(r.person)
    check(!p || (p.fullname===r.fullname && p.address===r.address),'Conflicting exhibitor details. Use Edit exhibitor.')
    people.set(r.person,r)
    const key=scope(r)+':'+r.person
    if(r.division==='Youth' || r.group==='Antlers & Wildlife') {
      check(!categories.has(key+':'+r.lot),'One entry per exhibitor in this category.')
      categories.add(key+':'+r.lot)
    }
    if(r.division==='Adult' && placements.includes(r.award)) {
      const position=scope(r)+':'+r.award
      check(!awards.has(position),'That place is taken in this class. Review the existing award.')
      awards.add(position)
      counts.set(key,(counts.get(key)||0)+1)
      check(counts.get(key)<=2,'Two awards per exhibitor per adult class.')
    }
  }
  return rows
}
function pick(row) {
  return Object.fromEntries(fields.map(k=>[k,row[k]]))
}
export function allowed(role,action) {
  const rights={admin:['save','person','award','restore'],desk:['save','person'],judge:['award']}
  return Object.hasOwn(rights,role) && rights[role].includes(action)
}
// Use the same transitions at the desk and on the server. Never accept an
// award from the check-in form or a replacement collection on a normal edit.
export function apply(rows,op,role) {
  check(allowed(role,op.action),'Action unavailable to this role.')
  const old=rows.find(r=>r.tag===op.original)
  switch(op.action) {
    case 'save': {
      check(!op.original || old,'Original tag missing. Refresh first.')
      const row=pick(op.row)
      if(old && old.person===row.person)
        check(old.fullname===row.fullname && old.address===row.address,'Use Edit exhibitor to change contact details.')
      const clear=changesResult(old,row)
      check(!clear || (op.clear===true && role==='admin'),'An administrator must confirm clearing this result.')
      row.award=clear?'':old?.award||''
      return validate([row,...rows.filter(x=>x!==old)])
    }
    case 'person':
      check(rows.some(r=>r.person===op.person),'Unknown exhibitor.')
      return validate(rows.map(r=>r.person===op.person ? {...r,fullname:op.fullname,address:op.address}:r))
    case 'award':
      check(old,'Tag missing. Refresh first.')
      return validate(rows.map(r=>r===old ? {...r,award:op.award}:r))
    case 'restore':
      check(!rows.length,'Restore requires an empty desk. Existing entries are protected.')
      check(Array.isArray(op.rows) && op.rows.length>0,'Empty backup.')
      return validate(op.rows.map(r=>({...pick(r),award:r.award})))
  }
}
