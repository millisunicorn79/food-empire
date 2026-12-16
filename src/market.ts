export const boostKinds = {
  profit:{name:'Больше выручки',percent:20},
  cooking:{name:'Быстрая кухня',percent:15},
  staff:{name:'Быстрая команда',percent:15},
} as const
export type BoostKind=keyof typeof boostKinds
export type MarketState={spent:number; purchased:number; expires:Partial<Record<BoostKind,number>>}
const sane=(value:unknown):value is number=>typeof value==='number' && Number.isSafeInteger(value) && value>=0
const keys=Object.keys(boostKinds) as BoostKind[]
export const BOOST_DURATION=10*60*1000
export const freshMarket=():MarketState=>({spent:0,purchased:0,expires:{}})

type Offer={id:string;name:string;cost:number;boost?:BoostKind;item?:string;chest?:true}
export const marketOffers:readonly Offer[]=[
  {id:'profit',name:boostKinds.profit.name,cost:3,boost:'profit'},
  {id:'cooking',name:boostKinds.cooking.name,cost:3,boost:'cooking'},
  {id:'staff',name:boostKinds.staff.name,cost:3,boost:'staff'},
  {id:'cap',name:'Сливовый берет',cost:5,item:'plum-beret'},
  {id:'rare',name:'Редкий сундук',cost:4,chest:true},
]

export function readMarket(raw:unknown):MarketState|null {
  if(raw===undefined) return freshMarket()
  if(!raw || typeof raw!=='object') return null
  const state=raw as MarketState
  if(!sane(state.spent) || !sane(state.purchased) || !state.expires ||
     typeof state.expires!=='object' || Array.isArray(state.expires)) return null
  const expires:MarketState['expires']={}
  for(const key of keys) {
    const end=state.expires[key]
    if(end===undefined) continue
    if(!sane(end)) return null
    expires[key]=end
  }
  return {spent:state.spent,purchased:state.purchased,expires}
}

export const spendableCrystals=(earned:number,state:MarketState)=>Math.max(0,earned-state.spent)

export function buyMarketOffer(state:MarketState,id:string,earned:number,now:number) {
  const offer=marketOffers.find(row=>row.id===id)
  if(!offer || !sane(now) || !sane(earned) || state.purchased>=Number.MAX_SAFE_INTEGER ||
     spendableCrystals(earned,state)<offer.cost) return null
  const expires={...state.expires}
  if(offer.boost) {
    if((expires[offer.boost] ?? 0)>now) return null
    expires[offer.boost]=now+BOOST_DURATION
  }
  return {offer,next:{spent:state.spent+offer.cost,purchased:state.purchased+1,expires}}
}

const active=new WeakMap<object,MarketState['expires']>()
export function applyMarketBoosts(shift:object,state:MarketState) {
  active.set(shift,state.expires)
}
export function copyMarketBoosts(from:object,to:object) {
  const expires=active.get(from)
  if(expires) active.set(to,expires)
}
export function boostMultiplier(shift:object,key:BoostKind,now?:number) {
  const until=active.get(shift)?.[key]
  return until!==undefined && until>(now ?? Date.now()) ? 1+boostKinds[key].percent/100 : 1
}
