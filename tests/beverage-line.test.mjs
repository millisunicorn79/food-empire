import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BeverageLine, berryLighthouse } from '../src/beverage-line.ts'

test('R03 chills a batch, mixes the requested syrup and serves each reservation once',()=>{
  const line=new BeverageLine()
  assert.equal(line.order(1,'mors',3),true)
  assert.equal(line.order(2,'lemonade',2),true)
  line.tick(4.99)
  assert.equal(line.active,undefined)
  line.tick(.02)
  assert.equal(line.active.syrup,'mors')
  assert.equal(line.chilled,1)
  assert.equal(line.collect(1),undefined)
  line.tick(3)
  assert.deepEqual(line.collect(1),{id:1,syrup:'mors',portions:3})
  assert.equal(line.collect(1),undefined)
  assert.equal(line.active,undefined)
  line.tick(4)
  assert.deepEqual(line.collect(2),{id:2,syrup:'lemonade',portions:2})
  assert.equal(line.order(2,'mors',1),false)
})

test('R03 keeps storage bounded and cancelling a mixed order does not replenish syrup-free stock',()=>{
  const line=new BeverageLine()
  line.tick(200)
  assert.equal(line.chilled,berryLighthouse.storage)
  assert.equal(line.order(3,'mors',3),true)
  line.tick(0)
  assert.equal(line.chilled,5)
  assert.equal(line.cancel(3),true)
  assert.equal(line.chilled,5)
  assert.equal(line.order(4,'lemonade',2),true)
  line.tick(100)
  assert.equal(line.collect(3),undefined)
  assert.equal(line.collect(4).syrup,'lemonade')
  assert.equal(line.chilled,7)
})

test('R03 completes 100 queued drinks with the assigned syrup and no duplicate collections',()=>{
  const line=new BeverageLine()
  for(let id=1;id<=100;id++) {
    assert.equal(line.order(id,id%2?'mors':'lemonade',1+id%3),true)
  }
  const collected=[]
  for(let elapsed=0;elapsed<700;elapsed+=.25) {
    line.tick(.25)
    assert.ok(line.chilled>=0 && line.chilled<=berryLighthouse.storage)
    const id=collected.length+1
    const order=line.collect(id)
    if(order) {
      assert.equal(order.syrup,id%2?'mors':'lemonade')
      assert.equal(order.portions,1+id%3)
      collected.push(order)
      assert.equal(line.collect(id),undefined)
    }
  }
  assert.equal(collected.length,100)
})
