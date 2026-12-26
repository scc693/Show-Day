import test from 'node:test'
import assert from 'node:assert/strict'
import {repository} from '../public/operation-store.js'
import {change,initial,facilities} from '../public/platform.js'

const configure=(...enabled)=>({type:'configure',enabled})
const booking={type:'add',id:'rentals',facility:facilities[0],values:['Party','Pat'],
  start:'2027-09-01T10:00',end:'2027-09-01T14:00'}
const ready=change(initial(),configure('events','rentals'))

test('isolate settings and reject stale or unknown fair writes',async()=>{
  const data=new Map()
  const repo=repository({getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},
    {request:(_,fn)=>fn()})
  await repo.execute(0,0,configure('events'))
  await assert.rejects(repo.execute(0,0,configure()),/changed/)
  assert.deepEqual(repo.read(1),initial())
  assert.deepEqual(repo.read(0).enabled,['events'])
  assert.throws(()=>repo.read(2),/Unknown fair/)
})

test('closed or adjacent bookings release capacity, disabled modules retain holds',()=>{
  for(const facility of facilities){
    const booked=change(ready,{...booking,facility})
    const disabled=change(booked,configure('events'))
    const event={...booking,facility,id:'events'}
    assert.throws(()=>change(disabled,booking),/unavailable/)
    assert.throws(()=>change(disabled,event),/Already booked/)
    change(disabled,{...event,facility:facilities.find(f=>f!==facility)})
    change(disabled,{...event,start:event.end,end:'2027-09-01T15:00'})
    const reopened=change(disabled,configure('rentals','events'))
    const cancelled=change(reopened,{type:'close',id:'rentals',number:2})
    change(cancelled,event)
    assert.equal(booked.records[0].closed,false)
  }
})

test('reject invalid inputs before writing',()=>{
  for(const patch of [{start:booking.end},{end:'2027-09-31T10:00'},{facility:'Missing'},{values:[' ','Pat']}]){
    assert.throws(()=>change(ready,{...booking,...patch}))
  }
  assert.throws(()=>change(ready,configure('unknown')))
  assert.deepEqual(ready.records,[])
})
