// Local rehearsal only. A dedicated database holds one organization's journal.
import {append,replayEntry} from '../src/replica.ts'
import {member} from '../src/domain.ts'
export const schema=`
CREATE TABLE IF NOT EXISTS review(request TEXT NOT NULL CHECK(json_valid(request))) STRICT;
CREATE TABLE IF NOT EXISTS organization(singleton INTEGER PRIMARY KEY CHECK(singleton=1), initial TEXT NOT NULL CHECK(json_valid(initial))) STRICT;
CREATE TABLE IF NOT EXISTS journal(revision INTEGER PRIMARY KEY, operation TEXT UNIQUE NOT NULL, entry TEXT NOT NULL CHECK(json_valid(entry))) STRICT;
CREATE TRIGGER IF NOT EXISTS sequential BEFORE INSERT ON journal WHEN NEW.revision != COALESCE((SELECT MAX(revision) FROM journal),0)+1
BEGIN SELECT RAISE(ABORT,'Stale revision'); END;`
export function d1(binding){
  return {
    all:async(sql,...args)=>(await binding.prepare(sql).bind(...args).all()).results,
    run:(sql,...args)=>binding.prepare(sql).bind(...args).run()
  }
}
export function repository(db,fair){
  async function read(){
    const [record]=await db.all('SELECT initial FROM organization')
    if(!record)throw Error('Unprovisioned')
    const base=JSON.parse(record.initial)
    if(base.id!==fair)throw Error('Wrong organization binding')
    const copy={base,head:base,journal:[]}
    for(const row of await db.all('SELECT revision,operation,entry FROM journal ORDER BY revision')){
      const entry=JSON.parse(row.entry)
      if(entry.cmd.operation!==row.operation||row.revision!==copy.head.revision+1)throw Error('Damaged journal index')
      append(copy,replayEntry(copy.head,entry))
    }
    return copy
  }
  return {
    async create(initial){
      if(initial.id!==fair||initial.revision!==0||initial.version!==2)throw Error('Invalid initial organization')
      await db.run('INSERT INTO organization VALUES(1,?)',JSON.stringify(initial))
    },
    read,
    async execute(ctx,cmd){
      const replica=await read()
      const rev=replica.head.revision
      if(cmd.change.type==='handoff')throw Error('Use verified handoff.')
      const receipt=append(replica,{ctx,cmd})
      if(receipt.revision>rev)await db.run('INSERT INTO journal VALUES(?,?,?)',receipt.revision,cmd.operation,JSON.stringify({ctx,cmd}))
      return receipt
    },
    async receipt(account,operation){
      const {head}=await read()
      member(head,account)
      return head.audit.find(r=>r.operation===operation&&r.account===account)??null
    }
  }
}
