import { equipmentCatalog, equipmentItem } from './equipment.ts'
import { restaurantCatalog, type RestaurantId } from './restaurant-catalog.ts'

type Chest = 'tutorial'|'common'|'rare'|'level'
type Weight={item:string;weight:number}
const loot:Record<Chest,readonly Weight[]>={
  tutorial:[{item:'linen-cap',weight:100}],
  common:[{item:'pier-shoes',weight:35},{item:'mint-apron',weight:30},{item:'cream-tray',weight:20},
    {item:'copper-badge',weight:12},{item:'plum-beret',weight:3}],
  rare:[{item:'plum-beret',weight:33},{item:'bay-shoes',weight:32},{item:'harbor-jacket',weight:19},
    {item:'amber-tray',weight:14},{item:'sun-badge',weight:2}],
  level:[{item:'cream-tray',weight:32},{item:'copper-badge',weight:24},{item:'bay-shoes',weight:20},
    {item:'harbor-jacket',weight:16},{item:'sun-badge',weight:8}],
}
export type RewardOffer={id:string;title:string;chest:Chest;daily?:number}
export type RewardReceipt={id:string;item:string}
export type RewardLedger={claimed:string[];daily:number;last?:RewardReceipt}
export const emptyRewardLedger=():RewardLedger=>({claimed:[],daily:-1})
const dayMilliseconds=86_400_000

export function readRewardLedger(raw:unknown):RewardLedger|null {
  if(raw===undefined) return emptyRewardLedger()
  if(!raw || typeof raw!=='object') return null
  const value=raw as RewardLedger
  if(!Array.isArray(value.claimed) || !value.claimed.every(id=>typeof id==='string') ||
    !Number.isSafeInteger(value.daily) || value.daily< -1) return null
  if(value.last!==undefined && (!value.last || typeof value.last.id!=='string' || !equipmentItem(value.last.item))) return null
  return {claimed:[...new Set(value.claimed)],daily:value.daily,last:value.last}
}

export function rewardOffers(ledger:RewardLedger,orders:number,finished:readonly RestaurantId[],now=Date.now()) {
  const available:RewardOffer[]=[]
  const completed=new Set(finished)
  const day=Math.floor(now/dayMilliseconds)
  if(day>ledger.daily) available.push({id:`daily:${day}`,title:'Ежедневный подарок',chest:'common',daily:day})
  if(orders>=1) available.push({id:'tutorial:first-order',title:'Первый заказ',chest:'tutorial'})
  for(const milestone of [15,50,100]) {
    if(orders>=milestone) available.push({id:`orders:${milestone}`,title:`${milestone} заказов`,chest:'level'})
  }
  for(const restaurant of restaurantCatalog) {
    if(completed.has(restaurant.id)) available.push({id:`restaurant:${restaurant.id}`,title:restaurant.name,chest:'rare'})
  }
  for(let world=1;world<=6;world++) {
    const venues=restaurantCatalog.filter(restaurant=>restaurant.world===world)
    if(venues.length && venues.every(venue=>completed.has(venue.id))) {
      available.push({id:`world:${world}`,title:`Мир ${world} завершён`,chest:'rare'})
    }
  }
  return available.filter(offer=>!ledger.claimed.includes(offer.id))
}

export const rewardContents=(offer:RewardOffer)=>loot[offer.chest].map(row=>({...row,label:equipmentItem(row.item)!.name}))

export function openReward(available:readonly RewardOffer[],id:string,ledger:RewardLedger,random:()=>number) {
  const offer=available.find(row=>row.id===id)
  if(!offer || ledger.claimed.includes(id) || (offer.daily!==undefined && offer.daily<=ledger.daily)) return null
  let choice=random()*100
  const item=loot[offer.chest].find(row=>{
    choice-=row.weight
    return choice<0
  })?.item
  if(!item || !equipmentCatalog.some(row=>row.id===item)) return null
  const last={id,item}
  return {item,ledger:{
    claimed:offer.daily===undefined ? [...ledger.claimed,id] : ledger.claimed,
    daily:offer.daily ?? ledger.daily,last,
  }}
}
