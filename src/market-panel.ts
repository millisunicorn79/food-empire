import { BOOST_DURATION, boostKinds, marketOffers, spendableCrystals, type MarketState } from './market.ts'
import { rewardContents } from './rewards.ts'

export function marketMarkup(state:MarketState,earned:number,now:number) {
  const available=spendableCrystals(earned,state)
  const time=new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit'})
  const goods=marketOffers.map(offer=>{
    const until=offer.boost ? state.expires[offer.boost] : undefined
    const effect=offer.boost ? `+${boostKinds[offer.boost].percent}% · ${BOOST_DURATION/60000} мин` : ''
    const odds=offer.chest ? `<details><summary>Предметы и шансы</summary><ul>${rewardContents({id:'market-preview',title:'',chest:'rare'}).map(row=>`<li>${row.label} · ${row.weight}%</li>`).join('')}</ul></details>` : ''
    return `<article class="card reward-card"><div class="card-main"><strong>${offer.name}</strong>
      ${effect ? `<small>${effect}${until && until>now?` · действует до ${time.format(until)}`:''}</small>`:''}
      ${odds}</div><button class="buy" data-market="${offer.id}" ${available<offer.cost?'disabled':''}>◆ ${offer.cost}</button></article>`
  }).join('')
  return `<button id="open-rewards" class="setting-row">Бесплатные подарки</button><div class="card-list">${goods}</div>`
}
