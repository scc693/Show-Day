import {DatabaseSync} from 'node:sqlite'
import {schema} from './repository.mjs'
export {d1,repository} from './repository.mjs'
export function sqlite(path=':memory:'){
  const db=new DatabaseSync(path)
  db.exec(schema)
  return {
    close:()=>db.close(),
    all:async(sql,...args)=>db.prepare(sql).all(...args),
    run:async(sql,...args)=>db.prepare(sql).run(...args)
  }
}
