import { completionGoals, levelCap, perkCap, restaurantProgress, type Progress } from './economy.ts'
import { restaurantCatalog, type RestaurantId } from './restaurant-catalog.ts'

export const restaurants = {
  R01: { ...restaurantCatalog[0], thumbnail:'/sweet-pier.webp', next:'R02', transitionLevel:15, fee:35, crystals:10 },
  R02: { ...restaurantCatalog[1], thumbnail:'/mint-bay.svg', next:'R03', transitionLevel:25, fee:0, crystals:0 },
} as const

type Reward = { restaurant:RestaurantId; crystals:number; coins:number }
type Result = { restaurant:RestaurantId; orders:number; revenue:number; active:number; fee:number }
export type Campaign = {
  version:1; current:RestaurantId; world:number; unlocked:RestaurantId[]; completed:Result[];
  rewards:Reward[]; crystals:number; settings:{sound:boolean}
}
export const campaignKey = (shiftKey:string) => shiftKey+'.campaign.v1'
export const restaurantShiftKey = (shiftKey:string,restaurant:RestaurantId) =>
  restaurant==='R01' ? shiftKey : `${shiftKey}.${restaurant.toLowerCase()}.v1`
export const bayShiftKey = (shiftKey:string) => restaurantShiftKey(shiftKey,'R02')
export const newCampaign = (sound:boolean):Campaign => ({
  version:1,current:'R01',world:1,unlocked:['R01'],completed:[],rewards:[],crystals:0,settings:{sound},
})
export function readCampaign(raw:string|null):Campaign|null {
  try {
    const value=JSON.parse(raw ?? 'null') as Campaign|null
    if(!value || value.version!==1 || !['R01','R02'].includes(value.current) || value.world!==1 ||
      !Array.isArray(value.unlocked) || !Array.isArray(value.completed) || !Array.isArray(value.rewards) ||
      !Number.isSafeInteger(value.crystals) || value.crystals<0 || typeof value.settings?.sound!=='boolean') return null
    if(value.current==='R02' && (!value.unlocked.includes('R02') || !value.completed.some(record=>record?.restaurant==='R01'))) return null
    return value
  } catch { return null }
}
export function r01Transition(shift:Progress) {
  const {orders,revenue,reserve,reward}=completionGoals(shift)
  const {fee,crystals,transitionLevel}=restaurants.R01
  const checks=[
    { label:'Открыты все три модуля', met:shift.levels.every(level=>level>0) },
    { label:'Общий уровень 25', met:shift.levels.every(level=>level===levelCap(shift)) },
    { label:'Куплены четыре общих улучшения', met:shift.global>=perkCap(shift) },
    { label:`Выполнено заказов · ${shift.orders} / ${orders}`, met:shift.orders>=orders },
    { label:`Выручка · ${shift.lifetime} / ${revenue}`, met:shift.lifetime>=revenue },
    { label:`Денежный резерв · ${reserve} монет`, met:shift.rewardClaimed || shift.coins>=reserve },
    { label:`Баланс для перехода · ${fee} монет`, met:shift.coins>=fee },
  ]
  const visible=Boolean(!shift.restaurant && shift.production && shift.restaurantOpened && shift.levels[0]>=transitionLevel)
  return {checks,visible,ready:visible && checks.every(check=>check.met),percent:restaurantProgress(shift),fee,crystals,reward}
}
export const transitionKey = (shiftKey:string) => shiftKey+'.transition.v1'
type Transition = { from?:RestaurantId; campaign:Campaign; source:string; balance:string }

export function transitionR01(storage:Storage,shiftKey:string,expected:string) {
  const raw=storage.getItem(shiftKey)
  if(raw!==expected || storage.getItem(transitionKey(shiftKey))) return false
  const shift=JSON.parse(raw) as Progress
  const current=readCampaign(storage.getItem(campaignKey(shiftKey))) ?? newCampaign(shift.sound)
  const offer=r01Transition(shift)
  if(!offer.ready || current.current!=='R01' || current.completed.some(record=>record.restaurant==='R01')) return false
  const amount=shift.rewardClaimed?0:offer.reward
  const completed:Result={restaurant:'R01',orders:shift.orders,revenue:shift.lifetime,active:shift.active,fee:offer.fee}
  const campaign:Campaign={...current,current:'R02',unlocked:[...new Set<RestaurantId>([...current.unlocked,'R02'])],
    completed:[...current.completed,completed],rewards:[...current.rewards,{restaurant:'R01',crystals:offer.crystals,coins:offer.reward}],
    crystals:current.crystals+offer.crystals,settings:{sound:shift.sound}}
  const balance=JSON.stringify({...shift,coins:shift.coins-offer.fee+amount,rewardClaimed:true,finaleSeen:true})
  // The journal is the commit point. Replaying a write sets fixed balances and reward IDs.
  storage.setItem(transitionKey(shiftKey),JSON.stringify({from:'R01',campaign,source:raw,balance} satisfies Transition))
  recoverTransition(storage,shiftKey)
  return true
}

export function recoverTransition(storage:Storage,shiftKey:string) {
  const key=transitionKey(shiftKey)
  const raw=storage.getItem(key)
  if(!raw) return
  let record:Transition
  try { record=JSON.parse(raw) as Transition } catch { return }
  if(!record || !readCampaign(JSON.stringify(record.campaign)) || typeof record.source!=='string' || typeof record.balance!=='string') return
  const to=record.campaign.current
  // Journals before the multi-venue format were always written from R01.
  const from=record.from ?? 'R01'
  if(!restaurantCatalog.some(venue=>venue.id===from) || from===to ||
     !record.campaign.completed.some(result=>result?.restaurant===from)) return
  const current=readCampaign(storage.getItem(campaignKey(shiftKey)))
  if(current && current.current!==from && current.current!==to) return
  if(!current || current.current===from) storage.setItem(campaignKey(shiftKey),JSON.stringify(record.campaign))
  const origin=restaurantShiftKey(shiftKey,from)
  if(storage.getItem(origin)===record.source) storage.setItem(origin,record.balance)
  storage.removeItem(key)
}

export function recordBayCompletion(storage:Storage,shiftKey:string,shift:Progress) {
  const key=campaignKey(shiftKey)
  const player=readCampaign(storage.getItem(key))
  if(!player || player.current!=='R02' || shift.restaurant!=='R02' || !shift.rewardClaimed ||
    player.completed.some(record=>record.restaurant==='R02')) return false
  player.completed.push({restaurant:'R02',orders:shift.orders,revenue:shift.lifetime,active:shift.active,fee:0})
  player.rewards.push({restaurant:'R02',crystals:0,coins:completionGoals(shift).reward})
  storage.setItem(key,JSON.stringify(player))
  return true
}
