import { boostMultiplier } from './market.ts'
import { equipmentBonuses, equipmentOrderValue } from './equipment.ts'
import { bay } from './bay.ts'
export const SAVE_KEY = 'food-empire.v3'
export const PREVIOUS_KEY = 'food-empire.v2'
export const LEGACY_KEY = 'food-empire.v1'
export const MAX_LEVEL = 100
export const GROUP_MAX_LEVEL = 25
export const GROUP_MILESTONES = [8, 16, 25] as const
export const levelCap = (state:Progress) => state.restaurant==='R02' ? bay.maxLevel : state.production==='shared-v1' ? GROUP_MAX_LEVEL : MAX_LEVEL
export const perkCap = (state:Progress) => state.restaurant==='R02' ? bay.perks.length : state.production==='shared-v1' ? 4 : MAX_GLOBAL
export const STATION_MAX_REWARD = 120
export const MILESTONES = [10, 25, 50, 75, 100] as const
export const RESTAURANT_MILESTONES = [20, 40, 60, 80, 100] as const
export const OFFLINE_LIMIT = 4*60*60
export const OFFLINE_MIN = 10
export const stations = [
  { title: 'Классика', subtitle: 'Клубничная глазурь', color: 0xf18aab, unlock: 0, orders: 0 },
  { title: 'Ваниль', subtitle: 'Ванильная глазурь', color: 0xefbd5e, unlock: 45, orders: 17 },
  { title: 'Черника', subtitle: 'Черничная глазурь', color: 0xa999df, unlock: 255, orders: 52 },
] as const
export type Station = 0 | 1 | 2
export const quantities = [1,5,10,25,'max'] as const
export type Quantity = typeof quantities[number]
export type TeamUpgrade = 'chefs' | 'cashiers' | 'traffic' | 'walking' | 'prep'
export type IncomeEvent = [time: number, earned: number, nominal?: number]
export type OfflineNotice = { coins: number; seconds: number }
export const ownerUpgrades = {
  pace: { title: 'Скорость владельца', effect: '+20% к скорости ходьбы', costs: [12, 72, 280] },
  bake: { title: 'Мастерство выпечки', effect: '+22% к скорости выпечки', costs: [18, 85, 320] },
  carry: { title: 'Большой поднос', effect: 'Позволяет взять заказ ещё на одну порцию', costs: [25, 115] },
  value: { title: 'Фирменная глазурь', effect: '+15% к цене «Классики» за уровень', costs: [30, 125, 480] },
  serve: { title: 'Быстрая выдача', effect: '+20% к скорости обслуживания', costs: [22, 105, 400] },
  output: { title: 'Подготовка партии', effect: 'Сокращает время выпечки дополнительных порций владельцем', costs: [40, 160, 600] },
} as const
export type OwnerUpgrade = keyof typeof ownerUpgrades
export type Progress = {
  restaurant?:'R02'; production?: 'shared-v1'; journey: boolean; restaurantOpened: boolean; tutorialSkipped: boolean; owner: Record<OwnerUpgrade,number>; rewardClaimed: boolean
  coins: number; sold: number; orders: number; levels: [number, number, number]
  global: number; active: number; lifetime: number; tips: number; offline: number
  income: IncomeEvent[]; lastSeen: number; nextTicket: number; paid: [number, number, number]; extraPaid: number
  offlineNotice: OfflineNotice | null; finaleSeen: boolean; sound: boolean
} & Record<TeamUpgrade, number>

export const team = {
  chefs: { title: 'Нанять повара', detail: 'Готовит вместе с основным поваром', costs: [52,220,900], orders: 9 },
  cashiers: { title: 'Нанять кассира', detail: 'Ускоряет приём и выдачу заказа', costs: [52,250,1000], orders: 9 },
  traffic: { title: 'Привлечь гостей', detail: 'Посетители приходят чаще', costs: [26,107,420,1550], orders: 0 },
  walking: { title: 'Быстрые шаги', detail: 'Работники идут на 12% быстрее за уровень', costs: [32,135,500,1650], orders: 0 },
  prep: { title: 'Навык выпечки', detail: 'Повар готовит на 15% быстрее за уровень', costs: [32,128,480,1600], orders: 0 },
}
export const stationIds = [0, 1, 2] as const
export const MAX_GLOBAL = 30
const upgradeKeys = ['profit','cook','walk','traffic','chef','portion','instant','perfect','cashier','tip'] as const
export type Perk = typeof upgradeKeys[number]
const perkTitle:Record<Perk,string> = {
  profit:'Двойная выручка',cook:'Горячие печи',walk:'Лёгкие шаги',traffic:'Сарафанное радио',
  chef:'Повар в команду',portion:'Большой заказ',instant:'Быстрая партия',perfect:'Идеальная глазурь',
  cashier:'Кассир в команду',tip:'Щедрые гости',
}
export const perkDetail:Record<Perk,string> = {
  profit:'Цена всех пончиков ×2',cook:'Скорость приготовления ×1,22',
  walk:'Скорость ходьбы сотрудников ×1,16',traffic:'Интервал между гостями ×0,82',
  chef:'Один дополнительный повар на смене',portion:'Шанс заказать больше порций +18 п. п.',
  instant:'Шанс мгновенного приготовления +12 п. п.',perfect:'Шанс блюда с двойной оплатой +13 п. п.',
  cashier:'Один дополнительный кассир на смене',tip:'Оплата быстрых заказов растёт на 18 п. п.',
}

export const globalUpgrades = Array.from({length:MAX_GLOBAL},(_,i) => {
  const perk = upgradeKeys[i%10]
  const chapter = 1+Math.floor(i/10)
  return {
    perk, title: `${perkTitle[perk]} ${['I','II','III'][chapter-1]}`,
    detail: perkDetail[perk], cost: Math.round(68*Math.pow(1+i*.32,2.60)),
    stations: i<4?1:i<14?2:3,
  }
})

export function buffs(level: number) {
  const count = (index:number) => Math.max(0,Math.ceil((level-index)/10))
  return {
    profit: Math.pow(2,count(0)), cook:Math.pow(1.22,count(1)), walk:Math.pow(1.16,count(2)),
    traffic:Math.pow(.82,count(3)), chefs:count(4), portions:count(5)*.18,
    instant:count(6)*.12, perfect:count(7)*.13, cashiers:count(8), tip:.20+count(9)*.18,
  }
}
function parse(raw: string | null) {
  try {
    const value = JSON.parse(raw ?? 'null')
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string,unknown> : null
  } catch { return null }
}
function num(value:unknown, min=0, max=Number.MAX_SAFE_INTEGER) {
  return typeof value==='number' && Number.isFinite(value) ? Math.min(max,Math.max(min,value)) : min
}
const integer = (value:unknown,min=0,max=Number.MAX_SAFE_INTEGER) => Math.floor(num(value,min,max))
const safeAdd = (amount:number, add:number) => Math.min(Number.MAX_SAFE_INTEGER,amount+add)

export function readProgress(current:string|null, previous:string|null=null, legacy:string|null=null, freshShared=false,restaurant?:'R02'):Progress {
  const v3 = parse(current)
  const v2 = parse(previous)
  const v1 = parse(legacy)
  const saved = Array.isArray(v3?.levels) ? v3 : Array.isArray(v2?.levels) ? v2 : null
  const source = saved ?? v1
  const sold = integer(source?.sold)
  const orders = saved ? integer(saved.orders,0,sold) : sold
  const oldLevel = 1+integer(v1?.oven,0,3)
  const oldStations = integer(v1?.station,0,2)
  const levels = saved?.levels as unknown[] | undefined
  const active = num(saved?.active)
  const income = Array.isArray(saved?.income) ? saved.income.flatMap((event:unknown):IncomeEvent[] => {
    if(!Array.isArray(event) || (event.length!==2 && event.length!==3)) return []
    const time = num(event[0]), coins = integer(event[1])
    if(time<active-60 || time>active || coins<=0) return []
    const nominal=event.length===3 ? integer(event[2],0,coins) : coins
    return nominal===coins ? [[time,coins]] : [[time,coins,nominal]]
  }).slice(-300) : []
  const paid = Array.isArray(saved?.paid) ? saved.paid.map(n=>integer(n)) : []
  const notice = saved?.offlineNotice as Partial<OfflineNotice>|null
  const shared=saved?.production==='shared-v1' || (!current && !previous && !legacy && freshShared)
  const groupLevel=integer(levels?.[0],0,GROUP_MAX_LEVEL)
  const bayLevels=levels?.map(level=>integer(level,0,bay.maxLevel)) ?? [0,0,0]
  return {
    ...(restaurant?{restaurant}:{}),
    ...(shared || restaurant?{production:'shared-v1' as const}:{}),
    journey: !source || saved?.journey===true,
    restaurantOpened: !!source && saved?.restaurantOpened!==false,
    tutorialSkipped: !!source && (saved?.tutorialSkipped===true || saved?.restaurantOpened===undefined),
    owner: Object.fromEntries((Object.keys(ownerUpgrades) as OwnerUpgrade[]).map(key=>[
      key,integer((saved?.owner as Partial<Progress['owner']>|undefined)?.[key],0,ownerUpgrades[key].costs.length),
    ])) as Progress['owner'],
    rewardClaimed: saved?.rewardClaimed===true,
    coins:source ? integer(source.coins) : restaurant ? bay.startingCoins : 5,sold,orders,
    levels:restaurant?[bayLevels[0]??0,bayLevels[1]??0,bayLevels[2] ? bayLevels[0] : 0]:shared?[groupLevel,levels?.[1]?groupLevel:0,levels?.[2]?groupLevel:0]:levels?[integer(levels[0],typeof saved?.restaurantOpened==='boolean'?0:1,100),integer(levels[1],0,100),integer(levels[2],0,100)]:[source?oldLevel:0,oldStations>0?oldLevel:0,oldStations>1?oldLevel:0],
    chefs:integer(saved?.chefs,0,3),cashiers:integer(saved?.cashiers ?? v1?.staff,0,3),traffic:integer(saved?.traffic,0,4),
    walking:integer(saved?.walking,0,4),prep:integer(saved?.prep,0,4),
    global:integer(saved?.global,0,restaurant?bay.perks.length:MAX_GLOBAL),
    active,lifetime:integer(saved?.lifetime),tips:integer(saved?.tips),offline:integer(saved?.offline),income,
    lastSeen:integer(saved?.lastSeen),nextTicket:Math.max(1,integer(saved?.nextTicket),...paid.map(id=>id+1),integer(saved?.extraPaid)+1),extraPaid:integer(saved?.extraPaid),
    paid:[paid[0]??0,paid[1]??0,paid[2]??0],
    offlineNotice:notice && integer(notice.coins)>0 ? { coins:integer(notice.coins),seconds:integer(notice.seconds) } : null,
    finaleSeen:saved?.finaleSeen===true, sound:saved?.sound!==false,
  }
}

export function restaurantProgress(state:Progress) {
  if(state.restaurant==='R02') {
    const {orders,revenue,reserve}=completionGoals(state)
    return (state.levels[0]+state.levels[1])/100*60+state.levels.filter(Boolean).length/3*10+
      state.global/perkCap(state)*15+Math.min(1,state.orders/orders)*5+
      Math.min(1,state.lifetime/revenue)*5+(state.rewardClaimed || state.coins>=reserve?5:0)
  }
  if(state.production) {
    const {orders,revenue,reserve}=completionGoals(state)
    return Math.max(0,state.levels[0]-1)/24*60+state.levels.filter(Boolean).length/3*10+
      state.global/perkCap(state)*15+Math.min(1,state.orders/orders)*5+
      Math.min(1,state.lifetime/revenue)*5+(state.rewardClaimed || state.coins>=reserve?5:0)
  }
  const levels=Math.max(0,state.levels.reduce((sum,n)=>sum+n,0)-1)/299
  if(!state.journey) return levels*75+state.global/MAX_GLOBAL*25
  const goals=completionGoals(state)
  return levels*65+state.global/MAX_GLOBAL*20+
    Math.min(1,state.orders/goals.orders)*5+Math.min(1,state.lifetime/goals.revenue)*5+
    (state.rewardClaimed || state.coins>=goals.reserve ? 5 : 0)
}
export function restaurantTier(state:Progress) {
  const percent = restaurantProgress(state)
  return RESTAURANT_MILESTONES.filter(m=>percent>=m-1e-8).length
}
export const nextRestaurant = (state:Progress) => restaurantTier(state)===5 ? { id:state.restaurant==='R02'?'R02-complete':'restaurant-2', unlocked:true } : null

export const completionGoals = (state:Progress) => state.restaurant==='R02' ? bay.goals : state.production ? ({orders:22,revenue:360,reserve:35,reward:150}) : ({orders:120,revenue:8_000,reserve:2_000,reward:500})
export function claimRestaurantReward(state:Progress) {
  if(!state.journey || state.rewardClaimed || !nextRestaurant(state)) return 0
  state.rewardClaimed=true
  const {reward}=completionGoals(state)
  state.coins=safeAdd(state.coins,reward)
  return reward
}

export function ownerOffer(state:Progress,key:OwnerUpgrade) {
  const level=state.owner[key]
  const cost:number|undefined=ownerUpgrades[key].costs[level]
  const orders=key==='pace'?2:4+level*5
  return {level,cost,orders,affordable:cost!==undefined && state.orders>=orders && state.coins>=cost}
}
export function buyOwner(state:Progress,key:OwnerUpgrade) {
  const offer=ownerOffer(state,key)
  if(!offer.affordable || offer.cost===undefined) return false
  state.coins-=offer.cost
  state.owner[key]++
  return true
}

export const extraServiceOpen = (state:Progress) => Boolean(state.production && state.levels[0] && state.global>0)
export const ownerTrayCapacity = (state:Progress) => state.production ? Math.min(3,1+state.owner.carry+equipmentBonuses(state).capacity) : 3

export const queueCapacity = (state:Progress) => state.journey ? Math.min(5,1+Number(!state.production && state.global>0)+(state.restaurant==='R02'?0:Math.floor((state.global+6)/10))+state.traffic) : 5
export const stationCapacity = (state:Progress,id:Station) =>
  state.journey ? Math.min(5,queueCapacity(state)+Number(state.levels[id]>=25)) : 5
export const registerDuration = (state:Progress,id:Station|undefined,cashiers:number) =>
  registerTime(cashiers)/(id===0?1+state.owner.serve*.2:1)
export function teamOffer(state:Progress,key:TeamUpgrade) {
  const level=state[key]
  const item=team[key]
  const firstHire=state.journey && (key==='chefs' || key==='cashiers') && !level
  const cost=firstHire ? 18 : item.costs[level]
  const orders=firstHire ? 5 : item.orders
  const ready=!firstHire || (state.levels[1]>0 && state.global>0)
  return {cost,orders,ready,affordable:cost!==undefined && ready && state.orders>=orders && state.coins>=cost}
}

export function globalOffer(state:Progress) {
  if(state.global>=perkCap(state)) return null
  if(state.restaurant==='R02') {
    const upgrade=bay.perks[state.global]
    return {...upgrade,perk:upgradeKeys[state.global],affordable:state.coins>=upgrade.cost && state.levels.filter(Boolean).length>=upgrade.stations}
  }
  const original=globalUpgrades[state.global]
  if(!original) return null
  const first=state.journey && state.global===0
  const upgrade=state.production ? {...original, ...[
    {title:'Больше гостей',detail:'Открывает вторую независимую стойку выдачи',cost:10,stations:1},
    {title:'Горячие печи',detail:'Готовка на 22% быстрее',cost:28,stations:2},
    {title:'Лёгкие шаги',detail:'Движение на 16% быстрее',cost:46,stations:2},
    {title:'Сарафанное радио',detail:'Гости приходят чаще',cost:72,stations:3},
  ][state.global]} : first ? {...original,title:'Больше гостей',detail:'+1 место в очередях ресторана',cost:12,stations:2} : original
  return {...upgrade,affordable:state.coins>=upgrade.cost && state.levels.filter(Boolean).length>=upgrade.stations}
}

export function stationStats(level:number,state?:Progress,id:Station=0) {
  if(state?.restaurant==='R02') {
    const waffle=id===1
    const tier=bay.milestones.filter(m=>level>=m).length
    return {price:(waffle?7:9)*1.045**Math.max(0,level-1)*1.22**tier,
      cook:(waffle?3.7:4.7)/1.021**Math.max(0,level-1),portions:level>=25?3:level>=8?2:1,tier}
  }
  if(state?.production) {
    const tier=GROUP_MILESTONES.filter(m=>level>=m).length
    return {price:5*1.065**Math.max(0,level-1)*1.24**tier,cook:3.7/1.035**Math.max(0,level-1),portions:level>=16?3:level>=4?2:1,tier}
  }
  const tier = MILESTONES.filter(milestone => level >= milestone).length
  return {
    price: 5*Math.pow(1+.071*Math.max(0,level-1),1.42)*Math.pow(1.55,tier),
    cook: 4.65/Math.pow(1+.033*Math.max(0,level-1)+.14*tier,.79),
    portions: level>=40?3:level>=4?2:1, tier,
  }
}
export const upgradeCost = (level:number) => Math.round(10*Math.pow(1+.077*(level-1),2.48))
export const guestInterval = (state:Progress) => [7.6,6.1,4.7,3.55,2.5][state.traffic]*(state.restaurant==='R02'?(state.global>=9?.82:1):buffs(state.global).traffic)
export const walkSpeed = (state:Progress,id?:Station) => 2.85*(1+state.walking*.12)*(state.restaurant==='R02'?(state.global>=7?1.16:1):buffs(state.global).walk)*(id===0?(1+state.owner.pace*.2)*(1+equipmentBonuses(state).movement):(1+equipmentBonuses(state).staff)*boostMultiplier(state,'staff'))
export const registerTime = (cashiers:number) => Math.max(.22,.88/(1+cashiers*.62))
export const preparationTime = (state:Progress, level:number, assistants:number, portions:number,id?:Station,product:Station=id ?? 0) =>
  stationStats(level,state,product).cook*(1+(portions-1)*.12/(id===0?1+state.owner.output*(2/3):1))/
    ((1+assistants*.23)*(1+state.prep*.15)*(state.restaurant==='R02'?(state.global>=(product===1?4:3)?1.22:1)*(state.global>=10?1.15:1):buffs(state.global).cook)*(id===0?(1+state.owner.bake*.22)*(1+equipmentBonuses(state).cooking):1+equipmentBonuses(state).staff)*boostMultiplier(state,'cooking'))

export function staffForStation(state:Progress,id:Station,type:'chefs'|'cashiers') {
  const active = stationIds.filter(station=>state.levels[station]>0)
  const total = state[type]+(state.restaurant==='R02'?0:buffs(state.global)[type])
  const index = active.indexOf(id)
  return index<0?0:Math.floor(total/active.length)+Number(index<total%active.length)+Number(state.journey && type==='chefs' && state.levels[id]>=50)
}
export function portionOdds(state:Progress, level:number,id?:Station) {
  const bonus = state.restaurant==='R02'?0:buffs(state.global).portions
  const two = Math.min(.97,(level>=4?.34:0)+level*.001*Number(level>=4)+bonus)
  const three = Math.min(.82,Math.max(0,two-.065),(level>=(state.restaurant==='R02'?25:state.production?16:40)?.26:0)+level*.0022*Number(level>=40)+bonus*.64)
  const carry=!state.production && id===0 ? state.owner.carry : 0
  return { two:Math.min(.97,two+carry*.21), three:Math.min(.82,three+Math.max(0,carry-1)*.24+(level>=40?carry*.055:0)) }
}
export function portionsFor(state:Progress, level:number, random:number,id?:Station) {
  const odds = portionOdds(state,level,id)
  return (random<odds.three ? 3 : random<odds.two ? 2 : 1)
}
export function unitPrice(state:Progress,level:number,id?:Station) {
  if(state.restaurant==='R02') return Math.round(stationStats(level,state,id).price*
    (state.global>=(id===1?6:5)?1.18:1)*(id===1?1+state.owner.value*.15:1)*1.10**restaurantTier(state))
  const global=state.journey && state.global>0 ? buffs(state.global).profit/2 : buffs(state.global).profit
  return Math.round(stationStats(level,state).price*global*(id===0?1+state.owner.value*.15:1)*Math.pow(1.10,restaurantTier(state)))
}

export function quote(state:Progress,id:Station,quantity:Quantity) {
  const level = state.levels[id]
  if(level===0) {
    const spec = state.restaurant==='R02' ? bay.modules[id] : state.production ? [{orders:0,unlock:0},{orders:2,unlock:12},{orders:10,unlock:55}][id] : state.journey && id===1 ? {orders:2,unlock:12} : stations[id]
    const ready = id===0 ? state.restaurantOpened :
      state.orders>=spec.orders && (!state.journey || state.levels[0]>=2) && (id!==2 || state.levels[1]>0)
    return { count:1,cost:spec.unlock,target:state.production && !(state.restaurant==='R02' && id===1)?Math.max(1,state.levels[0]):1,affordable:ready && state.coins>=spec.unlock,orders:spec.orders,requiresPrevious:id===2 && state.levels[1]===0 }
  }
  let cost = 0, count = 0
  const limit = Math.min(levelCap(state)-level,quantity==='max'?levelCap(state):quantity)
  for(let i=0;i<limit;i++) {
    const price = state.restaurant==='R02' ? Math.round((id===1?12:10)*1.112**(level+i-1)) : state.production?Math.round(4*1.13**(level+i-1)):upgradeCost(level+i)
    if(quantity==='max' && cost+price>state.coins) break
    cost+=price
    count++
  }
  return {count,cost,target:level+count,affordable:count>0 && state.coins>=cost,orders:0,requiresPrevious:false}
}
export function buyStation(state:Progress,id:Station,quantity:Quantity) {
  const offer = quote(state,id,quantity)
  if(!offer.affordable) return null
  state.coins -= offer.cost
  const opening=!state.levels[id]
  state.levels[id] = offer.target
  if(state.production) for(const slot of stationIds) {
    if(state.levels[slot] && (state.restaurant!=='R02' || bay.modules[slot].group===bay.modules[id].group)) state.levels[slot]=offer.target
  }
  const maxReward=state.journey && !opening && offer.target===levelCap(state) ? (state.restaurant==='R02'?240:STATION_MAX_REWARD) : 0
  state.coins=safeAdd(state.coins,maxReward)
  return {...offer,maxReward}
}
export function buyTeam(state:Progress,key:TeamUpgrade) {
  const {cost,affordable}=teamOffer(state,key)
  if(cost===undefined || !affordable) return false
  state.coins-=cost
  state[key]++
  return true
}
export function buyGlobal(state:Progress) {
  const offer = globalOffer(state)
  if(!offer?.affordable) return null
  const {affordable: _affordable, ...upgrade}=offer
  state.coins-=upgrade.cost
  state.global++
  return upgrade
}

export type Ticket = { id:number; guestId?:number; station:Station; worker:number; portions:number; price:number; time:number; instant:boolean; perfect:boolean; settled:boolean; extraService?:boolean; side?:Station; sidePrice?:number }
export const TIP_WINDOW = 6.4
export function assignOrder(state:Progress,station:Station,worker:number,portions:number,time:number,random:()=>number,guestId?:number,extraService=false,side?:Station):Ticket|null {
  if(!state.levels[station] || !Number.isInteger(portions) || portions<1 || portions>3) return null
  if(side!==undefined && (state.restaurant!=='R02' || !state.levels[side] || portions!==2 || side===station)) return null
  const perks = buffs(state.global)
  return {id:state.nextTicket++,guestId,station,worker,extraService,side,sidePrice:side===undefined?undefined:unitPrice(state,state.levels[side],side),portions,price:unitPrice(state,state.levels[station],station),time,
    instant:random()<(state.restaurant==='R02'?0:perks.instant),perfect:random()<(state.restaurant==='R02'?0:perks.perfect),settled:false}
}
export function completeOrder(state:Progress,ticket:Ticket,worker:number,time:number,owner=false) {
  if(ticket.settled || ticket.worker!==worker || ticket.id<=(ticket.extraService ? state.extraPaid : state.paid[ticket.station]) || time<ticket.time) return null
  ticket.settled=true
  if(ticket.extraService) state.extraPaid=ticket.id
  else state.paid[ticket.station]=ticket.id
  const base = ((ticket.portions-Number(ticket.sidePrice!==undefined))*ticket.price+(ticket.sidePrice ?? 0))*(ticket.perfect?2:1)
  const value = equipmentOrderValue(state,base,owner)
  const tip = time-ticket.time<=TIP_WINDOW ? Math.max(1,Math.floor(value*buffs(state.global).tip)) : 0
  const nominal=value+tip
  const amount=Math.floor(value*boostMultiplier(state,'profit'))+tip
  state.coins = safeAdd(state.coins,amount)
  state.sold = safeAdd(state.sold,ticket.portions)
  state.orders = safeAdd(state.orders,1)
  state.lifetime = safeAdd(state.lifetime,amount)
  state.tips = safeAdd(state.tips,tip)
  state.income = state.income.filter(([at])=>at>state.active-60)
  state.income.push(amount===nominal ? [state.active,amount] : [state.active,amount,nominal])
  return {amount,tip,perfect:ticket.perfect}
}
export function incomePerMinute(state:Progress,offline=false) {
  const total = state.income.reduce((sum,[time,coins,nominal])=>sum+(time>state.active-60?(offline ? nominal ?? coins : coins):0),0)
  return total*60/Math.max(1,Math.min(60,state.active))
}
export function checkpoint(state:Progress,now:number) {
  state.lastSeen = Math.max(state.lastSeen,Math.floor(now))
}
export function grantOffline(state:Progress,now:number) {
  const seconds = state.lastSeen>0?Math.min(OFFLINE_LIMIT,Math.max(0,Math.floor((now-state.lastSeen)/1000))):0
  checkpoint(state,now)
  if(seconds<OFFLINE_MIN) return null
  const coins = Math.floor(incomePerMinute(state,true)*seconds/120)
  if(coins<=0) return null
  state.coins = safeAdd(state.coins,coins)
  state.offline = safeAdd(state.offline,coins)
  state.offlineNotice = {coins:safeAdd(state.offlineNotice?.coins??0,coins),seconds:seconds+(state.offlineNotice?.seconds??0)}
  return {coins,seconds}
}
