import {test} from 'node:test'
import assert from 'node:assert/strict'
import {database} from './database.js'
import {snapshot,change,visible} from '../server/db.js'
import {catalog} from '../public/catalog.js'

const admin={id:'office',role:'admin'},dana={id:'dana',role:'judge'},sam={id:'sam',role:'judge'}
const category={division:'Adult',group:'Sewing',section:'Class 4 - Quilts'}
const quilt={...category,tag:'07002',person:'001',fullname:'Pat',address:'Here',entry:'Quilt',description:'Private',lot:'D. Paper Pieced / 2 · Lap'}
function fixture(){
  const db=database()
  let s
  const run=async(op,actor=admin)=>s=await change(db,actor,{revision:s?.revision||0,...op})
  return {db,run,get s(){return s}}
}
test('twenty entries across three departments, linked correction and duplicate',async()=>{
  const f=fixture()
  for(let i=0;i<20;i++){
    const group=['Sewing','Baking','Flowers and Horticulture'][i%3],section=Object.keys(catalog[group])[0]
    await f.run({action:'save',row:i?{...quilt,tag:String(10000+i),group,section,lot:catalog[group][section][0]}:quilt})
  }
  await assert.rejects(f.run({action:'save',row:quilt}),/already/)
  await f.run({action:'person',person:'001',fullname:'New',address:'Here'})
  const s=await snapshot(f.db)
  assert.equal(s.rows.length,20)
  assert.ok(s.rows.every(r=>r.fullname==='New'))
  assert.equal(s.rows.at(-1).tag,'07002')
})
