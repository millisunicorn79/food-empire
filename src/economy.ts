export const SAVE_KEY = 'food-empire.v3'
export const PREVIOUS_KEY = 'food-empire.v2'
export const LEGACY_KEY = 'food-empire.v1'
export const MAX_LEVEL = 100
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
export type IncomeEvent = [time: number, earned: number]
export type OfflineNotice = { coins: number; seconds: number }
export type Progress = {
  coins: number; sold: number; orders: number; levels: [number, number, number]
  global: number; active: number; lifetime: number; tips: number; offline: number
  income: IncomeEvent[]; lastSeen: number; nextTicket: number; paid: [number, number, number]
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

export function readProgress(current:string|null, previous:string|null=null, legacy:string|null=null):Progress {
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
    if(!Array.isArray(event) || event.length!==2) return []
    const time = num(event[0]), coins = integer(event[1])
    return time>=active-60 && time<=active && coins>0 ? [[time,coins]] : []
  }).slice(-300) : []
  const paid = Array.isArray(saved?.paid) ? saved.paid.map(n=>integer(n)) : []
  const notice = saved?.offlineNotice as Partial<OfflineNotice>|null
  return {
    coins:integer(source?.coins),sold,orders,
    levels:levels?[integer(levels[0],1,100),integer(levels[1],0,100),integer(levels[2],0,100)]:[oldLevel,oldStations>0?oldLevel:0,oldStations>1?oldLevel:0],
    chefs:integer(saved?.chefs,0,3),cashiers:integer(saved?.cashiers ?? v1?.staff,0,3),traffic:integer(saved?.traffic,0,4),
    walking:integer(saved?.walking,0,4),prep:integer(saved?.prep,0,4),
    global:integer(saved?.global,0,MAX_GLOBAL),
    active,lifetime:integer(saved?.lifetime),tips:integer(saved?.tips),offline:integer(saved?.offline),income,
    lastSeen:integer(saved?.lastSeen),nextTicket:Math.max(1,integer(saved?.nextTicket),...paid.map(id=>id+1)),
    paid:[paid[0]??0,paid[1]??0,paid[2]??0],
    offlineNotice:notice && integer(notice.coins)>0 ? { coins:integer(notice.coins),seconds:integer(notice.seconds) } : null,
    finaleSeen:saved?.finaleSeen===true, sound:saved?.sound!==false,
  }
}

export function restaurantProgress(state:Progress) {
  return (state.levels.reduce((sum,n)=>sum+n,0)-1)/299*75+state.global/MAX_GLOBAL*25
}
export function restaurantTier(state:Progress) {
  const percent = restaurantProgress(state)
  return RESTAURANT_MILESTONES.filter(m=>percent>=m-1e-8).length
}
export const nextRestaurant = (state:Progress) => restaurantTier(state)===5 ? { id:'restaurant-2', unlocked:true } : null

export function stationStats(level:number) {
  const tier = MILESTONES.filter(milestone => level >= milestone).length
  return {
    price: 5*Math.pow(1+.071*Math.max(0,level-1),1.42)*Math.pow(1.55,tier),
    cook: 4.65/Math.pow(1+.033*Math.max(0,level-1)+.14*tier,.79),
    portions: level>=40?3:level>=4?2:1, tier,
  }
}
export const upgradeCost = (level:number) => Math.round(10*Math.pow(1+.077*(level-1),2.48))
export const guestInterval = (state:Progress) => [7.6,6.1,4.7,3.55,2.5][state.traffic]*buffs(state.global).traffic
export const walkSpeed = (state:Progress) => 2.85*(1+state.walking*.12)*buffs(state.global).walk
export const registerTime = (cashiers:number) => Math.max(.22,.88/(1+cashiers*.62))
export const preparationTime = (state:Progress, level:number, assistants:number, portions:number) =>
  stationStats(level).cook*(1+(portions-1)*.12)/((1+assistants*.23)*(1+state.prep*.15)*buffs(state.global).cook)

export function staffForStation(state:Progress,id:Station,type:'chefs'|'cashiers') {
  const active = stationIds.filter(station=>state.levels[station]>0)
  const total = state[type]+buffs(state.global)[type]
  const index = active.indexOf(id)
  return index<0?0:Math.floor(total/active.length)+Number(index<total%active.length)
}
export function portionOdds(state:Progress, level:number) {
  const bonus = buffs(state.global).portions
  const two = Math.min(.97,(level>=4?.34:0)+level*.001*Number(level>=4)+bonus)
  const three = Math.min(.82,Math.max(0,two-.065),(level>=40?.26:0)+level*.0022*Number(level>=40)+bonus*.64)
  return { two, three }
}
export function portionsFor(state:Progress, level:number, random:number) {
  const odds = portionOdds(state,level)
  return (random<odds.three ? 3 : random<odds.two ? 2 : 1)
}
export function unitPrice(state:Progress,level:number) {
  return Math.round(stationStats(level).price*buffs(state.global).profit*Math.pow(1.10,restaurantTier(state)))
}

export function quote(state:Progress,id:Station,quantity:Quantity) {
  const level = state.levels[id]
  if(level===0) {
    const spec = stations[id]
    const ready = state.orders>=spec.orders && (id!==2 || state.levels[1]>0)
    return { count:1,cost:spec.unlock,target:1,affordable:ready && state.coins>=spec.unlock,orders:spec.orders,requiresPrevious:id===2 && state.levels[1]===0 }
  }
  let cost = 0, count = 0
  const limit = Math.min(MAX_LEVEL-level,quantity==='max'?MAX_LEVEL:quantity)
  for(let i=0;i<limit;i++) {
    const price = upgradeCost(level+i)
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
  state.levels[id] = offer.target
  return offer
}
export function buyTeam(state:Progress,key:TeamUpgrade) {
  const spec = team[key], cost = spec.costs[state[key]]
  if(cost===undefined || state.orders<spec.orders || state.coins<cost) return false
  state.coins-=cost
  state[key]++
  return true
}
export function buyGlobal(state:Progress) {
  const upgrade = globalUpgrades[state.global]
  if(!upgrade || state.levels.filter(n=>n>0).length<upgrade.stations || state.coins<upgrade.cost) return null
  state.coins-=upgrade.cost
  state.global++
  return upgrade
}

export type Ticket = { id:number; station:Station; worker:number; portions:number; price:number; time:number; instant:boolean; perfect:boolean; settled:boolean }
export const TIP_WINDOW = 6.4
export function assignOrder(state:Progress,station:Station,worker:number,portions:number,time:number,random:()=>number):Ticket|null {
  if(!state.levels[station] || !Number.isInteger(portions) || portions<1 || portions>3) return null
  const perks = buffs(state.global)
  return {id:state.nextTicket++,station,worker,portions,price:unitPrice(state,state.levels[station]),time,
    instant:random()<perks.instant,perfect:random()<perks.perfect,settled:false}
}
export function completeOrder(state:Progress,ticket:Ticket,worker:number,time:number) {
  if(ticket.settled || ticket.worker!==worker || ticket.id<=state.paid[ticket.station] || time<ticket.time) return null
  ticket.settled=true
  state.paid[ticket.station]=ticket.id
  const value = ticket.portions*ticket.price*(ticket.perfect?2:1)
  const tip = time-ticket.time<=TIP_WINDOW ? Math.max(1,Math.floor(value*buffs(state.global).tip)) : 0
  const amount = value+tip
  state.coins = safeAdd(state.coins,amount)
  state.sold = safeAdd(state.sold,ticket.portions)
  state.orders = safeAdd(state.orders,1)
  state.lifetime = safeAdd(state.lifetime,amount)
  state.tips = safeAdd(state.tips,tip)
  state.income = state.income.filter(([at])=>at>state.active-60)
  state.income.push([state.active,amount])
  return {amount,tip,perfect:ticket.perfect}
}
export function incomePerMinute(state:Progress) {
  const total = state.income.reduce((sum,[time,coins])=>sum+(time>state.active-60?coins:0),0)
  return total*60/Math.max(1,Math.min(60,state.active))
}
export function checkpoint(state:Progress,now:number) {
  state.lastSeen = Math.max(state.lastSeen,Math.floor(now))
}
export function grantOffline(state:Progress,now:number) {
  const seconds = state.lastSeen>0?Math.min(OFFLINE_LIMIT,Math.max(0,Math.floor((now-state.lastSeen)/1000))):0
  checkpoint(state,now)
  if(seconds<OFFLINE_MIN) return null
  const coins = Math.floor(incomePerMinute(state)*seconds/120)
  if(coins<=0) return null
  state.coins = safeAdd(state.coins,coins)
  state.offline = safeAdd(state.offline,coins)
  state.offlineNotice = {coins:safeAdd(state.offlineNotice?.coins??0,coins),seconds:seconds+(state.offlineNotice?.seconds??0)}
  return {coins,seconds}
}
