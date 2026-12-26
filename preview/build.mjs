import '../build.mjs'
import {readFileSync} from 'node:fs'
import {departments} from '../public/fixtures.js'
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
const files={}
const suite=[
  'suite.js','suite.css','vault.js','passes.js','history.js','backup.js','package.js',
  'fair.js','rules.js','catalog.js','core/domain.js','core/catalog.js','core/replica.js',
  'core/backup.js','core/reports.js','core/time.js'
]
for(const name of [...suite,'desk.js','desk.css','fixtures.js','trails.js','icons.js','ICON-LICENSE.txt','persistence.js','start.js']){
  const local=['start.js','persistence.js'].includes(name)
  files['/'+name]=[read((local?'./':'../public/')+name),name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/plain']
}
// The suite retains its IndexedDB rehearsal storage, separate from both desk bindings.
files['/suite.js'][0]=files['/suite.js'][0]
  .replaceAll('Local rehearsal','Private test · saved in this browser')
files['/']=[read('../public/index.html')
  .replace('<body>', '<body><main role="status"><h1>Show Day 2.0</h1><p>Opening the private test…</p><p>If this takes more than a few seconds, <a href="/">try again</a>.</p></main>')
  .replace('./loopback.js','./start.js')
  .replace("connect-src 'none'","connect-src 'self'")
  .replace('Local practice','2.0 private test'),'text/html']
process.stdout.write('const files='+JSON.stringify(files)+'\nconst categories='+JSON.stringify(Object.keys(departments))+'\n'+read('./worker.mjs'))
