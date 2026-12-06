import { type Station, type Ticket } from './economy.ts'

export const recipes = [
  { id:'r01-strawberry', station:0, steps:['Замес','Жарка','Глазирование'] },
  { id:'r01-vanilla', station:1, steps:['Замес','Жарка','Глазирование'] },
  { id:'r01-blueberry', station:2, steps:['Замес','Жарка','Глазирование'] },
] as const

export type WorkPhase = 'waiting'|'taking'|'to-oven'|'cook'|'carry'|'handoff'
export type Resource = 'front'|'register'|'aisle'|'oven'|'tray'
const resources:Record<Exclude<WorkPhase,'waiting'>, readonly Resource[]> = {
  taking:['front','register'],
  'to-oven':['front','aisle','oven'],
  cook:['front','oven','tray'],
  carry:['front','tray','aisle','register'],
  handoff:['front','tray','register'],
}
const transitions:Record<Exclude<WorkPhase,'waiting'|'handoff'>,Exclude<WorkPhase,'waiting'>> = {
  taking:'to-oven','to-oven':'cook',cook:'carry',carry:'handoff',
}
const leaseSeconds = 12

// Each station owns its counter, oven, tray, and staff aisle. The front guest
// remains reserved until the correct ticket is settled or explicitly recovered.
export class StationReservations<Guest> {
  private work: { ticket:Ticket; guest:Guest; phase:Exclude<WorkPhase,'waiting'>; until:number; prepared:number; reserved:number; delivered:number } | null = null
  private exiting:Guest|null = null

  constructor(station:Station) { this.station=station }

  readonly station:Station

  get active() { return this.work }
  get occupied() { return this.work ? resources[this.work.phase] : [] }
  get crossing() { return this.exiting!==null }

  begin(ticket:Ticket,guest:Guest,now:number) {
    if(this.work || this.crossing || ticket.station!==this.station || ticket.settled) return false
    this.work = {ticket,guest,phase:'taking',until:now+leaseSeconds,prepared:0,reserved:0,delivered:0}
    return true
  }

  advance(ticket:Ticket,phase:Exclude<WorkPhase,'waiting'>,now:number) {
    const work = this.work
    if(!work || work.ticket!==ticket || now>=work.until || work.phase==='handoff' || transitions[work.phase]!==phase) return false
    if(phase==='carry') {
      work.prepared=ticket.portions
      work.reserved=ticket.portions
    }
    work.phase=phase
    work.until=now+leaseSeconds
    return true
  }

  expire(now:number) {
    if(!this.work || now<this.work.until) return null
    const interrupted=this.work
    this.work=null
    return interrupted
  }

  deliverThrough(ticket:Ticket,guest:Guest,units:number,now:number) {
    const work=this.work
    if(!work || work.ticket!==ticket || work.guest!==guest || work.phase!=='handoff' || now>=work.until) return 0
    const target=Math.min(work.prepared,Math.floor(units))
    if(target>work.delivered) {
      work.reserved-=target-work.delivered
      work.delivered=target
    }
    return work.delivered
  }

  canSettle(ticket:Ticket,guest:Guest,now:number) {
    const work=this.work
    return !!work && work.ticket===ticket && work.guest===guest && work.phase==='handoff' && work.delivered===ticket.portions && work.reserved===0 && !this.crossing && now<work.until
  }

  leave(guest:Guest) {
    this.work=null
    this.exiting=guest
  }

  clearCrossing(guest:Guest) {
    if(this.exiting===guest) this.exiting=null
  }
}

export function productionStep(progress:number) {
  return progress<.23 ? 0 : progress<.82 ? 1 : 2
}
