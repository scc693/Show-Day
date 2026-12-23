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
  let trace
  function execute(sql,args){
    const results=d.prepare(sql).all(...args)
    if(trace){
      const plan=d.prepare('EXPLAIN QUERY PLAN '+sql).all(...args).map(r=>r.detail)
      // Resolve table and index root pages without recording bound values.
      const code=d.prepare('EXPLAIN '+sql).all(...args)
      const tables=new Set(code.filter(r=>['OpenRead','OpenWrite'].includes(r.opcode)).map(r=>trace.roots.get(r.p2)))
      trace.queries.push({tables:[...tables],plan,rows:results.length})
    }
    return results
  }
  async function measure(operation){
    const roots=new Map(d.prepare('SELECT rootpage,tbl_name FROM sqlite_schema WHERE rootpage>0').all().map(r=>[r.rootpage,r.tbl_name]))
    const queries=[]
    trace={roots,queries}
    try{
      const result=await operation()
      const bytes=result instanceof Response?(await result.clone().arrayBuffer()).byteLength:Buffer.byteLength(JSON.stringify(result))
      return {queries,statements:queries.length,rows:queries.reduce((n,q)=>n+q.rows,0),bytes}
    }finally{trace=null}
  }
  return {d,measure,prepare(sql){return {sql,args:[],async all(){return execute(sql,this.args)},bind(...args){this.args=args;return this}}},
    async batch(ops){
      d.exec('BEGIN')
      try{
        const out=ops.map(({sql,args})=>({results:execute(sql,args).map(x=>({...x}))}))
        d.exec('COMMIT')
        return out
      }catch(e){d.exec('ROLLBACK');throw e}
    }}
}
