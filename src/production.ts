import { type Station, type Ticket } from './economy.ts'

export const recipes = [
  { id:'r01-strawberry', station:0, steps:['Замес','Жарка','Глазирование'] },
  { id:'r01-vanilla', station:1, steps:['Замес','Жарка','Глазирование'] },
  { id:'r01-blueberry', station:2, steps:['Замес','Жарка','Глазирование'] },
] as const

export type WorkPhase = 'waiting'|'taking'|'to-oven'|'cook'|'pickup'|'carry'|'handoff'
export type Resource = 'front'|'register'|'aisle'|'oven'|'tray'
const resources:Record<Exclude<WorkPhase,'waiting'>, readonly Resource[]> = {
  taking:['front','register'],
  'to-oven':['front','aisle','oven'],
  cook:['front','oven','tray'],
  pickup:['front','aisle','oven'],
  carry:['front','tray','aisle','register'],
  handoff:['front','tray','register'],
}
const transitions:Record<Exclude<WorkPhase,'waiting'|'handoff'>,Exclude<WorkPhase,'waiting'>> = {
  taking:'to-oven','to-oven':'cook',cook:'carry',pickup:'carry',carry:'handoff',
}
const leaseSeconds = 12

// Each station owns its counter, oven, tray, and staff aisle. The front guest
// remains reserved until the correct ticket is settled or explicitly recovered.
export class StationReservations<Guest> {
  private work: { ticket:Ticket; guest:Guest; phase:Exclude<WorkPhase,'waiting'>; until:number; prepared:number; reserved:number; delivered:number; batches:[number,number]; transfers:[number,number] } | null = null
  private exiting:Guest|null = null

  constructor(station:Station, extraService=false) {
    this.station=station
    this.extraService=extraService
  }

  readonly station:Station
  private readonly extraService:boolean

  get active() { return this.work }
  get occupied() { return this.work ? resources[this.work.phase] : [] }
  get crossing() { return this.exiting!==null }

  begin(ticket:Ticket,guest:Guest,now:number) {
    if(this.work || this.crossing || ticket.station!==this.station || Boolean(ticket.extraService)!==this.extraService || ticket.settled) return false
    this.work = {ticket,guest,phase:'taking',until:now+leaseSeconds,prepared:0,reserved:0,delivered:0,batches:[ticket.portions,0],transfers:[0,0]}
    return true
  }

  advance(ticket:Ticket,phase:Exclude<WorkPhase,'waiting'>,now:number, primary=ticket.portions, ready=ticket.portions) {
    const work = this.work
    if(!work || work.ticket!==ticket || now>=work.until || phase==='pickup' || work.phase==='handoff' || (transitions[work.phase]!==phase && !(work.phase==='pickup' && phase==='cook' && ticket.side!==undefined))) return false
    if(phase==='carry' && work.phase==='cook') {
      if(!work.prepared) work.batches=[primary,ticket.portions-primary]
      const added=Math.max(0,Math.min(ready,ticket.portions-work.prepared))
      work.prepared+=added
      work.reserved+=added
    }
    work.phase=phase
    work.until=now+leaseSeconds
    return true
  }

  pickupRemaining(ticket:Ticket,now:number) {
    const work=this.work
    if(!work || work.ticket!==ticket || work.phase!=='handoff' || now>=work.until || work.delivered>=ticket.portions) return false
    work.phase='pickup'
    work.until=now+leaseSeconds
    return true
  }

  awaitOven(ticket:Ticket,now:number) {
    if(this.work?.ticket===ticket && this.work.phase==='pickup') this.work.until=now+leaseSeconds
  }

  expire(now:number) {
    if(!this.work || now<this.work.until) return null
    const interrupted=this.work
    this.work=null
    return interrupted
  }

  deliverThrough(ticket:Ticket,guest:Guest,units:number,now:number,carrier:0|1=0) {
    const work=this.work
    if(!work || work.ticket!==ticket || work.guest!==guest || work.phase!=='handoff' || now>=work.until) return 0
    const target=Math.min(work.batches[carrier],Math.floor(units))
    if(target>work.transfers[carrier]) {
      const transferred=Math.min(target-work.transfers[carrier],work.reserved)
      work.reserved-=transferred
      work.delivered+=transferred
      work.transfers[carrier]+=transferred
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
