import { equipmentCatalog, equipmentItem, rarities } from './equipment.ts'
import { inventoryItem, type Inventory } from './inventory.ts'
import { rewardContents, type RewardOffer } from './rewards.ts'

export function rewardMarkup(state:Inventory,offers:readonly RewardOffer[],orders:number) {
  const last=state.rewards.last && equipmentItem(state.rewards.last.item)
  const owned=equipmentCatalog.filter(item=>inventoryItem(state,item.id,orders)?.owned)
  return `<div id="reward-receipt" class="reward-receipt" role="status">${last?`<i class="reward-chest is-open" aria-hidden="true"></i><div><strong>Последняя награда</strong><span>${last.name} · ${rarities[last.rarity].label}</span></div>`:''}</div>
    <div class="card-list">${offers.length?offers.map(offer=>`<article class="card reward-card">
      <i class="reward-chest" aria-hidden="true"></i>
      <div class="card-main"><strong>${offer.title}</strong>
      <details><summary>Предметы и шансы</summary><ul>${rewardContents(offer).map(row=>`<li>${row.label} · ${row.weight}%</li>`).join('')}</ul></details></div>
      <button class="buy" data-reward="${offer.id}">Открыть</button></article>`).join(''):
      '<p>Все доступные награды получены. Ежедневный подарок обновляется в полночь UTC.</p>'}
    </div>
    <h3>Коллекция · ${owned.length} / ${equipmentCatalog.length}</h3>
    <ul class="reward-collection">${equipmentCatalog.map(item=>`<li>${item.name}<small>${owned.includes(item)?rarities[item.rarity].label:'Не открыт'}</small></li>`).join('')}</ul>`
}
