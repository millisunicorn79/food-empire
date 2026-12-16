import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyMarketBoosts, boostMultiplier, buyMarketOffer, freshMarket, readMarket, spendableCrystals } from '../src/market.ts'
import { assignOrder, completeOrder, grantOffline, preparationTime, readProgress, walkSpeed } from '../src/economy.ts'

test('market spends earned crystals once per boost window and reloads the purchase',()=>{
  const now=Date.now()
  const original=freshMarket()
  assert.equal(buyMarketOffer(original,'profit',2,now),null)
  const purchased=buyMarketOffer(original,'profit',10,now).next
  const restored=readMarket(JSON.parse(JSON.stringify(purchased)))
  assert.equal(spendableCrystals(10,restored),7)
  assert.equal(buyMarketOffer(restored,'profit',10,now),null)
  const shift={}
  applyMarketBoosts(shift,restored)
  assert.equal(boostMultiplier(shift,'profit',now),1.2)
  assert.equal(boostMultiplier(shift,'profit',now+600000),1)
})

test('temporary profit increases active income and stays outside the offline baseline',()=>{
  const now=Date.now()
  const make=()=>readProgress(JSON.stringify({levels:[25,0,0],active:60,lastSeen:now}),null,null,true)
  const normal=make()
  const boosted=make()
  applyMarketBoosts(boosted,buyMarketOffer(freshMarket(),'profit',10,now).next)
  const sale=state=>completeOrder(state,assignOrder(state,0,0,3,51,()=>.99),0,59)
  assert.ok(sale(boosted).amount>sale(normal).amount)
  const restored=readProgress(JSON.stringify(boosted),null,null,true)
  assert.deepEqual(grantOffline(restored,now+3600000),grantOffline(normal,now+3600000))
})

test('kitchen and staff boosts shorten their intended operations',()=>{
  const now=Date.now()
  const shift=readProgress(JSON.stringify({levels:[16,0,0]}),null,null,true)
  const owner=walkSpeed(shift,0)
  const staff=walkSpeed(shift)
  const preparation=preparationTime(shift,16,0,1,0)
  const cooking=buyMarketOffer(freshMarket(),'cooking',10,now).next
  const both=buyMarketOffer(cooking,'staff',10,now).next
  applyMarketBoosts(shift,both)
  assert.equal(walkSpeed(shift,0),owner)
  assert.ok(walkSpeed(shift)>staff)
  assert.ok(preparationTime(shift,16,0,1,0)<preparation)
})
