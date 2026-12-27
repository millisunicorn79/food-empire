import { recoverShift, shiftBackupKey, writeShift } from './shift-backup.ts'
import { applyMarketBoosts, buyMarketOffer, copyMarketBoosts, freshMarket, spendableCrystals } from './market.ts'
import { marketMarkup } from './market-panel.ts'
import { rewardMarkup } from './reward-panel.ts'
import { openReward, rewardOffers } from './rewards.ts'
import { restaurantCatalog } from './restaurant-catalog.ts'
import { applyEquipment, bonusLabels, copyEquipment, equipmentBonuses, equipmentKey } from './equipment.ts'
import { changeInventory, grantRewardItem, inventoryKey, readInventory, type Inventory, type InventoryAction } from './inventory.ts'
import { inventoryMarkup, itemLevels, tentativeLoadout, type InventoryFilters } from './inventory-panel.ts'
import { createOwnerPreview } from './owner-preview.ts'
import { mapProgress } from './world-map-model.ts'
import { bay } from './bay.ts'
import { bayShiftKey, campaignKey, readCampaign, recordBayCompletion, recoverTransition, restaurants, r01Transition, transitionR01 } from './campaign.ts'
import { enableProfile, profileFrame, profiling } from './performance.ts'
import * as T from 'three'
import { buyGlobal, buyOwner, buyStation, buyTeam, checkpoint, claimRestaurantReward, extraServiceOpen, globalOffer, grantOffline, incomePerMinute, LEGACY_KEY, levelCap, GROUP_MILESTONES, MILESTONES, nextRestaurant, ownerOffer, ownerTrayCapacity, ownerUpgrades, portionOdds, PREVIOUS_KEY, preparationTime, quantities, quote, readProgress, restaurantProgress, restaurantTier, SAVE_KEY as ORIGINAL_SAVE_KEY, staffForStation, stationIds, stations, stationStats, team, teamOffer, unitPrice, type OwnerUpgrade, type Quantity, type Station, type TeamUpgrade } from './economy.ts'
import { stationProjection } from './throughput.ts'
import { createAudio } from './audio.ts'
import { finaleMarkup, goal, money, offlineMarkup, perkMarkup, tierNames, tutorialTarget } from './progression.ts'
import { icon } from './icons.ts'
import { DECK_Y, LANE_X, OVEN_Z } from './routes.ts'
import { createService } from './service.ts'
import { recipes, type WorkPhase } from './production.ts'
import { createWorld } from './world.ts'

const get = (id:string) => document.getElementById(id)!
const stage = get('world')
const markers = get('markers')
const effects = get('effects')
const balance = get('coins').parentElement!
const dialog = get('panel') as HTMLDialogElement
const motion = matchMedia('(prefers-reduced-motion: reduce)').matches ? .25 : 1
const coin = '<i class="coin" aria-hidden="true"></i>'
const number = new Intl.NumberFormat('ru-RU')
const format = (n:number) => number.format(n)
const brief = new Intl.NumberFormat('ru-RU',{notation:'compact',maximumFractionDigits:1})
const vector = new T.Vector3()
let messageTimer = 0

function load(key:string) {
  try { return localStorage.getItem(key) } catch { return null }
}
const isolatedKitchen=new URLSearchParams(location.search).get('kitchen')==='shared'
const sourceShiftKey=isolatedKitchen?'food-empire.r01-shared.v1':ORIGINAL_SAVE_KEY
try { recoverTransition(localStorage,sourceShiftKey) } catch { /* The journal is replayed on the next launch. */ }
const campaign=readCampaign(load(campaignKey(sourceShiftKey)))
const mintBay=campaign?.current==='R02'
const SAVE_KEY=mintBay?bayShiftKey(sourceShiftKey):sourceShiftKey
let transitioning=false
let lastSaved=load(SAVE_KEY)
const restoredShift=recoverShift(lastSaved,load(shiftBackupKey(SAVE_KEY)))
let stale=false
const previous=isolatedKitchen || mintBay?null:load(PREVIOUS_KEY)
const legacy=isolatedKitchen || mintBay?null:load(LEGACY_KEY)
const progress = readProgress(restoredShift,previous,legacy,true,mintBay?'R02':undefined)
const oldWardrobeKey=equipmentKey(sourceShiftKey)
const wardrobeKey=inventoryKey(sourceShiftKey)
let wardrobeRaw=load(wardrobeKey)
let wardrobe=readInventory(wardrobeRaw,load(oldWardrobeKey))
function activateWardrobe() {
  applyEquipment(progress,wardrobe?.equipped ?? {},wardrobe ? itemLevels(wardrobe) : {})
  applyMarketBoosts(progress,wardrobe?.market ?? freshMarket())
}
activateWardrobe()
const venue=mintBay?restaurants.R02:restaurants.R01
const menu=mintBay?bay.modules:stations
const foodIcon=(id:Station)=>mintBay?bay.modules[id].icon:'/donut.svg'
if(mintBay && !restoredShift) {
  progress.sound=campaign.settings.sound
  progress.tutorialSkipped=true
}
const source=restoredShift ?? previous ?? legacy
if(!isolatedKitchen && !progress.production && source!==null && load('food-empire.spec8.backup')===null) {
  try { localStorage.setItem('food-empire.spec8.backup',source) } catch { /* Continue using the compatible slot. */ }
}
const audio = createAudio(()=>progress.sound)
function slotIsCurrent() {
  if(transitioning) return false
  if(!stale && load(SAVE_KEY)===lastSaved) return true
  if(!stale) {
    stale=true
    const button=document.createElement('button')
    button.className='save-conflict buy'
    button.textContent='Сохранение обновлено в другой вкладке · Перезагрузить'
    button.addEventListener('click',()=>location.reload())
    document.body.append(button)
  }
  return false
}
function save(updateClock = true) {
  if(!slotIsCurrent()) return false
  if(updateClock) checkpoint(progress,Date.now())
  try {
    const next=JSON.stringify(progress)
    writeShift(localStorage,SAVE_KEY,next,lastSaved)
    lastSaved=next
    return true
  } catch { return false }
}
function notify(text:string) {
  const box = get('message')
  box.textContent = text
  box.classList.add('visible')
  clearTimeout(messageTimer)
  messageTimer = window.setTimeout(() => box.classList.remove('visible'),2300)
}

export function start() {
  const world = createWorld(stage,mintBay)
  if(mintBay) {
    get('game').dataset.venue='R02'
    document.querySelector('.brand h1')!.textContent=venue.name
    document.querySelector<HTMLImageElement>('.brand img')!.src=foodIcon(0)
    document.querySelector('.progress-top strong')!.textContent='Мороженое и вафли'
    stage.setAttribute('aria-label','Трёхмерная Мятная бухта')
  }
  const gems=document.createElement('span')
  gems.className='balance'
  function updateCrystals() {
    const earned=readCampaign(load(campaignKey(sourceShiftKey)))?.crystals ?? 0
    const crystals=spendableCrystals(earned,wardrobe?.market ?? freshMarket())
    gems.hidden=earned===0
    gems.textContent=`◆ ${crystals}`
    gems.setAttribute('aria-label',`Кристаллы: ${crystals}`)
  }
  updateCrystals()
  balance.after(gems)
  if(extraServiceOpen(progress)) world.openExtraCounter()

  let quantity:Quantity = 1
  let paused = false
  let mapOpen = false
  let mapLoading = false
  let time = 0
  let panel: 'stations'|'team'|'settings'|'progress'|'offline'|'finale'|'opening'|'transition'|'equipment'|'rewards'|'market' = 'stations'
  let stageWidth = stage.clientWidth, stageHeight = stage.clientHeight
  const body = get('panel-body')
  const inventoryFilters:InventoryFilters={slot:'',rarity:'',sort:'name'}
  let selectedItem=''
  let tryOn=false
  let ownerPreview:ReturnType<typeof createOwnerPreview>|undefined
  let previewResize:ResizeObserver|undefined
  let previewUnavailable=false

  function releaseOwnerPreview() {
    previewResize?.disconnect()
    previewResize=undefined
    ownerPreview?.dispose()
    ownerPreview=undefined
    previewUnavailable=false
  }
  const pins:HTMLButtonElement[] = []
  const unpacking=new Map<Station,{start:number; particles:boolean}>()
  let selected:Station|null=null
  const stationCard=document.createElement('section')
  stationCard.className='station-popover'
  stationCard.setAttribute('aria-label','Улучшение станции')
  stationCard.hidden=true
  markers.append(stationCard)

  function closeStation(focus=false) {
    if(selected===null) return
    const pin=pins[selected]
    pin.setAttribute('aria-expanded','false')
    selected=null
    stationCard.hidden=true
    if(focus) pin.focus()
    syncTutorial()
  }
  function renderStation() {
    if(selected===null) return
    const id=selected
    const level=progress.levels[id]
    const offer=quote(progress,id,quantity)
    const active=document.activeElement as HTMLElement|null
    const focusTarget=stationCard.contains(active)?active?.dataset.focus:undefined
    stationCard.innerHTML=`<header><span class="food-icon"><img src="${foodIcon(id)}" alt=""></span><div><strong>${progress.production && !mintBay?'Пончики':menu[id].title}</strong><small>${progress.production && !mintBay?'Общий уровень группы':menu[id].subtitle}</small></div>
      <span class="station-ring" style="--level:${level/levelCap(progress)*100}%" aria-label="Уровень ${level} из ${levelCap(progress)}">${level}</span>
      <button type="button" class="icon-button" data-focus="close" aria-label="Закрыть карточку">${icon('close')}</button></header>
      <div class="station-stats" data-local-details>${comparisonText(id,offer)}</div>
      ${progress.production?statMarkup(level):''}
      <p class="forecast" data-local-forecast>${forecastText(id,offer)}</p>
      <div class="quantity" aria-label="Количество уровней">${quantities.map(value=>`<button type="button" data-local-qty="${value}" data-focus="qty-${value}" aria-pressed="${quantity===value}">${value==='max'?'MAX':'×'+value}</button>`).join('')}</div>
      <button class="buy wide-buy" type="button" data-local-buy data-focus="buy" ${offer.affordable?'':'disabled'}><span data-local-label>${offerLabel(id,offer)}</span> · ${coin}<span data-local-cost>${buyLabel(id,offer)}</span></button>`
    if(focusTarget) stationCard.querySelector<HTMLButtonElement>(`[data-focus="${focusTarget}"]`)?.focus({preventScroll:true})
  }
  function showStation(id:Station) {
    if(selected===id) { closeStation(true); return }
    closeStation()
    selected=id
    pins[id].setAttribute('aria-expanded','true')
    stationCard.hidden=false
    renderStation()
    positionStation()
    syncTutorial()
  }
  stationCard.addEventListener('click',event=>{
    const button=(event.target as HTMLElement).closest('button')
    if(!button || selected===null || !slotIsCurrent()) return
    if(button.dataset.focus==='close') closeStation(true)
    if(button.dataset.localQty) {
      quantity=quantities.find(value=>String(value)===button.dataset.localQty) ?? 1
      update(true)
    }
    if(button.hasAttribute('data-local-buy')) action(selected)
  })
  document.addEventListener('keydown',event=>{ if(event.key==='Escape') closeStation(true) })
  document.addEventListener('click',event=>{
    if(!event.composedPath().includes(stationCard) && !pins.some(pin=>event.composedPath().includes(pin))) closeStation()
  })
  window.addEventListener('storage',event=>{
    if((event.key===SAVE_KEY || event.key===null) && !slotIsCurrent()) closeStation()
  })
  const teamKeys = Object.keys(team) as TeamUpgrade[]

  function screen(x:number,y:number,z:number) {
    vector.set(x,y,z).project(world.camera)
    return {x:(vector.x*.5+.5)*stageWidth,y:(.5-vector.y*.5)*stageHeight}
  }
  const transforms=new WeakMap<HTMLElement,string>()
  function transform(el:HTMLElement,value:string) {
    if(transforms.get(el)===value) return
    transforms.set(el,value)
    el.style.transform=value
  }

  function project(el:HTMLElement,x:number,y:number,z:number) {
    const point = screen(x,y,z)
    transform(el,`translate3d(${point.x.toFixed(1)}px,${point.y.toFixed(1)}px,0) translate(-50%,-100%)`)
  }
  function positionStation() {
    if(selected===null) return
    const pin=pins[selected].getBoundingClientRect()
    const width=stationCard.offsetWidth, height=stationCard.offsetHeight
    const left=Math.max(8,Math.min(innerWidth-width-8,pin.left+pin.width/2-width/2))
    const top=Math.max(8,pin.top-height-8)
    stationCard.style.transform=`translate3d(${left}px,${top}px,0)`
  }
  function flashBalance() {
    balance.classList.remove('pulse')
    void balance.offsetWidth
    balance.classList.add('pulse')
  }

  const coinPool:HTMLElement[]=[]
  const sparkPool:HTMLElement[]=[]
  function releaseEffect(node:HTMLElement,pool:HTMLElement[]) {
    node.remove()
    if(pool.length<48) pool.push(node)
  }

  function flyCoins(amount:number,x:number,z:number,tip:number,perfect:boolean) {
    const start = screen(x,DECK_Y+1.23,z)
    const target = balance.getBoundingClientRect()
    const dx = target.left+17-start.x, dy = target.top+target.height/2-start.y
    const text = document.createElement('span')
    text.className = 'cash'
    text.textContent = '+'+format(amount)+(tip>0?' · чаевые +'+format(tip):'')
    if(perfect) text.classList.add('perfect')
    text.style.left = `${start.x}px`
    text.style.top = `${start.y}px`
    effects.append(text)
    text.animate([{opacity:1,transform:'translate(-50%,0)'},{opacity:0,transform:'translate(-50%,-32px)'}],{duration:760,easing:'ease-out'}).finished.then(()=>text.remove(),()=>text.remove())
    if(motion<1) { flashBalance(); return }
    for(let i=0;i<5;i++) {
      const spark = coinPool.pop() ?? document.createElement('i')
      spark.className = 'coin coin-flight'
      spark.style.left = `${start.x}px`
      spark.style.top = `${start.y}px`
      effects.append(spark)
      const animation = spark.animate([
        {transform:'translate(-50%,-50%) scale(.62)',opacity:0},
        {transform:`translate(${(i-2)*12}px,-${27+Math.abs(i-2)*6}px) scale(1)`,opacity:1,offset:.26},
        {transform:`translate(${dx*.5+(i-2)*9}px,${dy*.54-37}px) scale(.96)`,opacity:1,offset:.65},
        {transform:`translate(${dx}px,${dy}px) scale(.55)`,opacity:.25},
      ],{delay:i*44,duration:660,easing:'cubic-bezier(.12,.54,.36,1)',fill:'both'})
      animation.finished.then(()=>{
        animation.cancel()
        releaseEffect(spark,coinPool)
        if(i===4) flashBalance()
      },()=>releaseEffect(spark,coinPool))
    }
  }

  function burst(id:Station) {
    if(motion<1) return
    const start = screen(LANE_X[id],DECK_Y+1.33,OVEN_Z)
    for(let i=0;i<12;i++) {
      const piece = sparkPool.pop() ?? document.createElement('span')
      piece.className = 'spark'
      piece.style.left = `${start.x}px`
      piece.style.top = `${start.y}px`
      piece.style.background = ['#ea86a6','#f5c254','#e1efc9','#fff0d6'][i%4]
      effects.append(piece)
      const angle = i*Math.PI/6
      const range = 39+(i%3)*16
      const endX = Math.cos(angle)*range, endY = Math.sin(angle)*range-15
      piece.animate([{opacity:1,transform:'scale(.4)'},{opacity:0,transform:`translate(${endX}px,${endY}px) rotate(${i*26}deg) scale(1.15)`}],{duration:560,easing:'ease-out'}).finished.then(()=>releaseEffect(piece,sparkPool),()=>releaseEffect(piece,sparkPool))
    }
  }

  const service = createService(world.scene,markers,progress,{
    project,
    streetEdge() {
      return world.camera.right+Math.max(.85,72*world.camera.right/Math.max(stageWidth,1))
    },
    completed(reward,x,z) {
      save()
      update()
      finishIfReady()
      flyCoins(reward.amount,x,z,reward.tip,reward.perfect)
    },
  },motion)

  service.equipOwner(wardrobe?.equipped ?? {})
  if(progress.restaurantOpened && !progress.levels[0]) service.showOwner()

  function wardrobeOrders() {
    const current=mintBay?'R02':'R01'
    return (campaign?.completed ?? []).reduce((total,record)=>{
      if(!record || record.restaurant===current || !Number.isSafeInteger(record.orders) || record.orders<0) return total
      return Math.min(Number.MAX_SAFE_INTEGER,total+record.orders)
    },progress.orders)
  }

  function refreshOwnerPreview() {
    const host=document.getElementById('inventory-preview')
    if(!host || !wardrobe) return
    const loadout=tryOn ? tentativeLoadout(wardrobe,selectedItem) : wardrobe.equipped
    try {
      if(previewUnavailable) throw new Error('preview unavailable')
      ownerPreview ??= createOwnerPreview(loadout)
      ownerPreview.update(loadout)
      host.replaceChildren(ownerPreview.canvas)
      const preview=ownerPreview
      previewResize?.disconnect()
      previewResize=new ResizeObserver(()=>preview.resize(host))
      previewResize.observe(host)
    } catch {
      releaseOwnerPreview()
      previewUnavailable=true
      host.textContent='Предпросмотр недоступен на этом устройстве'
    }
  }

  function campaignRewards(state:Inventory) {
    const activeMap=mapProgress(readCampaign(load(campaignKey(sourceShiftKey))),progress)
    const finished=restaurantCatalog.filter(restaurant=>activeMap.venue(restaurant.id).status==='COMPLETED').map(restaurant=>restaurant.id)
    return rewardOffers(state.rewards,wardrobeOrders(),finished)
  }

  function writeInventory(action:InventoryAction|'reward'|'market',id:string) {
    const current=load(wardrobeKey)
    if(current!==wardrobeRaw) {
      wardrobeRaw=current
      wardrobe=readInventory(wardrobeRaw,load(oldWardrobeKey))
      activateWardrobe()
      service.equipOwner(wardrobe?.equipped ?? {})
      if((panel==='equipment' || panel==='rewards' || panel==='market') && dialog.open) renderPanel()
      notify('Инвентарь обновлён в другой вкладке')
      return
    }
    if(!wardrobe || !slotIsCurrent()) return
    const earned=readCampaign(load(campaignKey(sourceShiftKey)))?.crystals ?? 0
    const purchase=action==='market' ? buyMarketOffer(wardrobe.market,id,earned,Date.now()) : null
    if(action==='market' && !purchase) {
      notify('Усилитель уже действует или кристаллов недостаточно')
      return
    }
    const purchaseId=`market:${purchase?.next.purchased ?? 0}`
    const received=action==='reward' ? openReward(campaignRewards(wardrobe),id,wardrobe.rewards,Math.random)
      : purchase?.offer.chest ? openReward([{id:purchaseId,title:purchase.offer.name,chest:'rare'}],purchaseId,wardrobe.rewards,Math.random) : null
    let next:Inventory|null
    if(purchase) {
      const prepared={...wardrobe,market:purchase.next}
      const item=received?.item ?? purchase.offer.item
      next=item ? grantRewardItem(prepared,item,received?.ledger ?? prepared.rewards,wardrobeOrders()) : prepared
      if(purchase.offer.chest && !received) return
    } else {
      next=action==='reward'
        ? received && grantRewardItem(wardrobe,received.item,received.ledger,wardrobeOrders())
        : changeInventory(wardrobe,id,wardrobeOrders(),action as InventoryAction)
    }
    if(!next) return
    const serialized=JSON.stringify(next)
    try { localStorage.setItem(wardrobeKey,serialized) } catch {
      notify('Не удалось сохранить инвентарь')
      return
    }
    wardrobeRaw=serialized
    wardrobe=next
    updateCrystals()
    tryOn=false
    activateWardrobe()
    service.equipOwner(next.equipped)
    if((panel==='equipment' || panel==='rewards' || panel==='market') && dialog.open) renderPanel()
    if(received && dialog.open && panel==='rewards' && motion===1) {
      get('reward-receipt').animate([
        {transform:'scale(.96)',opacity:.45},{transform:'scale(1.015)',opacity:1},{transform:'scale(1)',opacity:1},
      ],{duration:420,easing:'ease-out'})
    }
    if(purchase) notify(received ? 'Сундук открыт. Награда в инвентаре' : 'Покупка сохранена')
    void audio.chime('perk')
  }

  async function inventoryAction(action:InventoryAction|'reward'|'market',id:string) {
    if(navigator.locks) await navigator.locks.request(wardrobeKey,()=>writeInventory(action,id))
    else writeInventory(action,id)
  }

  function syncCompletedBay() {
    try { recordBayCompletion(localStorage,sourceShiftKey,progress) } catch { /* Retry from the completed shift on launch. */ }
  }

  function finishIfReady() {
    if(!nextRestaurant(progress) || progress.finaleSeen || progress.offlineNotice) return
    for(const id of stationIds) if(progress.levels[id]>0) burst(id)
    progress.finaleSeen=true
    claimRestaurantReward(progress)
    if(save() && mintBay) syncCompletedBay()
    update()
    showPanel('finale')
    void audio.chime('finish')
  }

  function celebrateStage(previous:number) {
    const current = restaurantTier(progress)
    if(current<=previous) return
    if(current<5) for(const id of stationIds) if(progress.levels[id]>0) burst(id)
    notify(`Пончиковая: этап ${current*20}%. Цена всех блюд выросла на 10%.`)
    if(current<5) void audio.chime('tier')
    finishIfReady()
  }

  const action = (id:Station) => {
    if(!slotIsCurrent() || unpacking.has(id)) return
    const opening = progress.levels[id]===0
    const oldTier = stationStats(progress.levels[id],progress,id).tier
    const oldStage = restaurantTier(progress)
    const purchased = buyStation(progress,id,quantity)
    if(!purchased) return
    if(opening) {
      world.setStation(id,true,time)
      unpacking.set(id,{start:time,particles:false})
    }
    const tier = stationStats(purchased.target,progress,id).tier
    for(const slot of stationIds) if(slot===id || (!opening && progress.production && progress.levels[slot] && (!mintBay || bay.modules[slot].group===bay.modules[id].group))) world.setTier(slot,tier,time)
    save()
    update(true)
    if(!opening) burst(id)
    if(!opening && oldTier<tier) service.setStaff(true)
    notify(opening ? `Распаковываем «${menu[id].title}»` :
      purchased.maxReward ? `${menu[id].title} · MAX · +${purchased.maxReward} монет` :
      tier>oldTier ? `${tierNames[tier]} печь · уровень ${purchased.target}` : `${menu[id].title} · уровень ${purchased.target}`)
    if(tier>oldTier || opening) void audio.chime('tier')
    celebrateStage(oldStage)
  }

  for(const id of stationIds) {
    world.setStation(id,progress.levels[id]>0)
    world.setTier(id,stationStats(progress.levels[id],progress,id).tier)
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'station-pin'
    button.dataset.station = String(id)
    button.dataset.flavor = String(id)
    button.innerHTML = `<span class="pin-icon"></span><span class="pin-name">${mintBay?['Витрина','Вафли','Линия II'][id]:menu[id].title}</span><span class="pin-cost"></span>`
    if(id===0) button.id='first-crate'
    if(id===1) button.id='vanilla-crate'
    if(id===2) button.id='blueberry-crate'
    button.setAttribute('aria-expanded','false')
    button.addEventListener('click',()=>{ if(progress.levels[id]) showStation(id); else action(id) })
    markers.append(button)
    pins.push(button)
  }

  stage.addEventListener('click',event=>{
    const id=world.stationAt(event.clientX,event.clientY)
    if(id===undefined || !progress.restaurantOpened || unpacking.has(id)) return
    event.stopPropagation()
    if(progress.levels[id]) showStation(id)
    else action(id)
  })

  function buyLabel(id:Station, offer:ReturnType<typeof quote>) {
    if(progress.levels[id]>=levelCap(progress)) return 'MAX'
    if(progress.levels[id]===0) return format(offer.cost)
    if(offer.count===0) return format(quote(progress,id,1).cost)
    return format(offer.cost)
  }
  function refreshHud() {
    const percent = Math.floor(restaurantProgress(progress)+1e-8)
    get('progress-value').textContent = percent+'%'
    const meter = get('progress-meter') as HTMLProgressElement
    meter.value = percent
    get('next-goal').textContent = goal(progress)
    get('income-rate').textContent = brief.format(Math.round(incomePerMinute(progress)))+' / мин'
  }

  function update(refreshPanel = false) {
    get('coins').textContent = progress.coins<100000 ? format(progress.coins) : brief.format(progress.coins)
    balance.title = format(progress.coins)+' монет'
    get('level-up').hidden=mintBay || !r01Transition(progress).visible
    refreshHud()
    const ending = progress.orders%10===1 && progress.orders%100!==11 ? 'заказ' : [2,3,4].includes(progress.orders%10) && ![12,13,14].includes(progress.orders%100) ? 'заказа' : 'заказов'
    get('sales').textContent = `${format(progress.orders)} ${ending}`
    for(const id of stationIds) {
      const level = progress.levels[id]
      const offer = quote(progress,id,quantity)
      const button = pins[id]
      button.disabled = unpacking.has(id) || (!level && !offer.affordable)
      const glyph = level===0?'lock':level===levelCap(progress)?'check':'up'
      button.querySelector('.pin-icon')!.innerHTML = icon(glyph)
      const shownCost = offer.count===0 ? quote(progress,id,1).cost : offer.cost
      button.querySelector('.pin-cost')!.innerHTML = level===levelCap(progress)?'MAX':!level && !shownCost?'Бесплатно':coin+(shownCost<(mintBay?1000:10000)?format(shownCost):brief.format(shownCost))
      button.setAttribute('aria-label',`${level===0?'Открыть':'Улучшить'} «${menu[id].title}» · ${buyLabel(id,offer)} монет`)
      button.classList.toggle('locked',level===0)
      button.title = level===0 && progress.orders<offer.orders ? `${progress.orders} / ${offer.orders} заказов` : button.getAttribute('aria-label')!
    }
    get('progress-tab').classList.toggle('has-offer',globalOffer(progress)?.affordable===true)
    if(selected!==null) {
      const id=selected
      if(refreshPanel) renderStation()
      else {
        const offer=quote(progress,id,quantity)
        const buy=stationCard.querySelector<HTMLButtonElement>('[data-local-buy]')!
        buy.disabled=!offer.affordable
        for(const [selector,text] of [
          ['[data-local-label]',offerLabel(id,offer)],
          ['[data-local-cost]',buyLabel(id,offer)],
          ['[data-local-forecast]',forecastText(id,offer)],
        ]) {
          const target=stationCard.querySelector(selector)!
          if(target.textContent!==text) target.textContent=text
        }
        const details=stationCard.querySelector<HTMLElement>('[data-local-details]')!
        const comparison=comparisonText(id,offer)
        if(details.dataset.comparison!==comparison) {
          details.innerHTML=comparison
          details.dataset.comparison=comparison
        }
      }
    }
    if(dialog.open) {
      if(refreshPanel || panel==='transition') renderPanel()
      else syncPanelOffers()
    }
    syncTutorial()
  }

  function syncTutorial() {
    const guide=tutorialTarget(progress)
    const panelTarget=panel==='progress' && guide==='progress-tab' ? 'buy-perk'
      : panel==='team' && guide==='team-tab' ? (progress.chefs || progress.cashiers ? 'owner-pace' : 'hire-chefs')
      : null
    for(const id of ['first-crate','vanilla-crate','blueberry-crate','stations-tab','progress-tab','team-tab','buy-perk','owner-pace','hire-chefs']) {
      const button=document.getElementById(id) as HTMLButtonElement|null
      if(button) button.classList.toggle('tutorial-target',!button.disabled && (dialog.open ? id===panelTarget : id===guide && selected===null))
    }
    const local=stationCard.querySelector<HTMLButtonElement>('[data-local-buy]')
    local?.classList.toggle('tutorial-target',selected===0 && guide==='first-crate' && !local.disabled)
  }

  function offerLabel(id:Station, offer:ReturnType<typeof quote>) {
    const level = progress.levels[id]
    return level===0?'Открыть':level===levelCap(progress)?'Максимум':offer.count>1?`+${offer.count} ур.`:'Улучшить'
  }

  function syncPanelOffers() {
    if(panel==='stations') for(const id of stationIds) {
      const offer = quote(progress,id,quantity)
      const button = get('buy-'+id) as HTMLButtonElement
      const label = button.querySelector('span')
      const cost = button.querySelector('.offer-cost')
      if(label) label.textContent = offerLabel(id,offer)
      if(cost) cost.textContent = buyLabel(id,offer)
      button.disabled = unpacking.has(id) || !offer.affordable
      const forecast = get('forecast-'+id)
      if(forecast) forecast.textContent = forecastText(id,offer)
      const details=get('station-comparison-'+id)
      if(details) details.innerHTML=comparisonText(id,offer)
      const gate = document.getElementById('gate-'+id)
      if(gate) gate.textContent = unlockText(offer)
    }
    if(panel==='team') for(const key of teamKeys) {
      const {affordable}=teamOffer(progress,key)
      const button = get('hire-'+key) as HTMLButtonElement
      button.disabled = !affordable
      get('level-'+key).textContent = teamLevel(key)
    }
    if(panel==='team') for(const key of Object.keys(ownerUpgrades) as OwnerUpgrade[]) {
      const button=get('owner-'+key) as HTMLButtonElement
      button.disabled=!ownerOffer(progress,key).affordable
    }
    if(panel==='progress') {
      const offer = globalOffer(progress)
      const button = document.getElementById('buy-perk') as HTMLButtonElement|null
      if(button && offer) button.disabled = progress.coins<offer.cost || progress.levels.filter(Boolean).length<offer.stations
    }
  }

  function unlockText(offer:ReturnType<typeof quote>) {
    return offer.requiresPrevious ? (mintBay?'Сначала откройте вафельницу':'Сначала откройте ваниль') : `Заказы: ${Math.min(progress.orders,offer.orders)} / ${offer.orders}`
  }
  function forecastText(id:Station, offer:ReturnType<typeof quote>) {
    const current = stationProjection(progress,id)
    if(progress.levels[id]===levelCap(progress)) return `Оценка: ${money(current)} монет/мин`
    const target = offer.target
    return `Оценка: ${money(current)} → ${money(stationProjection(progress,id,target))} монет/мин`
  }

  function teamLevel(key:TeamUpgrade) {
    const item = team[key]
    const {orders,ready}=teamOffer(progress,key)
    const count = `${progress[key]} / ${item.costs.length}`
    return !ready ? (mintBay?'Откройте вафельницу и вторую стойку':'Откройте ваниль и расширьте очередь') : progress.orders<orders ? `${count} · ${progress.orders}/${orders} заказов` : count
  }

  const states:Record<WorkPhase,string> = {
    pickup:'Забирает следующую порцию',
    waiting:'Ожидание заказа',taking:'Приём заказа','to-oven':'К печи',cook:'Приготовление',carry:'Перенос',handoff:'Выдача',
  }

  function syncDiagnostics() {
    if(!dialog.open || panel!=='stations') return
    for(const id of stationIds) {
      const row=document.getElementById('station-flow-'+id)
      if(!row || !progress.levels[id]) continue
      const status=service.status(id)
      const busy=status.phase==='cook'?'Занята печь':status.phase==='carry'||status.phase==='to-oven'?'Занят проход':
        status.phase==='taking'||status.phase==='handoff'?'Занята касса':status.crossing?'Освобождается выход':status.queue?'Очередь подходит':'Ожидание гостей'
      const recovery=status.recoveries?` · восстановлений: ${status.recoveries}`:''
      const line=`${states[status.phase]} · ${status.queue} в очереди · ${status.perMinute} заказов за 60 с · ${busy}${recovery}`
      if(row.textContent!==line) {
        row.textContent=line
        row.title=line
      }
    }
  }

  const statNumber = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2})
  function comparisonText(id:Station, offer:ReturnType<typeof quote>) {
    const level=progress.levels[id]
    const target=offer.target
    const preview: ReturnType<typeof readProgress>={...progress,levels:[...progress.levels]}
    preview.levels[id]=target
    if(progress.production) for(const slot of stationIds) if(preview.levels[slot] && (!mintBay || (id===1)===(slot===1))) preview.levels[slot]=target
    copyEquipment(progress,preview)
    copyMarketBoosts(progress,preview)
    const pair = (current:string,after:string) => current===after?after:`${current} → ${after}`
    const seconds = (state:typeof progress, value:number) =>
      value ? statNumber.format(preparationTime(state,value,staffForStation(state,id,'chefs'),1,id)) : '—'
    const price = (state:typeof progress, value:number) => value ? money(unitPrice(state,value,id)) : '—'
    const current=stationProjection(progress,id)
    const future=stationProjection(progress,id,target)
    const gain=future-current
    const payback=offer.count>0 && gain>0 ? `Окупаемость ≈ ${statNumber.format(offer.cost/gain)} мин` : ''
    return `<span><b>${pair(level?String(level):'—',String(target))}</b> ур.</span>
      <span>${coin}<b>${pair(price(progress,level),price(preview,target))}</b> за шт.</span>
      <span><b>${pair(seconds(progress,level),seconds(preview,target))}</b> с / шт.</span>
      ${payback ? `<span class="payback">${payback}</span>` : ''}`
  }

  function statMarkup(level:number) {
    const milestones=mintBay?bay.milestones:progress.production?GROUP_MILESTONES:MILESTONES
    const next = milestones.find(milestone=>milestone>level)
    const odds = portionOdds(progress,level)
    const order = odds.three>0?'1–3':odds.two>0?'1–2':'1'
    return `<div class="checkpoints" aria-label="Контрольные уровни станции">${milestones.map(m=>`<span class="${level>=m?'hit':''} ${next===m?'next':''}">${m}</span>`).join('')}<span>${order} порц.</span></div>`
  }

  function renderPanel() {
    const focused = document.activeElement as HTMLElement | null
    const actionId = focused?.id
    const focusTarget = focused && body.contains(focused)
    get('close').hidden=panel==='opening'
    if(panel==='opening') {
      get('panel-title').textContent=venue.name
      get('panel-description').textContent='Первая смена'
      body.innerHTML=`<img class="opening-thumbnail" src="${venue.thumbnail}" alt=""><button class="buy wide-buy" id="open-restaurant">OPEN</button>${mintBay?'':'<button class="setting-row" id="open-without-guide">Открыть без подсказок</button>'}`
    } else if (panel==='stations') {
      get('panel-title').textContent = 'Станции'
      get('panel-description').textContent = 'Оценка выручки до и после улучшения'
      body.innerHTML = `<div class="quantity" aria-label="Количество уровней за покупку">${quantities.map(value=>`<button id="qty-${value}" data-qty="${value}" aria-pressed="${quantity===value}">${value==='max'?'MAX':'×'+value}</button>`).join('')}</div>
        <div class="card-list">${stationIds.map(id=>{
          const level = progress.levels[id]
          const offer = quote(progress,id,quantity)
          const stats = level>0 ? statMarkup(level) : `<div class="locked-copy" id="gate-${id}">${unlockText(offer)}</div>`
          const label = offerLabel(id,offer)
          return `<article class="card station-card" data-flavor="${id}" data-recipe="${mintBay?bay.modules[id].recipe:recipes[id].id}">
            <span class="food-icon"><img src="${foodIcon(id)}" alt=""></span>
            <div class="card-main"><strong>${menu[id].title}</strong><small>${level>0?`Уровень <b id="level-${id}">${level}</b> / ${levelCap(progress)} · ${tierNames[stationStats(level,progress,id).tier]}`:menu[id].subtitle}</small><small>${level>0?menu[id].subtitle:''}</small><div class="station-stats" id="station-comparison-${id}">${comparisonText(id,offer)}</div>${stats}<p id="forecast-${id}" class="forecast">${forecastText(id,offer)}</p><p id="station-flow-${id}" class="station-flow"></p></div>
            <button id="buy-${id}" data-buy="${id}" class="buy" ${offer.affordable && !unpacking.has(id)?'':'disabled'}><span>${label}</span>${level===levelCap(progress)?icon('check'):`<span>${coin}<b class="offer-cost">${buyLabel(id,offer)}</b></span>`}</button></article>`
        }).join('')}</div>`
      syncDiagnostics()
    } else if (panel==='market') {
      get('panel-title').textContent = 'Магазин'
      const earned=readCampaign(load(campaignKey(sourceShiftKey)))?.crystals ?? 0
      get('panel-description').textContent = wardrobe ? `Кристаллы · ${spendableCrystals(earned,wardrobe.market)}` : 'Сохранение магазина недоступно'
      body.innerHTML=wardrobe ? marketMarkup(wardrobe.market,earned,Date.now()) : ''
    } else if (panel==='rewards') {
      get('panel-title').textContent = 'Награды'
      get('panel-description').textContent = wardrobe ? 'Ежедневный подарок обновляется в полночь UTC' : 'Сохранение наград недоступно'
      body.innerHTML=wardrobe ? rewardMarkup(wardrobe,campaignRewards(wardrobe),wardrobeOrders()) : ''
    } else if (panel==='equipment') {
      get('panel-title').textContent = 'Инвентарь'
      const orders=wardrobeOrders()
      get('panel-description').textContent = wardrobe ? `Заказы кампании · ${format(orders)} · смена на паузе` : 'Сохранение инвентаря недоступно'
      body.innerHTML=wardrobe ? inventoryMarkup(wardrobe,orders,inventoryFilters,selectedItem,tryOn) : ''
      const bonuses=document.getElementById('inventory-bonuses')
      if(bonuses) {
        const active=equipmentBonuses(progress)
        const effects=(Object.keys(active) as (keyof typeof active)[]).filter(key=>active[key]>0)
        bonuses.textContent=effects.length ? effects.map(key=>
          key==='capacity' ? `${bonusLabels[key]} +${active[key]}` :
            `${bonusLabels[key]} +${statNumber.format(active[key]*100)}%`,
        ).join(' · ') : 'Бонусы комплекта отсутствуют'
      }
      refreshOwnerPreview()
    } else if (panel==='team') {
      get('panel-title').textContent = 'Команда'
      get('panel-description').textContent = 'Нанимайте сотрудников и приглашайте гостей'
      const icons = {chefs:'chef',cashiers:'cashier',traffic:'traffic',walking:'traffic',prep:'oven'} as const
      body.innerHTML = `<button id="open-equipment" class="setting-row">${icon('star')} Экипировка владельца</button><div class="card-list team-list">${teamKeys.map(key=>{
        const item = team[key]
        const {cost,affordable}=teamOffer(progress,key)
        return `<article class="card team-card"><span class="tab-icon ${key==='chefs'?'green':key==='cashiers'?'pink':'gold'}">${icon(icons[key])}</span>
          <div class="card-main"><strong>${item.title}</strong><small>${item.detail}</small><div class="team-level" id="level-${key}">${teamLevel(key)}</div></div>
          <button id="hire-${key}" data-hire="${key}" class="buy" ${affordable?'':'disabled'}>${cost===undefined?'Готово':coin+format(cost)}</button></article>`
      }).join('')}</div><h3>Владелец</h3><div class="card-list team-list">${(Object.keys(ownerUpgrades) as OwnerUpgrade[]).map(key=>{
        const item=ownerUpgrades[key]
        const offer=ownerOffer(progress,key)
        const effect = key==='carry' && progress.production
          ? `Поднос: ${ownerTrayCapacity(progress)} из 3 порций за рейс${offer.cost===undefined?'':' · +1 за покупку'}`
          : item.effect
        return `<article class="card team-card"><span class="tab-icon gold">${icon('star')}</span>
          <div class="card-main"><strong>${mintBay && key==='value'?'Фирменная вафля':item.title}</strong><small>${mintBay && key==='value'?'+15% к цене рожка за уровень':effect}</small><div class="team-level">Уровень ${offer.level}/${item.costs.length}${progress.orders<offer.orders?` · ${offer.orders} заказов`:''}</div></div>
          <button data-owner="${key}" id="owner-${key}" class="buy" ${offer.affordable?'':'disabled'}>${offer.cost===undefined?'Готово':coin+format(offer.cost)}</button></article>`
      }).join('')}</div>`
    } else if (panel==='progress') {
      get('panel-title').textContent = 'Развитие'
      get('panel-description').textContent = 'Станции и улучшения определяют прогресс заведения'
      body.innerHTML = perkMarkup(progress,coin)+'<button id="open-rewards" class="setting-row">Подарки и сундуки</button><button id="open-market" class="setting-row">Магазин</button><button id="open-campaign" class="setting-row">Карта мира</button>'
    } else if (panel==='transition') {
      const offer=r01Transition(progress)
      get('panel-title').textContent='LEVEL UP'
      get('panel-description').textContent=`Сладкий причал · ${Math.floor(offer.percent)}% завершено`
      body.innerHTML=`<div class="campaign-venues">${Object.values(restaurants).map(venue=>`<figure><img src="${venue.thumbnail}" alt=""><figcaption>${venue.name}</figcaption></figure>`).join('')}</div>
        <ul class="campaign-checks">${offer.checks.map(check=>`<li>${check.met?'✓':'○'} ${check.label}</li>`).join('')}</ul>
        <p>Переход · ${offer.fee} монет. Награда · ${offer.reward} монет и ${offer.crystals} кристаллов.</p>
        <button id="confirm-transition" class="buy wide-buy" ${offer.ready?'':'disabled'}>Перейти в Мятную бухту</button>`
    } else if (panel==='offline') {
      get('panel-title').textContent = 'С возвращением'
      get('panel-description').textContent = 'Доход рассчитан по выручке перед уходом'
      body.innerHTML = offlineMarkup(progress,coin)
    } else if (panel==='finale') {
      get('panel-title').textContent = mintBay?'Мятная бухта завершена':'Пончиковая завершена'
      get('panel-description').textContent = 'Все цели смены выполнены'
      body.innerHTML = finaleMarkup(progress)
    } else {
      get('panel-title').textContent = 'Настройки'
      get('panel-description').textContent = 'Прогресс сохраняется в этом браузере'
      body.innerHTML = `<button id="pause" class="setting-row">${icon(paused?'play':'pause')} ${paused?'Продолжить игру':'Поставить на паузу'}</button>
        <button id="sound" class="setting-row" aria-pressed="${progress.sound}">${icon('star')} Звук: ${progress.sound?'включён':'выключен'}</button>
         ${progress.journey && !progress.tutorialSkipped?'<button id="skip-guide" class="setting-row">Отключить подсказки</button>':''}<p class="save-state">${icon('check')} ${save()?'Прогресс сохранён':'Хранилище недоступно'}</p>`
    }
    if(focusTarget && actionId) {
      const replacement = document.getElementById(actionId) as HTMLButtonElement | null
      if(replacement && !replacement.disabled) replacement.focus({preventScroll:true})
    }
  }

  function showPanel(next:typeof panel) {
    closeStation()
    if(panel==='equipment' && next!==panel) releaseOwnerPreview()
    panel = next
    renderPanel()
    dialog.scrollTop = 0
    if(!dialog.open) {
      dialog.showModal()
      get('panel-title').focus({preventScroll:true})
    }
    syncTutorial()
  }
  get('settings').innerHTML = icon('settings')
  get('zoom').innerHTML = icon('zoom')
  get('close').innerHTML = icon('close')
  get('stations-tab').querySelector('.tab-icon')!.innerHTML = icon('oven')
  get('team-tab').querySelector('.tab-icon')!.innerHTML = icon('staff')
  get('stations-tab').addEventListener('click',()=>showPanel('stations'))
  get('team-tab').addEventListener('click',()=>showPanel('team'))
  get('progress-tab').querySelector('.tab-icon')!.innerHTML = icon('star')
  get('progress-tab').addEventListener('click',()=>showPanel('progress'))
  get('progress-hud').addEventListener('click',()=>showPanel('progress'))
  get('settings').addEventListener('click',()=>showPanel('settings'))
  get('close').addEventListener('click',()=>dialog.close())
  dialog.addEventListener('close',()=>{
    releaseOwnerPreview()
    syncTutorial()
    if(panel==='offline') {
      progress.offlineNotice=null
      save()
      finishIfReady()
    }
  })
  get('level-up').addEventListener('click',()=>showPanel('transition'))
  dialog.addEventListener('cancel',event=>{if(panel==='opening') event.preventDefault()})
  dialog.addEventListener('click',event=>{ if(event.target===dialog && panel!=='opening') dialog.close() })
  get('zoom').addEventListener('click',()=>{
    const zoomed = world.toggleZoom()
    get('zoom').setAttribute('aria-pressed',String(zoomed))
    get('zoom').setAttribute('aria-label',zoomed?'Отдалить камеру':'Приблизить камеру')
  })
  body.addEventListener('change',event=>{
    if(panel!=='equipment' || !(event.target instanceof HTMLSelectElement)) return
    const key=event.target.id.slice('inventory-'.length)
    if(key!=='slot' && key!=='rarity' && key!=='sort') return
    inventoryFilters[key]=event.target.value
    renderPanel()
  })
  body.addEventListener('click',event=>{
    const button = (event.target as HTMLElement).closest('button')
    if(!button || !slotIsCurrent()) return
    if(button.id==='open-restaurant' || button.id==='open-without-guide') {
      if(progress.restaurantOpened) return
      progress.restaurantOpened=true
      get('status').textContent='Открыто'
      progress.tutorialSkipped=mintBay || button.id==='open-without-guide'
      service.showOwner()
      save()
      dialog.close()
      update()
      for(const id of stationIds) burst(id)
      void audio.chime('tier')
      return
    }
    if(button.id==='confirm-transition' && !mintBay && r01Transition(progress).ready) {
      if(!save() || !lastSaved) return
      try {
        if(!transitionR01(localStorage,sourceShiftKey,lastSaved)) return
      } catch {
        if(!readCampaign(load(campaignKey(sourceShiftKey)))?.unlocked.includes('R02')) {
          notify('Не удалось сохранить переход. Попробуйте снова.')
          return
        }
      }
      transitioning=true
      paused=true
      button.disabled=true
      for(const id of stationIds) burst(id)
      void audio.chime('finish')
      document.getElementById('game')!.classList.add('venue-leaving')
      window.setTimeout(()=>location.reload(),560)
      return
    }
    if(button.id==='open-market') showPanel('market')
    if(button.dataset.market) {
      void inventoryAction('market',button.dataset.market).catch(()=>notify('Не удалось сохранить покупку'))
    }
    if(button.id==='open-rewards') showPanel('rewards')
    if(button.dataset.reward) {
      void inventoryAction('reward',button.dataset.reward).catch(()=>notify('Не удалось получить награду'))
    }
    if(button.id==='open-equipment') showPanel('equipment')
    if(button.dataset.item) {
      selectedItem=button.dataset.item
      tryOn=false
      renderPanel()
      get('inventory-try').focus({preventScroll:true})
      get('inventory-try').scrollIntoView({block:'nearest'})
    }
    if(button.dataset.inventoryAction) {
      void inventoryAction(button.dataset.inventoryAction as InventoryAction,selectedItem)
        .catch(()=>notify('Не удалось изменить инвентарь'))
    }
    if(button.id==='inventory-try') {
      tryOn=!tryOn
      button.setAttribute('aria-pressed',String(tryOn))
      refreshOwnerPreview()
      get('inventory-preview').scrollIntoView({block:'nearest'})
    }
    if(button.id==='rotate-owner-left') ownerPreview?.rotate(-Math.PI/8)
    if(button.id==='rotate-owner-right') ownerPreview?.rotate(Math.PI/8)
    if(button.id==='open-campaign') void showWorldMap()
    if(button.id==='skip-guide') {
      progress.tutorialSkipped=true
      save()
      update(true)
    }
    if(button.dataset.owner && buyOwner(progress,button.dataset.owner as OwnerUpgrade)) {
      save()
      update(true)
      void audio.chime('perk')
    }
    if(button.dataset.qty) {
      quantity = quantities.find(value=>String(value)===button.dataset.qty) ?? 1
      update(true)
    }
    if(button.dataset.buy!==undefined) action(Number(button.dataset.buy) as Station)
    if(button.dataset.hire) {
      const key = button.dataset.hire as TeamUpgrade
      if(buyTeam(progress,key)) {
        service.setStaff(true)
        world.invalidate()
        save()
        update(true)
        notify({chefs:'Повар нанят',cashiers:'Кассир нанят',traffic:'Поток гостей вырос',walking:'Работники идут быстрее',prep:'Печи готовят быстрее'}[key])
      }
    }
    if(button.id==='buy-perk') {
      const oldStage=restaurantTier(progress)
      const perk=buyGlobal(progress)
      if(perk) {
        if(extraServiceOpen(progress)) world.openExtraCounter()
        service.setStaff(true)
        world.invalidate()
        save()
        update(true)
        notify(perk.title)
        void audio.chime('perk')
        celebrateStage(oldStage)
      }
    }
    if(button.id==='accept-offline') {
      progress.offlineNotice=null
      save()
      dialog.close()
    }
    if(button.id==='end-finale') dialog.close()
    if(button.id==='open-finale') showPanel('finale')
    if(button.id==='sound') {
      progress.sound=!progress.sound
      if(progress.sound) void audio.chime('perk')
      save()
      update(true)
    }
    if(button.id==='pause') {
      paused = !paused
      get('status').textContent = paused?'Пауза':'Открыто'
      get('status').classList.toggle('paused',paused)
      update(true)
    }
  })
  const display = () => {
    stageWidth = stage.clientWidth
    stageHeight = stage.clientHeight
    const dockTop=document.querySelector('.dock')!.getBoundingClientRect().top
    service.project()
    for(const id of stationIds) {
      const point=screen(LANE_X[id],DECK_Y+.33,OVEN_Z-1.10)
      transform(pins[id],`translate3d(${point.x.toFixed(1)}px,${Math.min(point.y,dockTop-5).toFixed(1)}px,0) translate(-50%,-100%)`)
      const status=service.productionAt(id) ?? service.status(id)
      world.setProduction(id,status.phase,status.progress,status.portionCount)
    }
    positionStation()
    world.render(time,motion)
  }
  let previous = performance.now()
  let lastHudAt = -1
  let lastSaveAt = progress.active
  async function showWorldMap() {
    if(mapLoading || mapOpen || transitioning || !slotIsCurrent()) return
    mapLoading=true
    try {
      const {openWorldMap}=await import('./world-map.ts')
      const wasPanelOpen=dialog.open
      if(wasPanelOpen && panel!=='progress') return
      if(wasPanelOpen) dialog.close()
      mapOpen=true
      save()
      const profile=readCampaign(load(campaignKey(sourceShiftKey)))
      const visible=profile ? {...profile,crystals:spendableCrystals(profile.crystals,wardrobe?.market ?? freshMarket())} : null
      openWorldMap(mapProgress(visible,progress),transition=>{
        previous=performance.now()
        mapOpen=false
        save()
        if(transition) showPanel('transition')
        else get('world-map-button').focus({preventScroll:true})
      })
    } catch (error) {
      mapOpen=false
      console.error(error)
      notify('Не удалось открыть карту. Попробуйте снова.')
    } finally { mapLoading=false }
  }
  get('world-map-button').addEventListener('click',()=>void showWorldMap())
  document.addEventListener('visibilitychange',()=>{
    previous = performance.now()
    if(!slotIsCurrent()) return
    if(document.hidden || mapOpen) save()
    else {
      grantOffline(progress,Date.now())
      save(false)
      update()
      if(progress.offlineNotice) showPanel('offline')
    }
  })
  window.addEventListener('pagehide',()=>save(mapOpen || !document.hidden))
  if(profiling) enableProfile(()=>({orders:progress.orders,active:progress.active,
    phases:stationIds.map(id=>(service.productionAt(id) ?? service.status(id)).phase),
    guests:service.guestTraffic(),cameraRight:world.camera.right,operatorSales:service.operatorSales(),positions:service.servicePositions()}))
  function frame(now:number) {
    const start=profiling?performance.now():0
    let hud=false
    if(document.documentElement.dataset.boot==='error') return
    let elapsed = Math.max(0,Math.min(1,(now-previous)/1000))
    previous = now
    if(mapOpen || (dialog.open && (panel==='equipment' || panel==='rewards' || panel==='market'))) {
      requestAnimationFrame(frame)
      return
    }
    if(!stale && !paused && !document.hidden && progress.restaurantOpened) {
      while(elapsed>0) {
        const dt = Math.min(elapsed,.084)
        elapsed -= dt
        time += dt
        progress.active += dt
        for(const [id,reveal] of unpacking) {
          const elapsed=time-reveal.start
          if(!reveal.particles && elapsed>=.32) {
            reveal.particles=true
            burst(id)
          }
          if(elapsed>=1.12) {
            unpacking.delete(id)
            service.open(id,true)
            update()
            notify(`Открыта станция «${menu[id].title}»`)
          }
        }
        service.tick(dt)
      }
    }
    const simulation=profiling?performance.now()-start:0
    if(Math.floor(progress.active)!==lastHudAt) {
      hud=true
      lastHudAt=Math.floor(progress.active)
      refreshHud()
      syncDiagnostics()
    }
    if(progress.active-lastSaveAt>=4) {
      lastSaveAt=progress.active
      save()
    }
    const renderStart=profiling?performance.now():0
    display()
    if(profiling) profileFrame(now,simulation,performance.now()-renderStart,hud)
    requestAnimationFrame(frame)
  }
  display()
  world.assertReady()
  grantOffline(progress,Date.now())
  save(false)
  if(mintBay) syncCompletedBay()
  update()
  if(!progress.restaurantOpened) {
    get('status').textContent='Закрыто'
    showPanel('opening')
  }
  else if(progress.offlineNotice) showPanel('offline')
  else finishIfReady()
  requestAnimationFrame(frame)
  return world.canvas
}
