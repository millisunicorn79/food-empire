import { buffs, guestInterval, ownerTrayCapacity, portionOdds, preparationTime, registerDuration, staffForStation, unitPrice, walkSpeed, TIP_WINDOW, type Progress, type Station } from './economy.ts'
import { SERVICE_Z, WORK_Z } from './routes.ts'

export const HANDOFF_EXTRA = .24
export const NEXT_GUEST_DELAY = .84
export const workplaceDistance = Math.abs(WORK_Z-SERVICE_Z)
export const transitTime = (state:Progress,id?:Station) => (workplaceDistance*2)/walkSpeed(state,id)
export function orderCycle(state:Progress,id:Station,level:number,portions:number,instant:boolean) {
  const register=registerDuration(state,id,staffForStation(state,id,'cashiers'))
  const trips=id===0 ? Math.ceil(portions/ownerTrayCapacity(state)):1
  return register+trips*(register+HANDOFF_EXTRA+transitTime(state,id))+.15+
    (instant?.08:preparationTime(state,level,staffForStation(state,id,'chefs'),portions,id,id))
}

export function stationProjection(state:Progress,id:Station,level=state.levels[id]) {
  if(!level) return 0
  const preview:Progress = level===state.levels[id]?state:{...state,levels:[...state.levels]}
  preview.levels[id]=level
  const odds = portionOdds(preview,level,id)
  const three = odds.three, two = Math.max(0,odds.two-three)
  const portions = [1-two-three,two,three]
  const perks = buffs(preview.global)
  const price = unitPrice(preview,level,id)
  let seconds=0, revenue=0
  for(let i=0;i<portions.length;i++) {
    for(const instant of [false,true]) {
      const weight = portions[i]*(instant?perks.instant:1-perks.instant)
      const cycle = orderCycle(preview,id,level,i+1,instant)
      seconds+=cycle*weight
      const value = (i+1)*price
      const withTip = (amount:number) => amount+(cycle<=TIP_WINDOW?Math.max(1,Math.floor(amount*perks.tip)):0)
      const expected = withTip(value)*(1-perks.perfect)+withTip(value*2)*perks.perfect
      revenue+=expected*weight
    }
  }
  return revenue*60/Math.max(seconds+NEXT_GUEST_DELAY,guestInterval(preview))
}

