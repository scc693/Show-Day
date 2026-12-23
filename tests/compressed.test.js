import test from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {fixture} from '../tools/fixture.js'
import {full,localArchiveLimit,sharedArchiveLimit} from '../public/fair.js'
import {pack,unpack} from '../public/package.js'

test('compressed full backup round trips all persisted collections',async t=>{
  const source=full(fixture(2500))
  const bytes=await pack(source)
  t.diagnostic(bytes.length+' compressed bytes')
  assert.ok(bytes.length<sharedArchiveLimit)
  assert.deepEqual(await unpack(bytes),JSON.parse(JSON.stringify(source)))
})

test('reject corrupted, unsupported and oversized packages',async()=>{
  const archive=full(fixture(20))
  const bytes=await pack(archive)
  for(const offset of [3,4,bytes.length-1]){
    const bad=bytes.slice()
    bad[offset]^=1
    await assert.rejects(unpack(bad))
  }
  await assert.rejects(unpack(bytes.slice(0,-5)))
  await assert.rejects(unpack(new Uint8Array(sharedArchiveLimit+1)))
  const bomb=Buffer.concat([bytes.slice(0,36),gzipSync(Buffer.alloc(localArchiveLimit+1))])
  await assert.rejects(unpack(bomb),/size limit/)
  archive.counts.rows++
  await assert.rejects(pack(archive),/counts/)
})
