import { test } from 'node:test'
import assert from 'node:assert/strict'
import { changeInventory, inventoryItem, readInventory } from '../src/inventory.ts'

test('migration preserves an equipped item after taking it off and reloading',()=>{
  const legacy=JSON.stringify({version:1,equipped:{head:'plum-beret',shoes:'bay-shoes'}})
  const previous=readInventory(null,legacy)
  assert.equal(previous.equipped.head,'plum-beret')
  const removed=changeInventory(previous,'plum-beret',0,'equip')
  assert.equal(removed.equipped.head,undefined)
  const restored=readInventory(JSON.stringify(removed),legacy)
  assert.equal(inventoryItem(restored,'plum-beret',0).owned,true)
  assert.equal(restored.equipped.shoes,'bay-shoes')
  assert.equal(readInventory('{"version":3}',legacy),null)
})

test('duplication and improvement deduct only spare copies and survive an older order counter',()=>{
  let state=readInventory(null,null)
  state=changeInventory(state,'linen-cap',26,'equip')
  assert.equal(inventoryItem(state,'linen-cap',26).copies,3)
  state=changeInventory(state,'linen-cap',0,'upgrade')
  assert.equal(inventoryItem(state,'linen-cap',0).level,2)
  assert.equal(inventoryItem(state,'linen-cap',0).copies,2)
  state=changeInventory(state,'linen-cap',0,'upgrade')
  assert.equal(inventoryItem(state,'linen-cap',0).copies,0)
  assert.equal(inventoryItem(state,'linen-cap',0).level,3)
  assert.equal(state.equipped.head,'linen-cap')
  assert.equal(changeInventory(state,'linen-cap',0,'upgrade'),null)
})

test('combining spare copies yields a higher-rarity item without replacing equipped gear',()=>{
  const initial=readInventory(null,JSON.stringify({version:1,equipped:{accessory:'copper-badge'}}))
  const merged=changeInventory(initial,'copper-badge',29,'merge')
  assert.equal(merged.equipped.accessory,'copper-badge')
  assert.equal(inventoryItem(merged,'copper-badge',29).copies,0)
  assert.equal(inventoryItem(merged,'sun-badge',29).owned,true)
  assert.equal(inventoryItem(merged,'sun-badge',29).copies,0)
  assert.equal(changeInventory(merged,'copper-badge',29,'merge'),null)
})
