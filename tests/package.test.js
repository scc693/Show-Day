import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {database} from './database.js'
import {bundle} from '../tools/release.mjs'

// Exercise what Workers Builds packages, without falling back to imports from
// the checkout. A missing manifest module must break CI before an upload.
test('the packaged Canary Worker boots and checks its exact release marker',async t=>{
  const pkg=bundle('staging')
  const {config,meta,manifest,uploads}=pkg
  const dir=mkdtempSync(join(tmpdir(),'showday-release-'))
  const DB=database()
  t.after(()=>{DB.d.close(); rmSync(dir,{recursive:true,force:true})})
  writeFileSync(join(dir,'package.json'),JSON.stringify({type:'module'}))
  for(const module of pkg.modules){
    assert.match(module.name,/^(public|server)\/[a-z0-9_-]+\.js$/)
    const path=join(dir,module.name)
    mkdirSync(dirname(path),{recursive:true})
    writeFileSync(path,Buffer.from(module.content_base64,'base64'))
  }
  const worker=(await import(pathToFileURL(join(dir,config.main)))).default
  const asset=path=>Buffer.from(uploads[manifest[path].hash].data,'base64').toString()
  const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()
  assert.equal(meta.release,head)
  assert.equal(meta.migrations,config.environments.staging.migrations_tree)
  assert.ok(asset('/build.js').includes('staging · '+head.slice(0,12)))
  let marker=asset('/release.json')
  const env={DB,RELEASE:head,RELEASE_META:JSON.stringify(meta),ASSETS:{fetch:async req=>{
    assert.equal(new URL(req.url).pathname,'/release.json')
    return new Response(marker)
  }}}
  const probe=()=>worker.fetch(new Request('https://showday-staging.clearteck.org/healthz'),env)
  const response=await probe()
  assert.equal(response.status,200)
  assert.deepEqual(await response.json(),{ok:true,...meta})
  marker=JSON.stringify({...meta,tree:'wrong'})
  assert.equal((await probe()).status,503)
})
