import { boostMultiplier, copyMarketBoosts } from './market.ts'
import { copyEquipment, equipmentBonuses, equipmentOrderValue, QUICK_COOK_FACTOR, EQUIPMENT_EFFICIENCY_CAP } from './equipment.ts'
import { buffs, guestInterval, ownerTrayCapacity, portionOdds, preparationTime, registerDuration, staffForStation, unitPrice, walkSpeed, TIP_WINDOW, type Progress, type Station } from './economy.ts'
import { SERVICE_Z, WORK_Z } from './routes.ts'

export const HANDOFF_EXTRA = .24
export const NEXT_GUEST_DELAY = .84
export const workplaceDistance = Math.abs(WORK_Z-SERVICE_Z)
export const transitTime = (state:Progress,id?:Station) => (workplaceDistance*2)/walkSpeed(state,id)
function cycleWithCapacity(state:Progress,id:Station,level:number,portions:number,instant:boolean,quick:boolean,capacity:number,owner=id===0) {
  const register=registerDuration(state,id,staffForStation(state,id,'cashiers'))
  const trips=Math.ceil(portions/capacity)
  return register+trips*(register+HANDOFF_EXTRA+transitTime(state,owner?0:id))+.15+
    (instant?.08:preparationTime(state,level,staffForStation(state,id,'chefs'),portions,owner?0:id,id)*(quick?QUICK_COOK_FACTOR:1))
}

export function budgetedTrayCapacity(state:Progress,id:Station,level:number,portions:number,instant:boolean) {
  const capacity=ownerTrayCapacity(state)
  const buffs=equipmentBonuses(state)
  if(!buffs.capacity || !state.production || portions<2) return capacity
  const bareCapacity=1+state.owner.carry
  if(capacity===bareCapacity) return capacity
  const bare={...state}
  copyMarketBoosts(state,bare)
  const baseline=cycleWithCapacity(bare,id,level,portions,instant,false,bareCapacity,true)
  // Use the fastest equipped bake and include the revenue bonus in the same budget.
  const fastest=cycleWithCapacity(state,id,level,portions,instant,buffs.quick>0,capacity,true)
  return baseline/fastest*(1+buffs.profit)>EQUIPMENT_EFFICIENCY_CAP ? bareCapacity : capacity
}

export function orderCycle(state:Progress,id:Station,level:number,portions:number,instant:boolean,quick=false) {
  return cycleWithCapacity(state,id,level,portions,instant,quick,id===0 ? budgetedTrayCapacity(state,id,level,portions,instant) : 3)
}

function projectedStation(preview:Progress,id:Station,level:number) {
  const odds = portionOdds(preview,level,id)
  const three = odds.three, two = Math.max(0,odds.two-three)
  const portions = [1-two-three,two,three]
  const perks = buffs(preview.global)
  const price = unitPrice(preview,level,id)
  let seconds=0, revenue=0
  for(let i=0;i<portions.length;i++) {
    const fast=id===0 ? equipmentBonuses(preview).quick : 0
    const instant=preview.restaurant==='R02' ? 0 : perks.instant
    const perfect=preview.restaurant==='R02' ? 0 : perks.perfect
    const outcomes=[
      { weight:instant, instant:true, quick:false },
      { weight:(1-instant)*fast, instant:false, quick:true },
      { weight:(1-instant)*(1-fast), instant:false, quick:false },
    ]
    for(const outcome of outcomes) {
      const weight=portions[i]*outcome.weight
      if(!weight) continue
      const cycle=orderCycle(preview,id,level,i+1,outcome.instant,outcome.quick)
      seconds+=cycle*weight
      const withTip = (base:number) => {
        const amount=equipmentOrderValue(preview,base,id===0)
        return Math.floor(amount*boostMultiplier(preview,'profit'))+(cycle<=TIP_WINDOW?Math.max(1,Math.floor(amount*perks.tip)):0)
      }
      revenue+=(withTip((i+1)*price)*(1-perfect)+withTip((i+1)*price*2)*perfect)*weight
    }
  }
  return revenue*60/Math.max(seconds+NEXT_GUEST_DELAY,guestInterval(preview))
}


export function stationProjection(state:Progress,id:Station,level=state.levels[id]) {
  if(!level) return 0
  const bare:Progress={...state,levels:[...state.levels]}
  bare.levels[id]=level
  if(state.production) {
    for(const station of [0,1,2] as const) {
      if(bare.levels[station] && (state.restaurant!=='R02' || (id===1)===(station===1))) bare.levels[station]=level
    }
  }
  const equipped={...bare}
  copyEquipment(state,equipped)
  copyMarketBoosts(state,bare)
  copyMarketBoosts(state,equipped)
  return Math.min(projectedStation(equipped,id,level),projectedStation(bare,id,level)*EQUIPMENT_EFFICIENCY_CAP)
}
