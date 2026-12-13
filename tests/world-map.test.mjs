import assert from 'node:assert/strict'
import test from 'node:test'
import {buildCampaignGraph,campaignGraph,mapProgress,worldTitles} from '../src/world-map-model.ts'
import { readProgress } from '../src/economy.ts'

test('campaign graph connects every entry and scales without hardcoded world lengths',()=>{
  assert.equal(worldTitles.length,6)
  assert.equal(campaignGraph.venues.size,42)
  assert.equal(campaignGraph.previous.size,41)
  assert.deepEqual([...campaignGraph.worlds.values()].map(world=>world.length),Array(6).fill(7))
  for(const size of [100,200]) {
    const input=Array.from({length:size},(_,i)=>({id:`R${i+1}`,world:1+Math.floor(i/17),name:'Fixture',menu:'',service:'',nodes:1}))
    const graph=buildCampaignGraph(input)
    assert.equal(graph.venues.size,size)
    assert.equal(graph.previous.size,size-1)
    assert.equal(graph.previous.get('R18').id,'R17')
    assert.throws(()=>buildCampaignGraph([...input,input.at(-1)]),/Invalid/)
  }
})
test('real progress keeps content availability separate from campaign completion',()=>{
  const shift=readProgress(null,null,null,true)
  const fresh=mapProgress(null,shift)
  assert.equal(fresh.venue('R01').status,'CURRENT')
  assert.equal(fresh.venue('R02').status,'LOCKED')
  assert.equal(fresh.venue('R42').development,'PLANNED')
  assert.equal(fresh.worlds[1].unlocked,false)
  Object.assign(shift,{restaurantOpened:true,levels:[25,25,25],global:4,orders:22,lifetime:360,coins:35,rewardClaimed:true})
  const ready=mapProgress(null,shift)
  assert.equal(ready.venue('R01').status,'COMPLETED')
  assert.equal(ready.venue('R02').status,'AVAILABLE')
  assert.equal(ready.venue('R02').canTransition,true)
  assert.equal(ready.crystals,0)
  const profile={current:'R02',completed:[{restaurant:'R01'},{restaurant:'R02'},{restaurant:'R02'}],unlocked:['R01','R02','R03'],crystals:10}
  const final=mapProgress(profile,readProgress(null,null,null,true,'R02'))
  assert.equal(final.completed,2)
  assert.equal(final.total,42)
  assert.equal(final.playableDone,2)
  assert.equal(final.worldsDone,0)
  assert.equal(final.crystals,10)
  assert.equal(final.venue('R03').status,'LOCKED')
  assert.equal(final.venue('R03').canTransition,false)
})
test('legacy reward neither unlocks a shared venue nor rewrites the profile',()=>{
  const legacy=readProgress(JSON.stringify({levels:[100,100,100],rewardClaimed:true,journey:true}))
  const map=mapProgress(null,legacy)
  assert.equal(map.completed,1)
  assert.equal(map.venue('R02').canTransition,false)
})

test('a later world opens only after the whole preceding region is complete',()=>{
  const shift=readProgress(null,null,null,true)
  const base={current:'R01',unlocked:['R01'],crystals:0}
  const partial=mapProgress({...base,completed:[{restaurant:'R07'}]},shift)
  assert.equal(partial.worlds[1].unlocked,false)
  const complete=mapProgress({...base,completed:campaignGraph.worlds.get(1).map(venue=>({restaurant:venue.id}))},shift)
  assert.equal(complete.worlds[1].unlocked,true)
  assert.equal(complete.worldsDone,1)
  assert.equal(complete.venue('R08').development,'PLANNED')
})
