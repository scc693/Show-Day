import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
export function migrate(d){
  for(const name of ['0002_operations','0003_decisions','0004_vendors','0005_receipts'])d.exec(readFileSync('migrations/'+name+'.sql','utf8'))
}
export function database(upgrade=true){
  const d=new DatabaseSync(':memory:')
  const schema=readFileSync('migrations/0001_fair.sql','utf8')
  d.exec(schema)
  d.exec(schema)
  if(upgrade)migrate(d)
  return {d,prepare(sql){return {sql,args:[],async all(){return d.prepare(sql).all()},bind(...args){this.args=args;return this}}},
    async batch(ops){
      d.exec('BEGIN')
      try{
        const out=ops.map(({sql,args})=>({results:d.prepare(sql).all(...args).map(x=>({...x}))}))
        d.exec('COMMIT')
        return out
      }catch(e){d.exec('ROLLBACK');throw e}
    }}
}
