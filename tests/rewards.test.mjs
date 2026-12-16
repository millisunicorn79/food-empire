import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readInventory, grantRewardItem, inventoryItem } from '../src/inventory.ts'
import { emptyRewardLedger, openReward, rewardContents, rewardOffers } from '../src/rewards.ts'
import { restaurantCatalog } from '../src/restaurant-catalog.ts'

const today=Date.UTC(2026,1,1)
const firstWorld=restaurantCatalog.filter(item=>item.world===1).map(item=>item.id)

test('public loot chances sum to 100 and only completed venues and worlds get milestone offers',()=>{
  const ledger=emptyRewardLedger()
  const partial=rewardOffers(ledger,0,['R01'],today)
  assert.equal(partial.some(offer=>offer.id==='world:1'),false)
  const full=rewardOffers(ledger,50,firstWorld,today)
  assert.equal(full.some(offer=>offer.id==='world:1'),true)
  assert.equal(full.some(offer=>offer.id==='world:2'),false)
  for(const offer of full) assert.equal(rewardContents(offer).reduce((sum,item)=>sum+item.weight,0),100)
})

test('daily rolls once per UTC day and earned items reload in the same profile',()=>{
  const inventory=readInventory(null,null)
  const available=rewardOffers(inventory.rewards,0,[],today)
  const daily=available.find(offer=>offer.daily!==undefined)
  const picked=openReward(available,daily.id,inventory.rewards,()=>0)
  const saved=grantRewardItem(inventory,picked.item,picked.ledger,0)
  const reopened=readInventory(JSON.stringify(saved),null)
  assert.equal(inventoryItem(reopened,picked.item,0).owned,true)
  assert.equal(inventoryItem(reopened,picked.item,0).copies,0)
  assert.equal(openReward(available,daily.id,reopened.rewards,()=>.9),null)
  assert.equal(rewardOffers(reopened.rewards,0,[],today-86_400_000).length,0)
  assert.equal(rewardOffers(reopened.rewards,0,[],today+86_400_000).length,1)
})
