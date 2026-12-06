import test from 'node:test'
import assert from 'node:assert/strict'
import { assignOrder, buffs, buyGlobal, buyStation, buyTeam, checkpoint, completeOrder, globalUpgrades, grantOffline, guestInterval, incomePerMinute, MILESTONES, nextRestaurant, OFFLINE_LIMIT, portionOdds, portionsFor, preparationTime, quote, readProgress, registerTime, restaurantProgress, restaurantTier, staffForStation, stationStats, team, unitPrice, upgradeCost, walkSpeed } from '../src/economy.ts'
import { orderCycle, stationProjection } from '../src/throughput.ts'
import { advance, SEPARATION } from '../src/routes.ts'
import { simulate, timepoints } from '../scripts/simulate.mjs'

const fresh = () => readProgress('{"levels":[1,0,0]}')
const seed = (properties) => readProgress(JSON.stringify({levels:[1,0,0],...properties}))

test('only completed tickets pay, with the correct worker, price, tip and quantity exactly once', () => {
  const state = seed({levels:[40,0,0],global:8})
  assert.equal(assignOrder(state,0,0,4,0,()=>0),null)
  const ticket = assignOrder(state,0,7,3,0,()=>0)
  assert.equal(ticket.perfect,true)
  assert.equal(ticket.instant,true)
  assert.equal(state.coins,0)
  assert.equal(completeOrder(state,ticket,4,2),null)
  const value = ticket.price*6
  state.active=2
  const receipt = completeOrder(state,ticket,7,2)
  assert.equal(receipt.amount,value+Math.floor(value*.20))
  assert.equal(state.tips,receipt.tip)
  assert.equal(state.sold,3)
  assert.equal(state.orders,1)
  assert.equal(completeOrder(state,ticket,7,2),null)
  const reopened = readProgress(JSON.stringify(state))
  assert.equal(completeOrder(reopened,{...ticket,settled:false},7,2),null)
  assert.equal(reopened.coins,receipt.amount)
  const later = assignOrder(reopened,0,7,1,2,()=>.99)
  reopened.active=12
  assert.equal(completeOrder(reopened,later,7,12).tip,0)
})

test('the first upgrade costs 10, x10 is atomic, MAX caps at 100, and no purchase overdraws',()=>{
  const state=fresh()
  assert.equal(quote(state,0,1).cost,10)
  assert.equal(buyStation(state,0,1),null)
  state.coins=10
  assert.ok(buyStation(state,0,1))
  assert.equal(state.coins,0)
  state.coins=50
  assert.equal(buyStation(state,0,10),null)
  assert.equal(state.coins,50)
  state.coins=1000
  const ten=quote(state,0,10)
  assert.equal(ten.count,10)
  assert.equal(ten.cost,Array.from({length:10},(_,i)=>upgradeCost(i+2)).reduce((a,b)=>a+b,0))
  assert.ok(buyStation(state,0,10))
  assert.equal(state.coins,1000-ten.cost)
  state.coins=100_000_000
  assert.equal(buyStation(state,0,'max').target,100)
  assert.equal(buyStation(state,0,'max'),null)
})

test('stations unlock by completed orders and retain separate levels',()=>{
  const state = seed({coins:5000,orders:16,sold:16})
  assert.equal(buyStation(state,1,1),null)
  state.orders=17
  assert.ok(buyStation(state,1,1))
  assert.equal(buyStation(state,2,1),null)
  state.orders=52
  assert.ok(buyStation(state,2,'max'))
  assert.ok(buyStation(state,1,10))
  assert.deepEqual(state.levels,[1,11,1])
})

test('each of 30 global upgrades changes a live gameplay multiplier',()=>{
  const state=seed({coins:1_000_000_000,levels:[41,41,41]})
  const effect = {
    profit:'profit',cook:'cook',walk:'walk',traffic:'traffic',chef:'chefs',
    portion:'portions',instant:'instant',perfect:'perfect',cashier:'cashiers',tip:'tip',
  }
  assert.equal(globalUpgrades.length,30)
  for(const entry of globalUpgrades) {
    const before=buffs(state.global)
    const balance=state.coins
    assert.deepEqual(buyGlobal(state),entry)
    const after=buffs(state.global)
    const key=effect[entry.perk]
    assert.notEqual(after[key],before[key],entry.title)
    assert.equal(state.coins,balance-entry.cost)
    if(entry.perk==='profit') assert.equal(after.profit,before.profit*2)
    if(entry.perk==='chef') assert.equal(staffForStation(state,0,'chefs')+staffForStation(state,1,'chefs')+staffForStation(state,2,'chefs'),after.chefs)
  }
  assert.equal(state.global,30)
  assert.equal(buyGlobal(state),null)
  const locked = seed({coins:1e6,global:4})
  assert.equal(buyGlobal(locked),null)
})

test('all hired tiers change staffing, baking, walking and arrival rates',()=>{
  const state=seed({coins:100_000,orders:30,sold:30})
  const measures={
    chefs:()=>preparationTime(state,7,staffForStation(state,0,'chefs'),2),
    cashiers:()=>registerTime(staffForStation(state,0,'cashiers')),
    traffic:()=>guestInterval(state),
    walking:()=>walkSpeed(state),
    prep:()=>preparationTime(state,7,staffForStation(state,0,'chefs'),2),
  }
  for(const [role,spec] of Object.entries(team)) {
    for(let i=0;i<spec.costs.length;i++) {
      const before=measures[role]()
      assert.ok(buyTeam(state,role))
      assert.notEqual(measures[role](),before)
    }
    assert.equal(buyTeam(state,role),false)
  }
})

test('100 levels, five station milestones, and restaurant rewards increase price without creating coins',()=>{
  const state=seed({coins:100_000_000})
  for(let level=1;level<100;level++) {
    assert.ok(stationStats(level+1).price>stationStats(level).price)
    assert.ok(stationStats(level+1).cook<stationStats(level).cook)
  }
  for(const milestone of MILESTONES) {
    assert.ok(stationStats(milestone).price/stationStats(milestone-1).price>1.5)
  }
  assert.ok(stationProjection(state,0,11)>stationProjection(state,0,1))
  const before=state.coins
  assert.equal(buyStation(state,0,'max').target,100)
  assert.ok(state.coins<before)
  assert.ok(restaurantTier(state)>=1)
  assert.ok(unitPrice(state,100)>Math.round(stationStats(100).price))
  const full=seed({global:30,levels:[100,100,100]})
  assert.equal(restaurantProgress(fresh()),0)
  assert.equal(restaurantProgress(full),100)
  assert.deepEqual(nextRestaurant(full),{id:'restaurant-2',unlocked:true})
  assert.equal(nextRestaurant(state),null)
})

test('randomized portions are always 1–3 and portions and speed perks affect actual orders',()=>{
  const state=seed({levels:[90,0,0]})
  assert.equal(portionsFor(state,90,0),3)
  assert.equal(portionsFor(state,90,.52),1)
  assert.equal(portionsFor(state,90,.40),2)
  const base=portionOdds(state,90).three
  state.global=26
  assert.ok(portionOdds(state,90).three>base)
  assert.ok(orderCycle(state,0,90,3,true)<orderCycle(state,0,90,3,false))
})

test('offline uses recent actual income, caps at four hours, rounds down and writes an idempotent checkpoint',()=>{
  const epoch=2_000_000_000_000
  const state=seed({coins:50,active:120, income:[[59,999],[90,30],[115,90]],lastSeen:epoch})
  assert.equal(incomePerMinute(state),120)
  const later=epoch+12*3600*1000
  assert.deepEqual(grantOffline(state,later),{coins:14_400,seconds:OFFLINE_LIMIT})
  assert.equal(state.coins,14_450)
  assert.equal(state.orders,0)
  const recovered=readProgress(JSON.stringify(state))
  assert.equal(grantOffline(recovered,later),null)
  assert.equal(grantOffline(recovered,later-120_000),null)
  checkpoint(recovered,later+1000)
  assert.equal(recovered.lastSeen,later+1000)
  assert.equal(grantOffline(fresh(),later),null)
  const reload=seed({active:60,income:[[60,6000]],lastSeen:epoch})
  assert.equal(grantOffline(reload,epoch+3000),null)
  const short=seed({active:60,income:[[60,30]],lastSeen:epoch})
  assert.deepEqual(grantOffline(short,epoch+11_000),{coins:2,seconds:11})
})

test('v0.2 and v0.1 saves migrate without losing balances, hired staff, sales or station levels',()=>{
  const old=JSON.stringify({coins:15_000,sold:56,orders:42,levels:[88,71,22],chefs:2,cashiers:3,traffic:1})
  const state=readProgress(null,old)
  assert.deepEqual([state.coins,state.sold,state.orders,state.levels,state.chefs,state.cashiers,state.traffic],
    [15_000,56,42,[88,71,22],2,3,1])
  assert.equal(state.global,0)
  assert.equal(grantOffline(state,Date.now()),null)
  state.coins=321
  assert.equal(readProgress(JSON.stringify(state),old).coins,321)
  assert.equal(readProgress('{broken',old).coins,15_000)
  const v1=readProgress(null,null,'{"coins":57,"sold":24,"oven":3,"staff":2,"station":2}')
  assert.deepEqual(v1.levels,[4,4,4])
  assert.equal(v1.cashiers,2)
})

test('queue members keep clearance and can turn through the separate exit lane',()=>{
  const follower = {x:0,z:3}, ahead = {x:0,z:1}
  assert.equal(advance(follower,{x:0,z:0},8,[ahead,follower]).arrived,false)
  assert.ok(Math.abs(follower.z-ahead.z)>=SEPARATION-.00001)
  assert.equal(advance(ahead,{x:1.07,z:1},8,[follower,ahead]).arrived,true)
  assert.equal(advance(follower,{x:0,z:0},8,[ahead,follower]).arrived,true)
})

test('guided simulations meet all target windows across 12 deterministic demand streams',()=>{
  const windows={firstOrder:[5,10],firstUpgrade:[15,30],firstHire:[60,120],station2:[120,180],station3:[240,360],finished:[600,900]}
  for(let seed=1;seed<=12;seed++) {
    const {events,snapshots}=simulate(seed)
    assert.deepEqual(snapshots.map(row=>row.minute),timepoints)
    for(const [key,[earliest,latest]] of Object.entries(windows)) {
      assert.ok(events[key]>=earliest&&events[key]<=latest,`seed ${seed}: ${key}=${events[key]}`)
    }
    assert.equal(snapshots[3].progress,100)
    assert.ok(snapshots.every(row=>row.coins>=0))
  }
})
