import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { assignOrder, buyStation, completeOrder, quantities, quote, readProgress, stationIds, upgradeCost } from '../src/economy.ts'
import { StationReservations } from '../src/production.ts'
import { createService } from '../src/service.ts'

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
    querySelector:()=>({textContent:''}),
    append(){},
  }
}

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
