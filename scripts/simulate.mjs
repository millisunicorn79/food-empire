import { assignOrder, buyGlobal, buyStation, buyTeam, completeOrder, globalUpgrades, guestInterval, incomePerMinute, portionsFor, readProgress, restaurantProgress, stationIds } from '../src/economy.ts'
import { NEXT_GUEST_DELAY, orderCycle } from '../src/throughput.ts'
import { pathToFileURL } from 'node:url'

export const timepoints = [1,5,10,15,30,60]
function rng(seed) {
  return () => {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
}

export function simulate(seed = 7) {
  const state = readProgress('{"levels":[1,0,0]}')
  const random = rng(seed)
  const lanes = stationIds.map(() => ({ticket:null,ends:0,nextGuest:0,waiting:0,ready:0}))
  const events = {}
  const snapshots = []
  let previousActive = 0

  function considerPurchase() {
    for(const id of [1,2]) if(!state.levels[id] && buyStation(state,id,1)) {
      events['station'+(id+1)] = state.active
      return
    }
    if(state.chefs===0 && buyTeam(state,'chefs')) {
      events.firstHire = state.active
      return
    }
    if(state.levels[0]===1 && buyStation(state,0,1)) {
      events.firstUpgrade = state.active
      return
    }
    const open = state.levels.filter(Boolean).length
    if(open===1 && (state.chefs ? state.orders>=8 : state.orders>=6)) return
    if(open===2 && state.orders>=39) return
    const next = globalUpgrades[state.global]
    if(next && (state.global===0 || open===3 && state.coins>=next.cost*1.13) && buyGlobal(state)) return
    if(open>=2 && state.walking===0 && buyTeam(state,'walking')) return
    if(open>=2 && state.prep===0 && buyTeam(state,'prep')) return
    if(open===3 && state.traffic<2 && buyTeam(state,'traffic')) return
    const maxBeforeOpening = open===1?10:open===2?28:100
    const eligible = stationIds.filter(id=>state.levels[id]>0 && state.levels[id]<maxBeforeOpening)
      .sort((a,b)=>state.levels[a]-state.levels[b])
    for(const id of eligible) {
      const mode = open===3?'max':1
      if(buyStation(state,id,mode)) return
    }
    if(open===3) buyGlobal(state)
  }

  for(let tick=0;tick<=3600*10;tick++) {
    state.active = tick/10
    const open = state.levels.filter(Boolean).length
    if(open!==previousActive) {
      for(const id of stationIds) if(state.levels[id] && !lanes[id].waiting && !lanes[id].nextGuest) {
        lanes[id].waiting = id===0?4:2
        lanes[id].nextGuest = state.active+guestInterval(state)
      }
      previousActive=open
    }
    for(const id of stationIds) {
      const level = state.levels[id]
      if(!level) continue
      const lane = lanes[id]
      if(lane.nextGuest<=state.active && lane.waiting<5) {
        lane.waiting++
        lane.nextGuest=state.active+guestInterval(state)
      }
      if(lane.ticket && lane.ends<=state.active) {
        completeOrder(state,lane.ticket,id,state.active)
        lane.ticket=null
        lane.ready=state.active+NEXT_GUEST_DELAY
        events.firstOrder ??= state.active
      }
      if(!lane.ticket && lane.waiting>0 && state.active>=lane.ready) {
        lane.waiting--
        const ticket = assignOrder(state,id,id,portionsFor(state,level,random()),state.active,random)
        lane.ticket=ticket
        lane.ends = state.active+orderCycle(state,id,level,ticket.portions,ticket.instant)
      }
    }
    if(tick>0 && tick%20===0) considerPurchase()
    const progress = restaurantProgress(state)
    if(progress>=100) events.finished ??= state.active
    if(tick>0 && tick%600===0 && timepoints.includes(tick/600)) {
      snapshots.push({minute:tick/600,orders:state.orders,coins:state.coins,gross:state.lifetime,tips:state.tips,levels:[...state.levels],
        global:state.global,progress:Math.round(progress*10)/10,perMinute:Math.round(incomePerMinute(state))})
    }
  }
  return {events,snapshots}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const result = simulate()
  console.log(JSON.stringify(result,null,2))
}
