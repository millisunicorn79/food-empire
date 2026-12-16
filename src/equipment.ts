export const slots = {
  head: 'Головной убор', clothes: 'Одежда', shoes: 'Обувь', accessory: 'Аксессуар', tool: 'Инструмент и поднос',
} as const
export type EquipmentSlot = keyof typeof slots
export const rarities = {
  common: { label:'Обычная', color:'#52616c' },
  uncommon: { label:'Необычная', color:'#24674f' },
  rare: { label:'Редкая', color:'#285e98' },
  epic: { label:'Эпическая', color:'#7b478a' },
  legendary: { label:'Легендарная', color:'#8a521e' },
} as const
type Bonus = 'movement'|'cooking'|'capacity'|'profit'|'quick'|'staff'
export const bonusLabels:Record<Bonus,string> = {
  movement:'Скорость владельца', cooking:'Скорость приготовления', capacity:'Вместимость подноса',
  profit:'Выручка за заказ владельца', quick:'Шанс сократить время приготовления на 20%', staff:'Скорость и готовка команды',
}
type Item = { id:string; slot:EquipmentSlot; name:string; rarity:keyof typeof rarities; orders:number;
  color:number; bonus:Bonus; value:number }
export const equipmentCatalog:readonly Item[] = [
  {id:'linen-cap',slot:'head',name:'Льняной колпак',rarity:'common',orders:1,color:0xffe6ac,bonus:'cooking',value:.03},
  {id:'plum-beret',slot:'head',name:'Сливовый берет',rarity:'rare',orders:12,color:0x9d69ae,bonus:'quick',value:.10},
  {id:'mint-apron',slot:'clothes',name:'Мятный фартук',rarity:'common',orders:2,color:0x68b29b,bonus:'profit',value:.03},
  {id:'harbor-jacket',slot:'clothes',name:'Куртка мастера',rarity:'epic',orders:22,color:0x407ca2,bonus:'cooking',value:.06},
  {id:'pier-shoes',slot:'shoes',name:'Туфли для причала',rarity:'common',orders:3,color:0x497e9b,bonus:'movement',value:.04},
  {id:'bay-shoes',slot:'shoes',name:'Лёгкие ботинки',rarity:'rare',orders:15,color:0xa878c6,bonus:'movement',value:.08},
  {id:'copper-badge',slot:'accessory',name:'Медный значок',rarity:'uncommon',orders:4,color:0xd9915e,bonus:'staff',value:.03},
  {id:'sun-badge',slot:'accessory',name:'Солнечная брошь',rarity:'legendary',orders:30,color:0xffc45a,bonus:'staff',value:.05},
  {id:'cream-tray',slot:'tool',name:'Поднос кондитера',rarity:'uncommon',orders:5,color:0xb6d5aa,bonus:'capacity',value:1},
  {id:'amber-tray',slot:'tool',name:'Янтарный поднос',rarity:'epic',orders:25,color:0xeea952,bonus:'profit',value:.07},
]
const items = new Map(equipmentCatalog.map(item=>[item.id,item]))
export const equipmentItem = (id?:string) => id===undefined ? undefined : items.get(id)
export type Loadout = Partial<Record<EquipmentSlot,string>>
export const equipmentKey = (shiftKey:string) => shiftKey+'.equipment.v1'

export function readEquipment(raw:string|null):Loadout|null {
  if(raw===null) return {}
  try {
    const saved=JSON.parse(raw)
    if(saved?.version!==1 || !saved.equipped || typeof saved.equipped!=='object' || Array.isArray(saved.equipped)) return null
    const loadout:Loadout={}
    for(const [slot,id] of Object.entries(saved.equipped)) {
      if(typeof id!=='string') continue
      const item=equipmentItem(id)
      if(item?.slot===slot) loadout[item.slot]=item.id
    }
    return loadout
  } catch { return null }
}

const neutral:Readonly<Record<Bonus,number>> = Object.freeze({movement:0,cooking:0,capacity:0,profit:0,quick:0,staff:0})
const applied = new WeakMap<object,typeof neutral>()
export const equipmentBonuses = (shift:object) => applied.get(shift) ?? neutral
export const trayLevelMovement=(level:number)=>(level-1)*.01
export const itemValue=(value:number,level:number,whole=false)=>whole?value:value*(1+(level-1)*.12)
export function applyEquipment(shift:object,loadout:Loadout,levels:Partial<Record<string,number>>={}) {
  const effects={...neutral}
  for(const [slot,id] of Object.entries(loadout)) {
    const item=equipmentItem(id)
    if(item?.slot!==slot) continue
    const level=levels[item.id] ?? 1
    effects[item.bonus]+=itemValue(item.value,level,item.bonus==='capacity')
    if(item.bonus==='capacity') effects.movement+=trayLevelMovement(level)
  }
  effects.movement=Math.min(effects.movement,.20)
  effects.cooking=Math.min(effects.cooking,.25)
  effects.staff=Math.min(effects.staff,.20)
  effects.profit=Math.min(effects.profit,.15)
  applied.set(shift,effects)
}

export function quickPreparation(shift:object, duration:number, owner:boolean, random:()=>number) {
  const chance=owner ? equipmentBonuses(shift).quick : 0
  return chance>0 && random()<chance ? duration*QUICK_COOK_FACTOR : duration
}

export function copyEquipment(from:object,to:object) {
  applied.set(to,equipmentBonuses(from))
}

export const QUICK_COOK_FACTOR = .8
export const EQUIPMENT_EFFICIENCY_CAP = 1.35

export function equipmentOrderValue(shift:object,base:number,owner:boolean) {
  return base+(owner?Math.floor(base*equipmentBonuses(shift).profit):0)
}
