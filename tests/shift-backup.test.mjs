import test from 'node:test'
import assert from 'node:assert/strict'
import { validShift,recoverShift,writeShift,shiftBackupKey } from '../src/shift-backup.ts'

const key='food-empire.test'
const state=(coins=5)=>JSON.stringify({coins,sold:0,levels:[1,0,0],paid:[0,0,0]})
function memory() {
  const values=new Map()
  return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)}
}
test('primary wins, damaged or missing primary recovers backup',()=>{
  assert.equal(recoverShift(state(8),state(5)),state(8))
  assert.equal(recoverShift('{broken',state(5)),state(5))
  assert.equal(recoverShift(null,state(5)),state(5))
  assert.equal(recoverShift('{}','[]'),null)
})
test('rejects malformed levels, negative coins and invalid paid identifiers',()=>{
  for(const s of [{coins:1,sold:0,levels:[1]},{coins:-1,sold:0,levels:[1,0,0]},{coins:1,sold:0,levels:[1,0,0],paid:['x',0,0]}])
    assert.equal(validShift(JSON.stringify(s)),false)
})
test('first checkpoint has backup, next keeps previous, damaged primary does not overwrite it',()=>{
  const storage=memory()
  writeShift(storage,key,state(5),null)
  assert.equal(storage.getItem(shiftBackupKey(key)),state(5))
  writeShift(storage,key,state(8),state(5))
  assert.equal(storage.getItem(shiftBackupKey(key)),state(5))
  storage.setItem(key,'bad')
  writeShift(storage,key,state(6),'bad')
  assert.equal(storage.getItem(shiftBackupKey(key)),state(5))
})
test('other tab change cannot be overwritten',()=>{
  const storage=memory()
  storage.setItem(key,state(9))
  assert.throws(()=>writeShift(storage,key,state(6),state(5)))
  assert.equal(storage.getItem(key),state(9))
})
test('backup failure does not invalidate a committed primary',()=>{
  const storage=memory()
  const set=storage.setItem
  storage.setItem=(k,v)=>{if(k===shiftBackupKey(key)) throw Error('quota');set(k,v)}
  writeShift(storage,key,state(5),null)
  assert.equal(storage.getItem(key),state(5))
})
test('primary failure does not overwrite existing backup',()=>{
  const storage=memory()
  storage.setItem(shiftBackupKey(key),state(5))
  const set=storage.setItem
  storage.setItem=(k,v)=>{if(k===key) throw Error('quota');set(k,v)}
  assert.throws(()=>writeShift(storage,key,state(6),null))
  assert.equal(storage.getItem(shiftBackupKey(key)),state(5))
})
