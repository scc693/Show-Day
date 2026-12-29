import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {suiteStore} from '../server/suite.mjs'
import {objects} from '../server/objects.mjs'

export function fixture(){
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync(new URL('../server/001-suite.sql',import.meta.url),'utf8'))
  const db={
    prepare:text=>({bind:(...args)=>()=>({results:sql.prepare(text).all(...args)})}),
    async batch(statements){
      sql.exec('BEGIN')
      try{
        const results=statements.map(run=>run())
        sql.exec('COMMIT')
        return results
      }catch(error){sql.exec('ROLLBACK');throw error}
    }
  }
  const files=new Map()
  const client={
    async putObject({Key,Body}){files.set(Key,Body.slice())},
    async getObject({Key}){return {Body:{transformToByteArray:async()=>files.get(Key).slice()}}}
  }
  const store=suiteStore(db,objects(client,'synthetic'))
  const now=Date.UTC(2027,7,1)
  function api(fair,account='owner',tenant=fair){
    return store.boundary(fair,async()=>account?{account,fair:tenant}:null,()=>now)
  }
  return {store,api,files,sql,client}
}
export const request=cmd=>new Request('http://127.0.0.1/operations',{method:'POST',body:JSON.stringify(cmd)})
export const ticket={kind:'Day',method:'Cash',price:'10',uses:'1',code:'A1',validFrom:'2027-01-01',validTo:'2027-12-31'}
