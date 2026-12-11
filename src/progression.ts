import { completionGoals, levelCap, perkCap, globalOffer, incomePerMinute, MILESTONES, nextRestaurant, restaurantProgress, restaurantTier, RESTAURANT_MILESTONES, stations, type Progress } from './economy.ts'
import { icon } from './icons.ts'

const clockFormat = new Intl.NumberFormat('ru-RU')
export const money = (n:number) => clockFormat.format(Math.round(n))
export const tierNames = ['Обычная','Улучшенная','Профессиональная','Премиальная','Премиальная+','Максимальная']
export function duration(seconds:number) {
  const whole = Math.floor(seconds)
  const hours = Math.floor(whole/3600), minutes = Math.floor(whole/60)%60
  return hours>0 ? `${hours} ч ${minutes} мин` : minutes>0 ? `${minutes} мин ${whole%60} с` : `${whole} с`
}
export function goal(state:Progress) {
  if(state.restaurant==='R02') {
    if(nextRestaurant(state)) return 'Мятная бухта завершена'
    if(!state.restaurantOpened) return 'Откройте Мятную бухту'
    if(!state.levels[0]) return 'Распакуйте мятную витрину'
    if(!state.levels[1]) return 'Откройте вафельницу · 8 заказов'
    if(!state.levels[2]) return 'Откройте холодную линию · 24 заказа'
    if(state.levels[0]<50 || state.levels[1]<50) return 'Развивайте обе группы до уровня 50'
    if(state.global<perkCap(state)) return `Улучшения ресторана · ${state.global}/${perkCap(state)}`
    return 'Достигните целей выручки и заказов'
  }
  if(nextRestaurant(state)) return 'Пончиковая завершена'
  if(!state.restaurantOpened) return 'Откройте «Сладкий причал»'
  if(!state.levels[0]) return 'Распакуйте первую печь'
  if(state.orders===0) return 'Дождитесь первого заказа'
  if(state.production) {
    if(state.levels[0]===1) return 'Улучшите группу пончиков'
    if(!state.levels[1]) return 'Откройте второй модуль · 2 заказа'
    if(!state.global) return 'Добавьте место для покупателя'
    if(!state.chefs && !state.cashiers) return 'Наймите сотрудника · 5 заказов'
    if(!state.owner.pace) return 'Улучшите скорость владельца в меню «Команда»'
    if(!state.levels[2]) return 'Откройте третий модуль · 10 заказов'
    if(state.levels[0]<levelCap(state)) return 'Улучшите группу до уровня 25'
    if(state.global<perkCap(state)) return `Улучшения ресторана · ${state.global}/${perkCap(state)}`
    const {orders,revenue,reserve}=completionGoals(state)
    if(state.orders<orders) return `Заказы · ${state.orders}/${orders}`
    if(state.lifetime<revenue) return `Выручка · ${money(state.lifetime)} / ${money(revenue)}`
    return `Накопите ${money(reserve)} монет`
  }
  if(state.journey) {
    if(state.levels[0]===1) return 'Улучшите классическую печь'
    if(!state.levels[1]) return 'Распакуйте ванильную печь'
    if(!state.global) return 'Добавьте место для покупателя'
    if(!state.chefs && !state.cashiers) return 'Наймите первого сотрудника · 5 заказов'
    if(!state.owner.pace) return 'Улучшите скорость владельца в меню «Команда»'
    if(!state.levels[2]) return 'Распакуйте черничную печь · 52 заказа'
    if(state.levels.some(level=>level<100)) return 'Улучшите три станции до уровня 100'
    if(state.global<perkCap(state)) return `Улучшения ресторана · ${state.global}/${perkCap(state)}`
    const {orders,revenue,reserve}=completionGoals(state)
    if(state.orders<orders) return `Заказы · ${state.orders}/${orders}`
    if(state.lifetime<revenue) return `Выручка · ${money(state.lifetime)} / ${money(revenue)}`
    return `Накопите ${money(reserve)} монет`
  }
  if(state.levels[0]===1) return 'Улучшите печь за 10 монет'
  if(state.levels[0]<3 && state.orders<6) return 'Улучшите классическую печь'
  if(state.chefs+state.cashiers===0 && state.levels[1]===0) return `Наймите сотрудника · ${Math.min(9,state.orders)}/9 заказов`
  if(state.levels[1]===0) return `Откройте ваниль · ${Math.min(stations[1].orders,state.orders)}/${stations[1].orders} заказов`
  if(state.levels[2]===0) return `Откройте чернику · ${Math.min(stations[2].orders,state.orders)}/${stations[2].orders} заказов`
  const level = Math.min(...state.levels)
  const next = MILESTONES.find(m=>m>level)
  return next ? `Улучшите все печи до уровня ${next}` : `Улучшения ресторана · ${state.global}/${perkCap(state)}`
}
export function tutorialTarget(state:Progress) {
  if(state.tutorialSkipped || !state.restaurantOpened) return null
  if(!state.levels[0]) return 'first-crate'
  if(!state.orders) return null
  if(state.levels[0]===1) return 'first-crate'
  if(!state.levels[1]) return 'vanilla-crate'
  if(!state.global) return 'progress-tab'
  if(!state.chefs && !state.cashiers) return 'team-tab'
  if(!state.owner.pace) return 'team-tab'
  if(!state.levels[2]) return 'blueberry-crate'
  if(state.levels.some(level=>level<levelCap(state))) return 'stations-tab'
  if(state.global<perkCap(state)) return 'progress-tab'
  return null
}

export function perkMarkup(state:Progress,coin:string) {
  const percent = Math.floor(restaurantProgress(state)+1e-8)
  const tier = restaurantTier(state)
  const openCount = state.levels.filter(Boolean).length
  const next = globalOffer(state)
  return `<section class="progress-card">
      <div class="progress-top"><strong>${goal(state)}</strong><b>${percent}%</b></div>
      <progress max="100" value="${percent}" aria-label="Развитие пончиковой"></progress>
      <div class="reward-tiers">${RESTAURANT_MILESTONES.map((m,i)=>`<span class="${i<tier?'won':''}">${icon(i<tier?'check':'star')}${m}%</span>`).join('')}</div>
      <small>Каждый этап умножает цену всех блюд на 1,10.</small>
    </section>
    ${next?`<article class="card next-perk">
      <span class="tab-icon gold">${icon('star')}</span>
      <div class="card-main"><strong>${next.title}</strong><small>${next.detail}</small><div class="team-level">Улучшение ${state.global+1} / ${perkCap(state)}${openCount<next.stations?` · нужно станций: ${next.stations}`:''}</div></div>
      <button id="buy-perk" class="buy" ${next.affordable?'':'disabled'}>${coin}${money(next.cost)}</button>
    </article>`:`<div class="progress-done">${icon('check')} Все ${perkCap(state)} улучшений куплены.</div>`}
    ${nextRestaurant(state)?'<button id="open-finale" class="setting-row">Итоги пончиковой</button>':''}
    ${state.restaurant==='R02'?'<small>Цели R02 · две группы уровня 50 · три модуля · 10 улучшений.</small>':state.journey ? `<small>Цели R01 · ${state.production?'3 модуля · группа уровня 25 · 4 улучшения':'3 печи уровня 100 · 30 улучшений'} · ${completionGoals(state).orders} заказов · ${money(completionGoals(state).revenue)} выручки · ${money(completionGoals(state).reserve)} в кассе.</small>` : ''}`
}

export function finaleMarkup(state:Progress) {
  const values = [
    ['Заказы',money(state.orders)],['Порции',money(state.sold)],['Активная смена',duration(state.active)],
    ['Выручка',money(state.lifetime)],['Чаевые',money(state.tips)],['Офлайн',money(state.offline)],
  ]
  const next = nextRestaurant(state)!
  return `<div class="finale-hero"><img src="${state.restaurant==='R02'?'/mint-scoop.svg':'/donut.svg'}" alt=""><b>100%</b><span>${state.restaurant==='R02'?'Мятная бухта':'Сладкий причал'}</span></div>
    <div class="result-grid">${values.map(([label,value])=>`<div><small>${label}</small><b>${value}</b></div>`).join('')}</div>
    <p class="next-venue" data-next-restaurant="${next.id}">${icon('check')} ${state.rewardClaimed ? `Награда за завершение +${completionGoals(state).reward} монет` : 'Все цели пончиковой выполнены'}</p>
    ${state.restaurant==='R02'?'<p>Доступный тестовый контент завершён. R03 запланирован.</p>':''}
    <button id="end-finale" class="buy wide-buy">Продолжить смену</button>`
}
export function offlineMarkup(state:Progress,coin:string) {
  const notice = state.offlineNotice!
  return `<div class="offline-hero"><img src="/donut.svg" alt=""><div><small>За ${duration(notice.seconds)} отсутствия</small><b>${coin} +${money(notice.coins)}</b></div></div>
    <p class="offline-rate">50% от измеренной выручки ${money(incomePerMinute(state))} монет/мин. Максимум за один период — 4 часа.</p>
    <button id="accept-offline" class="buy wide-buy">К работе</button>`
}
