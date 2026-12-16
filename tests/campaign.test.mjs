import test from 'node:test'
import assert from 'node:assert/strict'
import {readProgress} from '../src/economy.ts'
import {campaignKey, readCampaign, recordBayCompletion, recoverTransition, r01Transition, transitionKey, transitionR01} from '../src/campaign.ts'
import {restaurantCatalog} from '../src/restaurant-catalog.ts'

const key='shift'
function storage(shift) {
  const values=new Map([[key,JSON.stringify(shift)]])
  return {
    getItem: id=>values.get(id) ?? null,
    setItem:(id,value)=>values.set(id,value),
    removeItem:id=>values.delete(id),
  }
}
function finished() {
  return {...readProgress(null,null,null,true), restaurantOpened:true, levels:[25,25,25], global:4,
    orders:22,sold:22,lifetime:360,coins:35,rewardClaimed:true}
}
test('campaign exposes 42 stable IDs across six worlds and gates LEVEL UP',()=>{
  assert.equal(restaurantCatalog.length,42)
  assert.equal(new Set(restaurantCatalog.map(venue=>venue.id)).size,42)
  assert.equal(new Set(restaurantCatalog.map(venue=>venue.world)).size,6)
  assert.equal(r01Transition({...finished(),levels:[14,14,14]}).visible,false)
  assert.equal(r01Transition({...finished(),levels:[15,15,15]}).ready,false)
  assert.equal(r01Transition({...finished(),coins:34}).ready,false)
  assert.equal(r01Transition(finished()).ready,true)
})
test('completed spec12 save transitions once and interruption replays exact balances',()=>{
  const disk=storage(finished())
  const initial=disk.getItem(key)
  const write=disk.setItem
  disk.setItem=(id,value)=>{
    if(id===key) throw Error('interrupted')
    write(id,value)
  }
  assert.throws(()=>transitionR01(disk,key,initial),/interrupted/)
  assert.ok(disk.getItem(transitionKey(key)))
  disk.setItem=write
  recoverTransition(disk,key)
  assert.equal(disk.getItem(transitionKey(key)),null)
  assert.equal(JSON.parse(disk.getItem(key)).coins,0)
  assert.equal(readCampaign(disk.getItem(campaignKey(key))).crystals,10)
  assert.equal(transitionR01(disk,key,disk.getItem(key)),false)
  recoverTransition(disk,key)
  assert.equal(readCampaign(disk.getItem(campaignKey(key))).rewards.length,1)
})

test('Mint Bay completion is durable and never unlocks an unbuilt restaurant',()=>{
  const disk=storage(finished())
  assert.ok(transitionR01(disk,key,disk.getItem(key)))
  const shift=readProgress(null,null,null,true,'R02')
  assert.equal(recordBayCompletion(disk,key,shift),false)
  Object.assign(shift,{rewardClaimed:true,orders:125,lifetime:9000})
  assert.equal(recordBayCompletion(disk,key,shift),true)
  assert.equal(recordBayCompletion(disk,key,shift),false)
  const campaign=readCampaign(disk.getItem(campaignKey(key)))
  assert.deepEqual(campaign.unlocked,['R01','R02'])
  assert.deepEqual(campaign.completed.map(record=>record.restaurant),['R01','R02'])
})

test('legacy transition journal replays the source balance without overwriting an archived profile',()=>{
  const disk=storage(finished())
  const source=disk.getItem(key)
  assert.ok(transitionR01(disk,key,source))
  const profile=readCampaign(disk.getItem(campaignKey(key)))
  const balance=disk.getItem(key)
  disk.setItem(key,source)
  disk.setItem(campaignKey(key),JSON.stringify({...profile,crystals:13}))
  disk.setItem(transitionKey(key),JSON.stringify({campaign:profile,source,balance}))
  recoverTransition(disk,key)
  assert.equal(disk.getItem(key),balance)
  assert.equal(readCampaign(disk.getItem(campaignKey(key))).crystals,13)
  assert.equal(disk.getItem(transitionKey(key)),null)
})
