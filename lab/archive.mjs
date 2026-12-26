// Dedicated archive database, populated by an isolated maintainer import.
// No update/delete actions are exposed. The request harness verifies membership first.
import {DatabaseSync} from 'node:sqlite'
import {decodeArchive} from '../public/history.js'
export function historicalStore(fair,path=':memory:'){
  const db=new DatabaseSync(path)
  db.exec(`
    CREATE TABLE IF NOT EXISTS tenant(id INTEGER PRIMARY KEY CHECK(id=1),fair TEXT NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS sources(digest TEXT PRIMARY KEY, year TEXT, format TEXT, original BLOB NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS listings(
      digest TEXT REFERENCES sources(digest), tag TEXT, terms TEXT, payload TEXT,
      PRIMARY KEY(digest,tag)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS reads(account TEXT, action TEXT, at INTEGER, returned INTEGER) STRICT;
  `)
  db.prepare('INSERT OR IGNORE INTO tenant VALUES (1,?)').run(fair)
  if(db.prepare('SELECT fair FROM tenant').get().fair!==fair){
    db.close()
    throw Error('Wrong archive binding')
  }
  return {
    fair,close:()=>db.close(),
    async importFile(file,year){
      const a=await decodeArchive(file,year)
      const insert=db.prepare('INSERT INTO listings VALUES(?,?,?,?)')
      const history=new Map()
      for(const d of a.decisions){
        if(!history.has(d.exhibit))history.set(d.exhibit,[])
        history.get(d.exhibit).push(d)
      }
      db.exec('BEGIN IMMEDIATE')
      try{
        db.prepare('INSERT INTO sources VALUES(?,?,?,?)').run(a.id,year,a.format,a.source)
        for(const r of a.rows){
          const terms=[year,r.tag,r.fullname,r.person,r.group,r.section,r.award].join(' ').toLowerCase()
          insert.run(a.id,r.tag,terms,JSON.stringify({...r,year,decisions:history.get(r.id)||[]}))
        }
        db.exec('COMMIT')
      }catch(e){db.exec('ROLLBACK');throw e}
      return {digest:a.id,year,count:a.rows.length}
    },
    search(account,q,offset=0){
      if(!Number.isSafeInteger(offset)||offset<0||q.length>220)throw Error('Invalid search')
      const records=db.prepare('SELECT payload FROM listings WHERE instr(terms,?)>0 ORDER BY digest,tag LIMIT 100 OFFSET ?')
        .all(q.trim().toLowerCase(),offset)
      db.prepare("INSERT INTO reads VALUES(?,'search',?,?)").run(account,Date.now(),records.length)
      return records.map(r=>JSON.parse(r.payload))
    }
  }
}
