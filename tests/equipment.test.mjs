import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyEquipment, equipmentBonuses, equipmentCatalog, quickPreparation, readEquipment } from '../src/equipment.ts'
import { assignOrder, completeOrder, ownerTrayCapacity, preparationTime, readProgress, walkSpeed } from '../src/economy.ts'

test('equipment catalog covers five slots and five rarities with unique IDs',()=>{
  assert.equal(new Set(equipmentCatalog.map(item=>item.slot)).size,5)
  assert.equal(new Set(equipmentCatalog.map(item=>item.rarity)).size,5)
  assert.equal(new Set(equipmentCatalog.map(item=>item.id)).size,equipmentCatalog.length)
  assert.deepEqual(readEquipment(null),{})
  assert.equal(readEquipment('{"version":2,"equipped":{}}'),null)
  assert.deepEqual(readEquipment('{"version":1,"equipped":{"head":"linen-cap","tool":"linen-cap","shoes":"missing"}}'),{head:'linen-cap'})
})

test('gear changes simulation parameters without changing stored shift fields',()=>{
  const state=readProgress(JSON.stringify({production:'shared-v1',levels:[16,0,0]}),null,null,true)
  const before=JSON.stringify(state)
  const owner=walkSpeed(state,0)
  const staff=walkSpeed(state)
  const bake=preparationTime(state,16,0,1,0)
  const staffBake=preparationTime(state,16,0,1,undefined)
  applyEquipment(state,{head:'linen-cap',shoes:'bay-shoes',accessory:'sun-badge',tool:'cream-tray'})
  assert.equal(walkSpeed(state,0),owner*1.08)
  assert.equal(walkSpeed(state),staff*1.05)
  assert.ok(preparationTime(state,16,0,1,0)<bake)
  assert.ok(preparationTime(state,16,0,1,undefined)<staffBake)
  assert.equal(ownerTrayCapacity(state),2)
  assert.equal(JSON.stringify(state),before)
  assert.equal(equipmentBonuses({...state}).movement,0)
  applyEquipment(state,{head:'plum-beret'})
  assert.equal(quickPreparation(state,10,true,()=>.05),8)
  assert.equal(quickPreparation(state,10,true,()=>.10),10)
  assert.equal(quickPreparation(state,10,false,()=>.05),10)
})

test('only an order served by the owner gets the equipment payout, once',()=>{
  const fresh=()=>readProgress(JSON.stringify({production:'shared-v1',levels:[25,0,0]}),null,null,true)
  const run=(gear,owner)=>{
    const state=fresh()
    applyEquipment(state,gear)
    const ticket=assignOrder(state,0,0,3,0,()=>.99)
    const paid=completeOrder(state,ticket,0,8,owner)
    assert.equal(completeOrder(state,ticket,0,8,owner),null)
    return paid.amount
  }
  const base=run({},true)
  const gear={clothes:'mint-apron',tool:'amber-tray'}
  assert.equal(run(gear,false),base)
  assert.equal(run(gear,true),base+Math.floor(base*(.03+.07)))
})

test('upgrade projections keep the loadout and leave both base and sibling levels intact',async()=>{
  const { stationProjection }=await import('../src/throughput.ts')
  const state=readProgress(JSON.stringify({production:'shared-v1',levels:[16,16,16],traffic:4}),null,null,true)
  const before=stationProjection(state,0,20)
  applyEquipment(state,{clothes:'mint-apron',tool:'amber-tray',shoes:'bay-shoes'})
  const forecast=stationProjection(state,0,20)
  assert.ok(forecast>before)
  assert.ok(forecast<=before*1.35)
  assert.deepEqual(state.levels,[16,16,16])
})

test('upgrading a tray increases movement while preserving its integral capacity',()=>{
  const state=readProgress(JSON.stringify({production:'shared-v1',levels:[16,0,0]}),null,null,true)
  const unequipped=walkSpeed(state,0)
  applyEquipment(state,{tool:'cream-tray'},{'cream-tray':3})
  assert.equal(walkSpeed(state,0),unequipped*1.02)
  assert.equal(ownerTrayCapacity(state),2)
})
