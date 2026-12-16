import { bonusLabels, equipmentCatalog, equipmentItem, rarities, slots, trayLevelMovement, type EquipmentSlot, type Loadout } from './equipment.ts'
import { inventoryItem, itemValue, MAX_ITEM_LEVEL, type Inventory } from './inventory.ts'

export type InventoryFilters={slot:string; rarity:string; sort:string}
const labelSort=new Intl.Collator('ru')
const rarityOrder=Object.keys(rarities)
const percent=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1})
const itemEffect=(item:typeof equipmentCatalog[number],level:number)=>
  item.bonus==='capacity' ? `+1 порция в пределах темпа кухни${level>1? ` · Скорость владельца +${percent.format(trayLevelMovement(level)*100)}%`:''}` :
    `${bonusLabels[item.bonus]} · +${percent.format(itemValue(item.value,level)*100)}%`

export function itemLevels(state:Inventory) {
  return Object.fromEntries(equipmentCatalog.map(item=>[item.id,state.items[item.id]?.level ?? 1]))
}
export function tentativeLoadout(state:Inventory,selected:string):Loadout {
  const item=equipmentItem(selected)
  return item ? {...state.equipped,[item.slot]:selected} : state.equipped
}
export function inventoryMarkup(state:Inventory,orders:number,filters:InventoryFilters,selected:string,tryOn:boolean) {
  const results=equipmentCatalog.filter(item=>(!filters.slot || item.slot===filters.slot) && (!filters.rarity || item.rarity===filters.rarity))
  const levels=itemLevels(state)
  results.sort((a,b)=>{
    if(filters.sort==='rarity') return rarityOrder.indexOf(b.rarity)-rarityOrder.indexOf(a.rarity)
    if(filters.sort==='slot') return labelSort.compare(slots[a.slot],slots[b.slot]) || labelSort.compare(a.name,b.name)
    if(filters.sort==='level') return levels[b.id]-levels[a.id]
    return labelSort.compare(a.name,b.name)
  })
  const view=inventoryItem(state,selected,orders)
  const options=(values:Record<string,string>,active:string)=>Object.entries(values)
    .map(([value,label])=>`<option value="${value}" ${value===active?'selected':''}>${label}</option>`).join('')
  const detail=view ? detailMarkup(state,view,tryOn) : '<p>Выберите предмет, чтобы сравнить характеристики.</p>'
  return `<div class="inventory-preview" id="inventory-preview"></div>
    <div class="inventory-rotate"><button id="rotate-owner-left" class="setting-row">↶ Влево</button><button id="rotate-owner-right" class="setting-row">↷ Вправо</button></div>
    <div class="inventory-equipped">${Object.entries(slots).map(([slot,label])=>{
      const id=state.equipped[slot as EquipmentSlot]
      return `<div><small>${label}</small><strong>${equipmentItem(id)?.name ?? 'Свободно'}</strong></div>`
    }).join('')}</div>
    <p id="inventory-bonuses"></p>
    <div class="inventory-filters">
      <label>Слот <select id="inventory-slot">${options({'':'Все',...slots},filters.slot)}</select></label>
      <label>Редкость <select id="inventory-rarity">${options({'':'Все',...Object.fromEntries(Object.entries(rarities).map(([id,r])=>[id,r.label]))},filters.rarity)}</select></label>
      <label>Порядок <select id="inventory-sort">${options({name:'По названию',rarity:'По редкости',slot:'По слоту',level:'По уровню'},filters.sort)}</select></label>
    </div>
    <p>Один дубликат за каждые восемь оплаченных заказов после открытия предмета.</p>
    <div class="inventory-list">${results.length ? results.map(item=>{
      const row=inventoryItem(state,item.id,orders)!
      return `<button id="item-${item.id}" data-item="${item.id}" aria-pressed="${selected===item.id}" class="inventory-item" style="--rarity:${rarities[item.rarity].color}">
        <strong>${item.name}</strong><small>${rarities[item.rarity].label} · ${row.owned?`Ур. ${row.level} · Дубликаты ${row.copies}`:`${item.orders} заказов`}</small>
      </button>`
    }).join(''):'<p>Нет предметов с такими фильтрами.</p>'}</div>
    <section class="inventory-detail" aria-live="polite">${detail}</section>`
}

function detailMarkup(state:Inventory,view:NonNullable<ReturnType<typeof inventoryItem>>,tryOn:boolean) {
  const {item,owned,copies,level,upgradeCost,mergeTarget}=view
  const current=equipmentItem(state.equipped[item.slot])
  const active=current?.id===item.id
  const difference=current && !active ? `<p>Надето · ${current.name}. ${itemEffect(current,state.items[current.id]?.level ?? 1)}</p>` : ''
  const upgrade=upgradeCost ? `<p>Уровень ${level} → ${level+1}. ${itemEffect(item,level+1)}</p>` : `<p>Максимальный уровень ${MAX_ITEM_LEVEL}</p>`
  return `<h3>${item.name}</h3><p>${itemEffect(item,level)}</p>${difference}
    <button id="inventory-try" class="setting-row" aria-pressed="${tryOn}">Примерить</button>
    <button id="inventory-equip" data-inventory-action="equip" class="buy" ${owned?'':'disabled'}>${active?'Снять':'Надеть'}</button>
    ${owned ? `${upgrade}${upgradeCost?`<button id="inventory-upgrade" data-inventory-action="upgrade" class="buy" ${copies>=upgradeCost?'':'disabled'}>Улучшить · ${upgradeCost} дубл.</button>`:''}
      ${mergeTarget?`<p>Объединение сохраняет предмет и тратит три дубликата. Результат · ${mergeTarget.name}.</p>
      <button id="inventory-merge" data-inventory-action="merge" class="buy" ${copies>=3?'':'disabled'}>Объединить · 3 дубл.</button>`:''}`
    : `<p>Открывается после ${item.orders} заказов или объединением.</p>`}`
}
