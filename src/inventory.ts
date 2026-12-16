import { freshMarket, readMarket, type MarketState } from './market.ts'
import { emptyRewardLedger, readRewardLedger, type RewardLedger } from './rewards.ts'
import { equipmentCatalog, equipmentItem, readEquipment, type Loadout } from './equipment.ts'

export const inventoryKey=(shiftKey:string)=>shiftKey+'.inventory.v2'
export const MAX_ITEM_LEVEL=3
type ItemRecord={ level:number; spent:number; merged:number; gifted?:number; inherited?:true }
export type Inventory={version:4; market:MarketState; equipped:Loadout; highOrderMark:number; rewards:RewardLedger; items:Partial<Record<string,ItemRecord>>}
const startingRecord:Readonly<ItemRecord>=Object.freeze({level:1,spent:0,merged:0})
const recordFor=(state:Inventory,id:string)=>state.items[id] ?? startingRecord
const count=(n:unknown):n is number=>typeof n==='number' && Number.isSafeInteger(n) && n>=0

export function readInventory(raw:string|null,legacy:string|null):Inventory|null {
  if(raw===null) {
    const equipped=readEquipment(legacy)
    if(!equipped) return null
    const items:Inventory['items']={}
    for(const id of Object.values(equipped)) items[id]={...startingRecord,inherited:true}
    return {version:4,equipped,highOrderMark:0,items,rewards:emptyRewardLedger(),market:freshMarket()}
  }
  try {
    const save=JSON.parse(raw)
    if(![2,3,4].includes(save?.version) || !count(save.highOrderMark) || !save.items ||
       typeof save.items!=='object' || Array.isArray(save.items)) return null
    const rewards=readRewardLedger(save.rewards)
    const market=readMarket(save.market)
    if(!rewards || !market) return null
    const equipped=readEquipment(JSON.stringify({version:1,equipped:save.equipped}))
    if(!equipped) return null
    const items:Inventory['items']={}
    for(const {id} of equipmentCatalog) {
      const row=save.items[id]
      if(row===undefined) continue
      if(!row || !count(row.level) || row.level<1 || row.level>MAX_ITEM_LEVEL ||
         !count(row.spent) || !count(row.merged) || (row.gifted!==undefined && !count(row.gifted))) return null
      items[id]={level:row.level,spent:row.spent,merged:row.merged,gifted:row.gifted ?? 0,...(row.inherited===true?{inherited:true as const}:{})}
    }
    return {version:4,equipped,highOrderMark:save.highOrderMark,items,rewards,market}
  } catch { return null }
}

export function inventoryItem(state:Inventory,id:string,orders:number) {
  const item=equipmentItem(id)
  if(!item) return
  const best=Math.max(state.highOrderMark,orders)
  const record=recordFor(state,id)
  const received=Math.min(Number.MAX_SAFE_INTEGER,record.merged+(record.gifted ?? 0))
  const owned=best>=item.orders || state.equipped[item.slot]===id || received>0 || record.inherited===true
  const earned=Math.max(0,Math.floor((best-item.orders)/8))
  const firstMerged=best<item.orders && !record.inherited && received>0 ? 1 : 0
  const copies=Math.max(0,Math.min(Number.MAX_SAFE_INTEGER,earned+received)-firstMerged-record.spent)
  const upgradeCost=record.level<MAX_ITEM_LEVEL ? record.level : 0
  const mergeTarget=equipmentCatalog.find(other=>other.slot===item.slot && other.orders>item.orders)
  return {item,owned,copies,level:record.level,upgradeCost,mergeTarget}
}

export { itemValue } from './equipment.ts'
export type InventoryAction='equip'|'upgrade'|'merge'

export function changeInventory(state:Inventory,id:string,orders:number,action:InventoryAction):Inventory|null {
  const view=inventoryItem(state,id,orders)
  if(!view?.owned) return null
  const {item,level,copies,upgradeCost,mergeTarget}=view
  const equipped={...state.equipped}
  const items={...state.items}
  const row=recordFor(state,id)
  if(action==='equip') {
    if(equipped[item.slot]===id) delete equipped[item.slot]
    else equipped[item.slot]=id
  } else if(action==='upgrade') {
    if(!upgradeCost || copies<upgradeCost || row.spent>Number.MAX_SAFE_INTEGER-upgradeCost) return null
    items[id]={...row,level:level+1,spent:row.spent+upgradeCost}
  } else {
    if(!mergeTarget || copies<3 || row.spent>Number.MAX_SAFE_INTEGER-3) return null
    const target=recordFor(state,mergeTarget.id)
    if(target.merged>=Number.MAX_SAFE_INTEGER) return null
    items[id]={...row,spent:row.spent+3}
    items[mergeTarget.id]={...target,merged:target.merged+1}
  }
  return {...state,equipped,items,highOrderMark:Math.max(state.highOrderMark,orders)}
}

export function grantRewardItem(state:Inventory,id:string,ledger:RewardLedger,orders:number):Inventory|null {
  if(!equipmentItem(id)) return null
  const row=recordFor(state,id)
  if((row.gifted ?? 0)>=Number.MAX_SAFE_INTEGER) return null
  return {...state,rewards:ledger,highOrderMark:Math.max(state.highOrderMark,orders),
    items:{...state.items,[id]:{...row,gifted:(row.gifted ?? 0)+1}}}
}
