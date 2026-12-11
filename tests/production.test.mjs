import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { assignOrder, buyGlobal, buyOwner, buyStation, buyTeam, claimRestaurantReward, completionGoals, extraServiceOpen, guestInterval, ownerTrayCapacity, preparationTime, portionOdds, registerDuration, unitPrice, globalOffer, ownerOffer, stationCapacity, teamOffer, walkSpeed, completeOrder, quantities, quote, readProgress, stationIds, upgradeCost } from '../src/economy.ts'
import { StationReservations } from '../src/production.ts'
import { createService } from '../src/service.ts'
import { advance, staffRoute } from '../src/routes.ts'

test('all batch sizes charge exactly the summed legacy prices and respect funds and the cap', () => {
  for(const size of quantities) {
    const state=readProgress(JSON.stringify({levels:[23,0,0],coins:1e6}))
    const limit=size==='max'?77:size
    const amount=Array.from({length:limit},(_,index)=>upgradeCost(23+index)).reduce((a,b)=>a+b,0)
    assert.equal(quote(state,0,size).cost,amount)
    state.coins=amount-1
    if(size!=='max') {
      assert.equal(buyStation(state,0,size),null)
      assert.equal(state.coins,amount-1)
    } else assert.equal(quote(state,0,size).count,76)
    state.coins=amount
    assert.equal(buyStation(state,0,size).target,23+limit)
    assert.equal(state.coins,0)
  }
  const last=readProgress(JSON.stringify({levels:[99,0,0],coins:100000}))
  assert.equal(buyStation(last,0,25).target,100)
  assert.equal(buyStation(last,0,5),null)
})

test('exclusive reservations reject wrong lanes, guests, phases and stale leases', () => {
  const state=readProgress(JSON.stringify({levels:[45,45,45]}))
  const lane=new StationReservations(0), other=new StationReservations(1)
  const guest={}, stranger={}
  const ticket=assignOrder(state,0,0,3,0,()=>.9)
  const second=assignOrder(state,1,1,2,0,()=>.9)
  assert.equal(lane.begin(ticket,guest,0),true)
  assert.equal(other.begin(ticket,guest,0),false)
  assert.equal(other.begin(second,stranger,0),true)
  assert.equal(lane.begin(ticket,stranger,0),false)
  assert.equal(lane.advance(ticket,'handoff',1),false)
  assert.equal(lane.advance(ticket,'to-oven',13),false)
  assert.equal(lane.expire(13).ticket,ticket)
  assert.equal(state.coins,0)
  assert.equal(lane.begin(ticket,guest,14),true)
  for(const [index,phase] of ['to-oven','cook','carry','handoff'].entries()) {
    assert.equal(lane.advance(ticket,phase,15+index),true)
  }
  assert.equal(lane.canSettle(ticket,stranger,19),false)
  assert.equal(lane.canSettle(ticket,guest,19),false)
  assert.equal(lane.deliverThrough(ticket,stranger,3,19),0)
  assert.equal(lane.deliverThrough(ticket,guest,1,19),1)
  assert.equal(lane.deliverThrough(ticket,guest,1,19),1)
  assert.equal(lane.deliverThrough(ticket,guest,3,19),3)
  assert.equal(lane.canSettle(ticket,guest,19),true)
  assert.ok(completeOrder(state,ticket,0,19))
  lane.leave(guest)
  const next=assignOrder(state,0,0,1,19,()=>.9)
  lane.clearCrossing(stranger)
  assert.equal(lane.begin(next,stranger,19),false)
  lane.clearCrossing(guest)
  assert.equal(lane.begin(next,stranger,19),true)
  assert.equal(completeOrder(state,ticket,0,19),null)
})

function testNode() {
  return {
    dataset:{},
    classList:{ add(){}, remove(){}, toggle(){} },
    style:{setProperty(){}},
    querySelector:()=>({textContent:'',remove(){}}),
    append(){},
  }
}

test('opening a new lane transfers an existing cashier on foot before it counts as staffed', () => {
  const priorDocument=globalThis.document
  globalThis.document={createElement:testNode}
  try {
    const state=readProgress(JSON.stringify({levels:[1,0,0],cashiers:3}))
    const scene=new Scene()
    const service=createService(scene,testNode(),state,{project(){},completed(){}},1)
    const cashier=scene.children.find(({position})=>position.x===1.55 && position.z===.04)
    assert.ok(cashier)
    const start=cashier.position.clone()
    assert.equal(service.status(0).teamReady,3)

    state.levels[1]=1
    service.open(1,true)
    assert.ok(cashier.position.equals(start))
    assert.equal(cashier.scale.x,1)
    assert.equal(service.status(0).teamReady,2)
    assert.equal(service.status(1).teamReady,0)
    let crossedAisle=false
    for(let i=0;i<160 && !service.status(1).teamReady;i++) {
      const {x,z}=cashier.position
      service.tick(.025)
      assert.ok(Math.hypot(cashier.position.x-x,cashier.position.z-z)<=walkSpeed(state)*.025+.001)
      if(Math.abs(cashier.position.x-x)>.001 && cashier.position.x<1) {
        assert.ok(Math.abs(cashier.position.z+1.99)<.01)
        crossedAisle=true
      }
    }
    assert.ok(crossedAisle)
    assert.equal(service.status(1).teamReady,1)
  } finally {
    if(priorDocument===undefined) delete globalThis.document
    else globalThis.document=priorDocument
  }
})

test('opposing cross-lane staff routes leave room to pass across all three stations', () => {
  for(const [left,right] of [[-3.72,-.58],[-.58,2.56],[-3.72,2.56]]) {
    const east={x:left,z:-.91}, west={x:right,z:-.91}
    const eastRoute=[...staffRoute(east,west),{...west}]
    const westRoute=[...staffRoute(west,east),{...east}]
    let minimum=Infinity
    for(let i=0;i<200 && (eastRoute.length || westRoute.length);i++) {
      if(eastRoute.length && advance(east,eastRoute[0],.065).arrived) eastRoute.shift()
      if(westRoute.length && advance(west,westRoute[0],.065).arrived) westRoute.shift()
      minimum=Math.min(minimum,Math.hypot(east.x-west.x,east.z-west.z))
    }
    assert.ok(minimum>=.67)
    assert.equal(eastRoute.length+westRoute.length,0)
  }
})

test('a helper promoted to a new oven keeps its model and walks to the new station', () => {
  const priorDocument=globalThis.document
  globalThis.document={createElement:testNode}
  try {
    const state=readProgress(JSON.stringify({levels:[40,0,0],chefs:1,journey:true,restaurantOpened:true}))
    const scene=new Scene()
    const service=createService(scene,testNode(),state,{project(){},completed(){}},1)
    const helper=scene.children.find(({position})=>position.x===.52 && position.z===-3.32+1.03)
    assert.ok(helper)
    const start=helper.position.clone()
    state.levels[1]=1
    service.open(1,true)
    assert.ok(helper.position.equals(start))
    assert.equal(helper.parent,scene)
    assert.equal(helper.scale.x,1)
    for(let i=0;i<180;i++) {
      const {x,z}=helper.position
      service.tick(.025)
      assert.ok(Math.hypot(helper.position.x-x,helper.position.z-z)<=walkSpeed(state)*.025+.001)
    }
    assert.ok(Math.abs(helper.position.x+3.72)<.02)
    assert.ok(Math.abs(helper.position.z+.91)<.02)
  } finally {
    if(priorDocument===undefined) delete globalThis.document
    else globalThis.document=priorDocument
  }
})

test('live service drains 100+ automated tickets per station at full capacity and preserves the ledger', () => {
  const oldDocument=globalThis.document, oldRandom=Math.random
  globalThis.document={createElement:testNode}
  let rng=8173
  Math.random=()=>((rng=(Math.imul(1664525,rng)+1013904223)>>>0)/2**32)
  try {
    const state=readProgress(JSON.stringify({coins:50,levels:[100,100,100],global:30,chefs:3,cashiers:3,prep:4,walking:4,traffic:4}))
    const ledger=[]
    const service=createService(new Scene(),testNode(),state,{
      project(){},
      completed(receipt){ledger.push(receipt)},
    },0)
    const maxQueue=[0,0,0]
    const seen=new Set()
    let lastIds=[0,0,0]
    for(let i=0;i<20000;i++) {
      const dt=[.041,.083,.061][i%3]
      state.active+=dt
      service.tick(dt)
      for(const id of stationIds) {
        const flow=service.status(id)
        maxQueue[id]=Math.max(flow.queue,maxQueue[id])
        if(flow.phase==='carry') seen.add(flow.portionCount)
        assert.equal(flow.recoveries,0)
        if(state.paid[id]!==lastIds[id]) {
          assert.ok(!seen.has('ticket:'+state.paid[id]))
          seen.add('ticket:'+state.paid[id])
        }
      }
      lastIds=[...state.paid]
      if(stationIds.every(id=>service.status(id).served>=100)) break
    }
    const served=stationIds.map(id=>service.status(id).served)
    assert.ok(served.every(n=>n>=100),JSON.stringify(served))
    assert.ok(maxQueue.every(n=>n===5),JSON.stringify(maxQueue))
    assert.ok(seen.has(1) && seen.has(2) && seen.has(3))
    assert.equal(ledger.length,state.orders)
    assert.equal(ledger.length,served.reduce((a,b)=>a+b,0))
    assert.equal(state.coins,50+ledger.reduce((sum,r)=>sum+r.amount,0))
    assert.equal(state.tips,ledger.reduce((sum,r)=>sum+r.tip,0))
    assert.ok(state.sold>state.orders)
    assert.deepEqual(readProgress(JSON.stringify(state)),state)
    console.log('Served at maximum load:',served.join('/'),'with max queues',maxQueue.join('/'))
  } finally {
    if(oldDocument===undefined) delete globalThis.document
    else globalThis.document=oldDocument
    Math.random=oldRandom
  }
})

test('fresh shift grows from a solo owner through staged equipment, demand and staffing', () => {
  const priorDocument=globalThis.document, priorRandom=Math.random
  globalThis.document={createElement:testNode}
  Math.random=()=>.31
  try {
    const state=readProgress(null)
    assert.equal(state.coins,5)
    assert.deepEqual(state.levels,[0,0,0])
    assert.equal(buyStation(state,0,1),null)
    assert.equal(readProgress(JSON.stringify(state)).restaurantOpened,false)
    state.restaurantOpened=true
    assert.ok(buyStation(state,0,1))
    assert.equal(state.coins,5)
    assert.deepEqual(readProgress(JSON.stringify(state)).levels,[1,0,0])
    assert.equal(buyStation(state,1,1),null)
    assert.equal(buyTeam(state,'chefs'),false)
    const scene=new Scene()
    let payments=0
    const service=createService(scene,testNode(),state,{project(){},completed(){payments++}},0)
    assert.equal(service.status(0).queue,0)
    assert.equal(service.status(1).queue,0)
    const advanceUntil=(condition, limit=900)=>{
      for(let elapsed=0;elapsed<limit && !condition();elapsed+=.05) {
        state.active+=.05
        service.tick(.05)
      }
      assert.ok(condition(), JSON.stringify({orders:state.orders,levels:state.levels,coins:state.coins,
        queue:stationIds.map(id=>service.status(id))}))
    }
    advanceUntil(()=>state.orders===1)
    assert.ok(buyStation(state,0,1))
    advanceUntil(()=>quote(state,1,1).affordable)
    const coins=state.coins
    assert.ok(buyStation(state,1,1))
    assert.equal(state.coins,coins-12)
    assert.deepEqual(readProgress(JSON.stringify(state)).levels,[2,1,0])
    assert.equal(service.status(1).queue,0)
    service.open(1,true)
    advanceUntil(()=>state.paid[1]>0)
    assert.equal(state.chefs,0)
    advanceUntil(()=>globalOffer(state)?.affordable===true)
    assert.equal(buyGlobal(state).title,'Больше гостей')
    assert.equal(stationCapacity(state,0),2)
    advanceUntil(()=>teamOffer(state,'chefs').affordable)
    assert.ok(buyTeam(state,'chefs'))
    service.setStaff(true)
    const before=[...state.paid]
    advanceUntil(()=>state.paid.slice(0,2).every((ticket,id)=>ticket>before[id]))
    advanceUntil(()=>ownerOffer(state,'pace').affordable)
    const beforeSpeed=walkSpeed(state,0)
    assert.ok(buyOwner(state,'pace'))
    assert.ok(walkSpeed(state,0)>beforeSpeed)
    assert.equal(payments,state.orders)
    assert.equal(readProgress(JSON.stringify(state)).owner.pace,1)
    assert.ok(stationIds.every(id=>service.status(id).recoveries===0))
    advanceUntil(()=>quote(state,2,1).affordable)
    assert.ok(buyStation(state,2,1))
    service.open(2,true)
    const goals=completionGoals(state)
    advanceUntil(()=>{
      if(state.active%2<.05) {
        const upgrade=globalOffer(state)
        if(upgrade?.affordable) {
          buyGlobal(state)
          service.setStaff(true)
        } else {
          const id=stationIds.reduce((lowest,id)=>state.levels[id]<state.levels[lowest]?id:lowest,0)
          if(buyStation(state,id,'max')) service.setStaff(true)
        }
      }
      return state.global===30 && state.levels.every(level=>level===100) &&
        state.orders>=goals.orders && state.lifetime>=goals.revenue && state.coins>=goals.reserve
    },2400)
    assert.equal(claimRestaurantReward(state),goals.reward)
    assert.ok(stationIds.every(id=>service.status(id).served>0))
    assert.ok(stationIds.some(id=>service.status(id).splitSales>0))
    assert.ok(stationIds.every(id=>service.status(id).recoveries===0))
    console.log('Fresh R01 completed in',Math.round(state.active),'active seconds;',state.orders,'orders')
  } finally {
    if(priorDocument===undefined) delete globalThis.document
    else globalThis.document=priorDocument
    Math.random=priorRandom
  }
})

test('completion requires the reserve and objectives and grants its reward once', () => {
  const state=readProgress(null)
  const goals=completionGoals(state)
  Object.assign(state,{levels:[100,100,100],global:30,orders:goals.orders,sold:goals.orders,lifetime:goals.revenue,coins:goals.reserve-1})
  assert.equal(claimRestaurantReward(state),0)
  state.coins=goals.reserve
  assert.equal(claimRestaurantReward(state),goals.reward)
  const reopened=readProgress(JSON.stringify(state))
  assert.equal(reopened.coins,goals.reserve+goals.reward)
  assert.equal(claimRestaurantReward(reopened),0)
})

test('two carriers can only transfer their assigned batch, and payment waits for both', () => {
  const state=readProgress('{"levels":[40,0,0]}')
  const ticket=assignOrder(state,0,0,3,0,()=>.9)
  const guest={}, lane=new StationReservations(0)
  assert.ok(lane.begin(ticket,guest,0))
  assert.ok(lane.advance(ticket,'to-oven',1))
  assert.ok(lane.advance(ticket,'cook',2))
  assert.ok(lane.advance(ticket,'carry',3,2))
  assert.ok(lane.advance(ticket,'handoff',4))
  assert.equal(lane.deliverThrough(ticket,guest,3,5,0),2)
  assert.equal(lane.deliverThrough(ticket,guest,3,5,0),2)
  assert.equal(lane.canSettle(ticket,guest,5),false)
  assert.equal(lane.deliverThrough(ticket,guest,3,6,1),3)
  assert.equal(lane.deliverThrough(ticket,guest,3,6,1),3)
  assert.ok(lane.canSettle(ticket,guest,6))
  assert.ok(completeOrder(state,ticket,0,6))
  assert.equal(state.sold,3)
  assert.equal(completeOrder(state,ticket,0,6),null)
})

test('crossing station MAX credits one reward and a loaded MAX does not pay again', () => {
  const state=readProgress('{"journey":true,"levels":[99,0,0],"coins":100000}')
  const cost=quote(state,0,1).cost
  const result=buyStation(state,0,1)
  assert.equal(result.maxReward,120)
  assert.equal(state.coins,100000-cost+120)
  const loaded=readProgress(JSON.stringify(state))
  assert.equal(loaded.coins,state.coins)
  assert.equal(buyStation(loaded,0,'max'),null)
  assert.equal(loaded.coins,state.coins)
})

test('shared production preserves existing slots and upgrades the group once from any module', () => {
  const legacy=readProgress(JSON.stringify({levels:[70,30,12],coins:321,chefs:2,rewardClaimed:true}),null,null,true)
  assert.equal(legacy.production,undefined)
  assert.deepEqual(legacy.levels,[70,30,12])
  assert.equal(legacy.coins,321)
  assert.equal(legacy.chefs,2)
  assert.equal(legacy.rewardClaimed,true)
  const state=readProgress(null,null,null,true)
  Object.assign(state,{restaurantOpened:true,coins:1000,orders:22,sold:22})
  assert.ok(buyStation(state,0,1))
  assert.ok(buyStation(state,0,1))
  assert.ok(buyStation(state,1,1))
  assert.deepEqual(state.levels,[2,2,0])
  assert.ok(buyStation(state,1,5))
  assert.deepEqual(state.levels,[7,7,0])
  assert.equal(buyStation(state,0,'max').maxReward,120)
  assert.equal(buyStation(state,2,1).maxReward,0)
  assert.equal(buyStation(state,2,1),null)
  assert.deepEqual(state.levels,[25,25,25])
  assert.deepEqual(readProgress(JSON.stringify(state)),state)
})

test('fresh shared kitchen finishes through actual orders and purchase gates',()=>{
  const old=globalThis.document, random=Math.random
  globalThis.document={createElement:testNode}
  let rng=98
  Math.random=()=>((rng=(Math.imul(1664525,rng)+1013904223)>>>0)/2**32)
  try {
    const state=readProgress(null,null,null,true)
    state.restaurantOpened=true
    const service=createService(new Scene(),testNode(),state,{project(){},completed(){}},0)
    const purchase=id=>{if(!buyStation(state,id,1)) return false; service.open(id,true); return true}
    assert.ok(purchase(0))
    let maxBusy=0, reward=0
    for(let i=0;i<20000 && !reward;i++) {
      state.active+=.05
      service.tick(.05)
      maxBusy=Math.max(maxBusy,stationIds.filter(id=>service.status(id).phase==='cook').length)
      if(i%20!==0) continue
      if(state.levels[0]===1) buyStation(state,0,1)
      else if(!state.levels[1]) purchase(1)
      else if(!state.global) buyGlobal(state)
      else if(!state.chefs) {if(buyTeam(state,'chefs')) service.setStaff(true)}
      else if(!state.owner.pace) buyOwner(state,'pace')
      else if(!state.levels[2]) purchase(2)
      else if(state.chefs<2 && buyTeam(state,'chefs')) service.setStaff(true)
      else if(!buyGlobal(state)) buyStation(state,0,'max')
      reward=claimRestaurantReward(state)
    }
    assert.ok(reward,JSON.stringify(state))
    assert.ok(state.active<600)
    assert.equal(claimRestaurantReward(state),0)
    assert.ok(maxBusy>=2)
    assert.ok(stationIds.every(id=>service.status(id).served>0))
    console.log('Shared shift completed in',Math.round(state.active),'seconds,',state.orders,'orders, peak parallel ovens',maxBusy)
  } finally {
    if(old===undefined) delete globalThis.document
    else globalThis.document=old
    Math.random=random
  }
})

test('shared dispatcher serves all positions under load without duplicating portions',()=>{
  const old=globalThis.document, random=Math.random
  globalThis.document={createElement:testNode}
  let rng=592
  Math.random=()=>((rng=(Math.imul(1664525,rng)+1013904223)>>>0)/2**32)
  try {
    const state=readProgress(null,null,null,true)
    Object.assign(state,{restaurantOpened:true,levels:[25,25,25],chefs:2,cashiers:2,global:4,traffic:4})
    const service=createService(new Scene(),testNode(),state,{project(){},completed(){}},0)
    let parallel=0, splitMachines=false, independentWork=false
    for(let i=0;i<20000;i++) {
      const dt=[.041,.083,.061][i%3]
      state.active+=dt
      service.tick(dt)
      const active=service.servicePositions().filter(status=>status.phase==='cook')
      independentWork ||= active.length>1 && new Set(active.map(order=>order.ticket)).size>1
      const ovens=stationIds.filter(id=>service.productionAt(id).phase==='cook').length
      const orders=service.servicePositions().filter(status=>status.phase==='cook').length
      parallel=Math.max(parallel,ovens)
      if(ovens>orders) splitMachines=true
      if(stationIds.every(id=>service.status(id).served>=100)) break
    }
    const stats=service.servicePositions()
    const statuses=stationIds.map(id=>service.status(id))
    assert.ok(statuses.every(status=>status.served>=100 && !status.recoveries),JSON.stringify(statuses))
    assert.equal(parallel,3)
    assert.ok(splitMachines && independentWork)
    assert.ok(statuses.some(status=>status.splitSales>0))
    assert.equal(state.coins,state.lifetime+5)
    assert.equal(state.orders,stats.reduce((sum,status)=>sum+status.paid,0))
    assert.ok(stats[3].paid>0 && !stats[3].recoveries)
    console.log('Shared dispatcher load:',stats.map(s=>s.paid).join('/'), 'sales; split orders',stats.map(s=>s.splitSales).join('/'))
  } finally {
    if(old===undefined) delete globalThis.document
    else globalThis.document=old
    Math.random=random
  }
})

test('the four first-group perks change the actual demand and speed calculations',()=>{
  const state=readProgress(null,null,null,true)
  Object.assign(state,{levels:[4,0,0],coins:300})
  const slots=stationCapacity(state,0)
  assert.ok(buyGlobal(state))
  assert.equal(stationCapacity(state,0),slots)
  assert.ok(extraServiceOpen(state))
  assert.equal(buyGlobal(state),null)
  state.levels[1]=4
  const cook=preparationTime(state,4,0,1)
  assert.ok(buyGlobal(state))
  assert.ok(preparationTime(state,4,0,1)<cook)
  const speed=walkSpeed(state,0)
  assert.ok(buyGlobal(state))
  assert.ok(walkSpeed(state,0)>speed)
  assert.equal(buyGlobal(state),null)
  state.levels[2]=4
  const interval=guestInterval(state)
  assert.ok(buyGlobal(state))
  assert.ok(guestInterval(state)<interval)
  assert.equal(buyGlobal(state),null)
})

test('configured operators from 1 through 15 each contribute to paid work',()=>{
  const priorDocument=globalThis.document, priorRandom=Math.random
  globalThis.document={createElement:testNode}
  try {
    for(const count of [1,2,3,5,10,15]) {
      let seed=298
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32)
      const state=readProgress(null,null,null,true)
      Object.assign(state,{restaurantOpened:true,levels:[25,25,25],traffic:4,global:4})
      const service=createService(new Scene(),testNode(),state,{project(){},completed(){}},0,
        {maxOperators:15,diagnosticOperators:count})
      for(let i=0;i<10000 && !service.operatorSales().every(sales=>sales>=2);i++) {
        state.active+=.06
        service.tick(.06)
      }
      assert.equal(service.operatorSales().length,count)
      assert.ok(service.operatorSales().every(sales=>sales>=2),JSON.stringify(service.operatorSales()))
      assert.equal(state.coins,5+state.lifetime)
      assert.ok(stationIds.every(id=>service.status(id).recoveries===0))
      console.log('Operator scale',count,'sales per actor',service.operatorSales().join('/'))
    }
  } finally {
    if(priorDocument===undefined) delete globalThis.document
    else globalThis.document=priorDocument
    Math.random=priorRandom
  }
})

test('guests enter and disappear beyond the current camera boundary without yielding back into view',()=>{
  const priorDocument=globalThis.document, priorRandom=Math.random
  let rng=253
  Math.random=()=>((rng=(Math.imul(1664525,rng)+1013904223)>>>0)/2**32)
  globalThis.document={createElement:testNode}
  try {
    const state=readProgress(null,null,null,true)
    Object.assign(state,{restaurantOpened:true,levels:[25,25,25],traffic:4,chefs:2,global:4})
    let edge=8.5
    const service=createService(new Scene(),testNode(),state,{project(){},completed(){},streetEdge:()=>edge},0)
    let previous=new Map(), spawns=0, exits=0, simultaneous=false, filled=0
    let clearance=Infinity, closest
    for(let i=0;i<19000;i++) {
      if(i===241) edge=15
      if(i===621) edge=7.5
      const dt=.065
      state.active+=dt
      service.tick(dt)
      const guests=service.guestTraffic()
      const current=new Map(guests.map(g=>[g.id,g]))
      for(const guest of guests) {
        const last=previous.get(guest.id)
        assert.ok(guest.z>=1.17)
        if(last) {
          assert.ok(Math.hypot(guest.x-last.x,guest.z-last.z)<=.205)
          if(last.phase==='outbound') assert.ok(guest.x<=last.x+.001)
        } else {
          assert.ok(guest.x>=edge-.001)
          assert.equal(guest.phase,'inbound')
          spawns++
        }
      }
      for(const last of previous.values()) if(!current.has(last.id)) {
        assert.equal(last.phase,'outbound')
        assert.ok(last.x<=-edge+.205)
        exits++
      }
      for(let j=0;j<guests.length;j++) for(let k=j+1;k<guests.length;k++) {
        const a=guests[j], b=guests[k]
        const distance=Math.hypot(a.x-b.x,a.z-b.z)
        if(distance<clearance) {clearance=distance;closest={a,b,i}}
      }
      simultaneous ||= guests.some(g=>g.phase==='inbound') && guests.some(g=>g.phase==='outbound')
      filled=Math.max(filled,...stationIds.map(id=>service.status(id).queue))
      previous=current
      if(state.orders>=300 && exits>=280) break
    }
    assert.ok(spawns>=300 && exits>=280 && state.orders>=300)
    assert.ok(simultaneous)
    assert.equal(filled,5)
    assert.ok(clearance>=.52,JSON.stringify({clearance,closest}))
    console.log('Guest flow',state.orders,'paid,',exits,'fully exited, minimum separation',clearance.toFixed(3))
  } finally {
    if(priorDocument===undefined) delete globalThis.document
    else globalThis.document=priorDocument
    Math.random=priorRandom
  }
})

test('a purchased position has its own order and payment while sharing the first oven',()=>{
  const priorDocument=globalThis.document
  globalThis.document={createElement:testNode}
  try {
    const state=readProgress(null,null,null,true)
    Object.assign(state,{restaurantOpened:true,levels:[12,0,0],coins:30})
    const service=createService(new Scene(),testNode(),state,{project(){},completed(){}},0)
    const advanceUntil=predicate=>{
      for(let i=0;i<1200 && !predicate();i++) {
        state.active+=.05
        service.tick(.05)
      }
      assert.ok(predicate())
    }
    advanceUntil(()=>service.guestTraffic().some(g=>g.phase==='queue'))
    assert.equal(service.status(0).queue,1)
    assert.ok(buyGlobal(state))
    advanceUntil(()=>service.servicePositions().filter(position=>position.ticket).length===2)
    const [main,extra]=service.servicePositions()
    assert.equal(extra.position,3)
    assert.notEqual(main.ticket,extra.ticket)
    assert.equal(service.status(0).queue,1)
    advanceUntil(()=>service.servicePositions().some(position=>position.position===3 && position.machine===0))
    assert.equal(new Set(service.guestTraffic().map(g=>g.id)).size,service.guestTraffic().length)
    advanceUntil(()=>service.servicePositions().every(position=>position.paid>0))
    assert.ok(state.paid[0]>0 && state.extraPaid>0)
    assert.ok(service.servicePositions().every(position=>!position.recoveries))
    assert.ok(service.operatorSales()[0]>=2)
  } finally {
    if(priorDocument===undefined) delete globalThis.document
    else globalThis.document=priorDocument
  }
})

test('owner purchases change their respective service calculations',()=>{
  const state=readProgress(null,null,null,true)
  Object.assign(state,{levels:[16,16,16],coins:500,orders:20,sold:26})
  const walk=walkSpeed(state,0)
  const cook=preparationTime(state,16,0,1,0)
  const service=registerDuration(state,0,0)
  const odds=portionOdds(state,16,0).two
  const unit=unitPrice(state,16,0)
  assert.ok(buyOwner(state,'pace'))
  assert.ok(Math.abs(walkSpeed(state,0)/walk-1.2)<1e-8)
  assert.ok(buyOwner(state,'bake'))
  assert.ok(Math.abs(cook/preparationTime(state,16,0,1,0)-1.22)<1e-8)
  assert.ok(buyOwner(state,'serve'))
  assert.ok(registerDuration(state,0,0)<service)
  assert.ok(buyOwner(state,'carry'))
  assert.equal(ownerTrayCapacity(state),2)
  assert.equal(portionOdds(state,16,0).two,odds)
  assert.equal(portionOdds(state,16,1).two,odds)
  assert.ok(buyOwner(state,'value'))
  assert.ok(unitPrice(state,16,0)>unit)
  const batch=preparationTime(state,16,0,3,0)
  assert.ok(buyOwner(state,'output'))
  assert.ok(preparationTime(state,16,0,3,0)<batch)
  assert.equal(walkSpeed(state,1),walk)
})

test('owner carries the exact batch, fetches the rest before payment, then carries two after purchase',()=>{
  const priorDocument=globalThis.document, priorRandom=Math.random
  globalThis.document={createElement:testNode}
  Math.random=()=>.3
  try {
    const state=readProgress(null,null,null,true)
    Object.assign(state,{restaurantOpened:true,levels:[16,0,0],coins:30,orders:4,sold:4})
    const kitchen=createService(new Scene(),testNode(),state,{project(){},completed(){}},0)
    function fulfill() {
      const expected=state.orders+1
      let peak=0, fetched=false
      for(let i=0;i<1300 && state.orders<expected;i++) {
        state.active+=.05
        kitchen.tick(.05)
        const [position]=kitchen.servicePositions()
        fetched ||= position.phase==='pickup'
        peak=Math.max(peak,position.ownerLoad)
      }
      assert.equal(state.orders,expected)
      return [peak,fetched]
    }
    assert.deepEqual(fulfill(),[1,true])
    assert.equal(state.sold,6)
    assert.ok(buyOwner(state,'carry'))
    assert.deepEqual(fulfill(),[2,false])
    assert.equal(state.sold,8)
    assert.equal(state.coins,5+state.lifetime)
  } finally {
    if(priorDocument===undefined) delete globalThis.document
    else globalThis.document=priorDocument
    Math.random=priorRandom
  }
})

test('out-of-order sales at separate positions of the same group settle once across reload',()=>{
  let state=readProgress(null,null,null,true)
  Object.assign(state,{levels:[4,0,0],global:1})
  const primary=assignOrder(state,0,0,2,0,()=>.9,1)
  const extra=assignOrder(state,0,3,1,1,()=>.9,2,true)
  assert.ok(completeOrder(state,extra,3,2))
  state=readProgress(JSON.stringify(state))
  assert.ok(completeOrder(state,primary,0,3))
  assert.equal(completeOrder(state,{...extra,settled:false},3,4),null)
  assert.equal(state.orders,2)
  assert.equal(state.sold,3)
  assert.ok(state.nextTicket>state.extraPaid)
  assert.ok(extraServiceOpen(state))
})

test('Mint Bay preserves independent levels and settles mixed orders with one or several operators',()=>{
  const priorDocument=globalThis.document, priorRandom=Math.random
  globalThis.document={createElement:testNode}
  try {
    for(const chefs of [0,2]) {
      let seed=941
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32)
      const state=readProgress(null,null,null,true,'R02')
      Object.assign(state,{restaurantOpened:true,levels:[12,8,12],coins:100,global:1,chefs,traffic:3})
      assert.ok(buyStation(state,1,1))
      assert.deepEqual(state.levels,[12,9,12])
      const stateBefore=state.coins
      const service=createService(new Scene(),testNode(),state,{project(){},completed(){}},0)
      let parallel=false, clearance=Infinity
      const target=chefs ? 300:28
      for(let i=0;i<40000 && state.orders<target;i++) {
        state.active+=.065
        service.tick(.065)
        if(chefs) {
          const guests=service.guestTraffic()
          for(let a=0;a<guests.length;a++) for(let b=a+1;b<guests.length;b++) {
            clearance=Math.min(clearance,Math.hypot(guests[a].x-guests[b].x,guests[a].z-guests[b].z))
          }
        }
        parallel ||= service.productionAt(1).phase==='cook' && (service.productionAt(0).phase==='cook' || service.productionAt(2).phase==='cook')
      }
      const positions=service.servicePositions()
      assert.equal(state.orders,target,JSON.stringify(positions))
      assert.ok(positions.reduce((sum,p)=>sum+p.mixedSales,0)>=2,JSON.stringify(positions))
      assert.ok(positions.every(p=>!p.recoveries),JSON.stringify(positions))
      if(chefs) {
        assert.ok(parallel)
        assert.ok(clearance>=.52,String(clearance))
        assert.ok(positions.some(p=>p.splitSales>0))
        console.log('Mint Bay load:',state.orders,'orders,',positions.reduce((sum,p)=>sum+p.mixedSales,0),'mixed orders; minimum guest clearance',clearance.toFixed(3))
      }
      assert.equal(state.coins,stateBefore+state.lifetime)
    }
  } finally {
    if(priorDocument===undefined) delete globalThis.document
    else globalThis.document=priorDocument
    Math.random=priorRandom
  }
})

test('two Mint Bay purchase strategies complete a fresh shift with one reward',()=>{
  const priorDocument=globalThis.document, priorRandom=Math.random
  globalThis.document={createElement:testNode}
  try {
    for(const earlyStaff of [true,false]) {
      let seed=earlyStaff?298:771
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32)
      const state=readProgress(null,null,null,true,'R02')
      state.restaurantOpened=true
      const service=createService(new Scene(),testNode(),state,{project(){},completed(){}},0)
      function open(id) {
        if(!buyStation(state,id,1)) return false
        service.open(id,true)
        return true
      }
      open(0)
      let reward=0
      for(let i=0;i<60000 && !reward;i++) {
        state.active+=.1
        service.tick(.1)
        if(i%20!==0) continue
        if(earlyStaff && state.global<2 && buyGlobal(state)) service.setStaff(true)
        else if(!state.levels[1] && open(1)) {}
        else if(!state.levels[2] && open(2)) {}
        else if(earlyStaff && state.chefs<1 && buyTeam(state,'chefs')) service.setStaff(true)
        else if(state.levels[0]>=6 && state.levels[1]>=4 && buyGlobal(state)) service.setStaff(true)
        else if(state.levels[0]>=8 && !state.owner.carry && buyOwner(state,'carry')) {}
        else if(state.levels[0]>=8 && !state.owner.pace && buyOwner(state,'pace')) {}
        else {
          const order=state.levels[1] && state.levels[1]+(earlyStaff?0:4)<state.levels[0] ? [1,0]:[0,1]
          for(const id of order) if(state.levels[id] && buyStation(state,id,state.levels[id]>=18?'max':1)) break
        }
        reward=claimRestaurantReward(state)
      }
      assert.equal(reward,380,JSON.stringify(state))
      assert.equal(claimRestaurantReward(state),0)
      assert.deepEqual(state.levels,[50,50,50])
      console.log('Mint Bay campaign:',earlyStaff?'staff first':'equipment first',Math.round(state.active),'seconds,',state.orders,'orders')
    }
  } finally {
    if(priorDocument===undefined) delete globalThis.document
    else globalThis.document=priorDocument
    Math.random=priorRandom
  }
})
