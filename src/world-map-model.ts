import { restaurants, r01Transition, type Campaign } from './campaign.ts'
import { restaurantProgress, type Progress } from './economy.ts'
import { restaurantCatalog } from './restaurant-catalog.ts'

export const worldTitles = [
  'Солнечное побережье', 'Рынки и кварталы', 'Горные маршруты',
  'Островные каналы', 'Большой город', 'Архипелаг мастеров',
] as const

export type MapVenue = {
  id:string; world:number; name:string; menu:string; service:string; nodes:number; process?:string
}
export type VenueStatus = 'LOCKED'|'AVAILABLE'|'CURRENT'|'COMPLETED'

export function buildCampaignGraph(catalog:readonly MapVenue[]) {
  const venues=new Map<string,MapVenue>()
  const previous=new Map<string,MapVenue>()
  const worlds=new Map<number,MapVenue[]>()
  let last:MapVenue|undefined
  for(const entry of catalog) {
    if(venues.has(entry.id) || !Number.isInteger(entry.world) || entry.world<1 ||
      (!last && entry.world!==1) || (last && (entry.world<last.world || entry.world>last.world+1))) {
      throw new Error(`Invalid campaign entry: ${entry.id}`)
    }
    venues.set(entry.id,entry)
    if(last) previous.set(entry.id,last)
    const group=worlds.get(entry.world)
    if(group) group.push(entry)
    else worlds.set(entry.world,[entry])
    last=entry
  }
  return {venues,previous,worlds}
}

const playable=new Map<string,(typeof restaurants)[keyof typeof restaurants]>(Object.values(restaurants).map(venue=>[venue.id,venue]))
export const campaignGraph=buildCampaignGraph(restaurantCatalog)
type History = Pick<Campaign,'current'|'completed'|'unlocked'|'crystals'>

export function mapProgress(profile:History|null, shift:Progress, graph=campaignGraph) {
  const current=profile?.current ?? 'R01'
  const completed=new Set<string>(profile?.completed.flatMap(result=>result?.restaurant?[result.restaurant]:[]).filter(id=>graph.venues.has(id)))
  if(shift.rewardClaimed && graph.venues.has(current)) completed.add(current)
  const unlocked=new Set<string>(profile?.unlocked ?? ['R01'])
  const worlds=Array.from(graph.worlds,([id,venues])=>({
    id,venues,total:venues.length,done:venues.filter(venue=>completed.has(venue.id)).length,
    unlocked:id===1 || Boolean(graph.worlds.get(id-1)?.every(venue=>completed.has(venue.id))),
  }))
  const ready=r01Transition(shift).ready
  return {
    current,legacy:!shift.production,world:graph.venues.get(current)?.world ?? 1,crystals:profile?.crystals ?? 0,
    worlds,completed:completed.size,total:graph.venues.size,
    worldsDone:worlds.filter(world=>world.done===world.total).length,
    playableDone:[...playable.keys()].filter(id=>completed.has(id)).length,playableTotal:playable.size,
    venue(id:string) {
      const entry=graph.venues.get(id)
      if(!entry) throw new Error(`Unknown venue: ${id}`)
      const content=playable.get(id)
      const predecessor=graph.previous.get(id)
      const status:VenueStatus=completed.has(id)?'COMPLETED':id===current?'CURRENT':
        content && (unlocked.has(id) || id==='R02' && current==='R01' && ready)?'AVAILABLE':'LOCKED'
      const active=id===current
      const history=profile?.completed.find(record=>record?.restaurant===id) ??
        (active && completed.has(id) ? {orders:shift.orders,revenue:shift.lifetime,active:shift.active}:undefined)
      return {entry,predecessor,predecessorDone:predecessor && completed.has(predecessor.id),status,
        development:content?'PLAYABLE' as const:'PLANNED' as const,
        thumbnail:content?.thumbnail,active,history,progress:active?Math.floor(restaurantProgress(shift)):undefined,
        canTransition:id==='R02' && current==='R01' && ready}
    },
  }
}
export type MapProgress = ReturnType<typeof mapProgress>
