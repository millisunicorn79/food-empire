import { budgetedTrayCapacity } from './throughput.ts'
import { equipmentItem, quickPreparation, type Loadout } from './equipment.ts'
import { bay } from './bay.ts'
import { bayPortion } from './bay-models.ts'
import * as T from 'three'
import { assignOrder, buffs, completeOrder, extraServiceOpen, guestInterval, portionsFor, preparationTime, registerDuration, stationCapacity, stationIds, staffForStation, stations, walkSpeed, type Progress, type Station, type Ticket } from './economy.ts'
import { bakedDonut, batchRigid, box, cylinder, group } from './models.ts'
import { ownerWardrobe, person, pose, VISITOR_VARIANTS, type Person, type Pose } from './characters.ts'
import { productionStep, recipes, StationReservations, type WorkPhase } from './production.ts'
import { advance, angleToward, DECK_Y, ENTRY_Z, EXTRA_COUNTER_X, GUEST_Z, LANE_X, QUEUE_GAP, SEPARATION, SERVICE_Z, STAFF_AISLE_Z, staffAisle, staffRoute, WORK_Z, type Point } from './routes.ts'

const CHEF_OFFSET = -.58
const OUT_OFFSET = 1.07
const GUEST_OFFSET = -.14
const WALK_SPEED = 2.85
const GATE_Z = ENTRY_Z+.76
const ARRIVAL_STREET_Z = 7.78
const DEPARTURE_STREET_Z = 10.1
const DEPARTURE_MERGE_Z = DEPARTURE_STREET_Z-SEPARATION
const STREET_EDGE = 8.5
const BUBBLE_HEIGHT = 1.76
const CELEBRATION_TIME = .36
const PAYMENT_TIME = .12
function equipmentRoll(ticket:number,operation:number) {
  const mixed=Math.imul(ticket+operation*65537,0x9e3779b1)
  return ((mixed^mixed>>>16)>>>0)/4294967296
}
type Guest = {
  model: Person; bubble: HTMLDivElement; count: HTMLElement; gifts: Map<number,T.Group>; gift?: T.Group; coin: T.Mesh; celebrateUntil: number; id: number; style: number
  portions: number; mixed:boolean; active: boolean; turning: boolean; phase: number; approaching:boolean; beyondGate:boolean; exitCrossing:boolean; street:boolean; pace:number
}
type Worker = { model: Person; lane: Station; born: number; target: Point; arrived: boolean; route: Point[]; utensil?: T.Group }
type Operator = { worker:Person; utensil:T.Group; born:number }
type ServicePosition = Station|3
type Lane = Operator & {
  position: ServicePosition; id: Station; x: number; enabled: boolean; dedicated: boolean; queue: Guest[]; departing: Guest[]
  spawnIn: number; assistant:Worker|null; secondTray:T.Group; secondTreats:T.Group[]; splitSales:number; tray: T.Group; treats: T.Group[]; meter: HTMLDivElement
  step: WorkPhase; timer: number; duration: number; ticket: Ticket | null; ready: boolean
  batch: number; transferred: number; sideStage:boolean; awaitSide:boolean; mixedSales:number; buffer?:T.Group
  reservations: StationReservations<Guest>; finished: number[]; served: number; recoveries: number
}

type Hooks = {
  project: (node: HTMLElement,x:number,y:number,z:number) => void
  streetEdge?: (z:number) => number
  completed: (reward: {amount:number;tip:number;perfect:boolean},x:number,z:number) => void
}
export const R01_STAFF={maxOperators:4}

export function createService(scene:T.Scene, overlay:HTMLElement, progress:Progress, hooks:Hooks, motion:number,
  staffing:{maxOperators:number; diagnosticOperators?:number}=progress.restaurant==='R02'?{maxOperators:6}:R01_STAFF) {
  const mintBay=progress.restaurant==='R02'
  let sequence = 0
  const guestPool: Guest[] = []
  let time = 0
  const helpers: Worker[] = []
  const cashiers: Worker[] = []
  const retiring: Worker[] = []
  let staffUpdate:boolean|undefined
  let streetArrivalAt=0
  const handStart = new T.Vector3(), handEnd = new T.Vector3(), carried = new T.Vector3()
  const trayOffset = new T.Vector3(.025,.013,.081)
  const receivingOffset = new T.Vector3(0,.015,.071)

  function spatula(model:Person) {
    const tool = group(model.grip,0,-.013,.044)
    box(tool,0x966049,0,0,.033,.036,.035,.126)
    box(tool,0xc3cec7,0,0,.157,.102,.018,.137)
    batchRigid(tool)
    tool.visible=false
    return tool
  }

  function makeLane(position:ServicePosition, owner?:Lane):Lane {
    const id=position===3?0:position
    const x=position===3?EXTRA_COUNTER_X:LANE_X[id]
    const worker=owner?.worker ?? person(scene,id+1,id===0?'owner':'chef')
    if(!owner) {
      worker.root.position.set(x+CHEF_OFFSET,DECK_Y,SERVICE_Z)
      worker.root.visible=progress.levels[id]>0 && (!progress.production || id===0)
    }
    const meter = document.createElement('div')
    meter.className = 'meter'
    meter.dataset.station = String(position)
    meter.hidden = true
    overlay.append(meter)
    function makeTray() {
      const tray = group(scene)
      cylinder(tray,0xffe7b6,0,-.013,0,.235,.034,.18)
      const treats = Array.from({length:3},(_,i) => {
        if(mintBay) {
          const item=group(tray,(i-1)*.145,.044,(i%2-.5)*.13)
          bayPortion(item,0,0,0,.052,id)
          if(id!==1) bayPortion(item,0,0,0,.052,1).visible=false
          return item
        }
        const treat = bakedDonut(tray,(i-1)*.111,.044,(i%2-.5)*.10,.066,stations[id].color)
        treat.rotation.x = -Math.PI/2
        return treat
      })
      tray.visible=false
      return {tray,treats}
    }
    const {tray,treats}=makeTray()
    const {tray:secondTray,treats:secondTreats}=makeTray()
    const utensil = owner?.utensil ?? spatula(worker)
    return { utensil,position,id,x,worker,tray,treats,secondTray,secondTreats,assistant:null,splitSales:0,meter,
      enabled:false,dedicated:id===0 || !progress.journey,queue:[],departing:[],spawnIn:guestInterval(progress),
      step:'waiting',timer:0,duration:1,ticket:null,ready:false,batch:0,transferred:0,sideStage:false,awaitSide:false,mixedSales:0,born:-1,
      reservations:new StationReservations<Guest>(id,position===3),finished:[],served:0,recoveries:0 }
  }
  const machines=stationIds.map(id=>makeLane(id))
  const defaultTrayMaterial=(machines[0].tray.children[0] as T.Mesh).material
  const dressOwner=ownerWardrobe(machines[0].worker)
  const toolBands=new Map<number,T.Mesh>()
  let trayColor:number|undefined
  const trayMaterials=new Map<number,T.MeshStandardMaterial>()
  const lanes=machines.slice()
  function syncServicePositions() {
    if(!extraServiceOpen(progress) || lanes.length>3) return
    const extra=makeLane(3,machines[0])
    extra.enabled=true
    extra.spawnIn=0
    lanes.push(extra)
  }

  function spawn(lane:Lane) {
    const style = sequence++%VISITOR_VARIANTS
    let guest = guestPool.find(g=>!g.active && g.style===style)
    if(!guest) {
      const model = person(scene,style)
      const bubble = document.createElement('div')
      bubble.className = 'order'
      bubble.dataset.look = String(style)
      bubble.innerHTML = '<img src="/donut.svg" alt=""><b></b>'
      overlay.append(bubble)
      const coin = cylinder(model.palm,0xf2bc59,0,0,.048,.067,.028,.067)
      coin.rotation.x = Math.PI/2
      coin.visible = false
      guest = {model,bubble,count:bubble.querySelector('b')!,gifts:new Map(),coin,portions:1,mixed:false,active:false,turning:false,approaching:false,beyondGate:false,exitCrossing:false,street:false,pace:WALK_SPEED,phase:style*.61,celebrateUntil:0,id:0,style}
      guestPool.push(guest)
    }
    if(guest.gift) guest.gift.visible=false
    guest.mixed=mintBay && lane.id!==1 && progress.levels[1]>0 && progress.levels[0]>=6 && sequence%5===0
    const giftId=guest.mixed?3:lane.id
    const selected = guest.gifts.get(giftId)
    if(selected) guest.gift = selected
    else {
      const gift = group(guest.model.grip,0,.012,.06)
      gift.rotation.x = -.62
      for(let i=0;i<3;i++) {
        if(mintBay) bayPortion(gift,(i-1)*.15,.055*i,-.028*i,.053,guest.mixed && i===1?1:lane.id)
        else bakedDonut(gift,(i-1)*.11,.055*i,-.028*i,.075,stations[lane.id].color)
      }
      guest.gifts.set(giftId,gift)
      guest.gift=gift
    }
    guest.bubble.dataset.station = String(lane.position)
    guest.bubble.dataset.flavor = String(lane.id)
    guest.bubble.title = mintBay ? bay.modules[lane.id].subtitle : stations[lane.id].subtitle
    if(mintBay) {
      guest.bubble.querySelector('img')!.src=bay.modules[lane.id].icon
      guest.bubble.querySelector('.order-side')?.remove()
      if(guest.mixed) {
        const side=document.createElement('span')
        side.className='order-side'
        side.innerHTML='<img src="/waffle.svg" alt="Вафельный рожок"><small>1</small>'
        guest.bubble.append(side)
      }
    }
    guest.bubble.dataset.mixed=String(guest.mixed)
    guest.bubble.dataset.status = 'В очереди'
    guest.bubble.dataset.remaining = ''
    guest.bubble.dataset.ticket = ''
    const root = guest.model.root
    root.position.set(hooks.streetEdge?.(ARRIVAL_STREET_Z) ?? STREET_EDGE,0,ARRIVAL_STREET_Z)
    guest.approaching=true
    guest.street=true
    guest.beyondGate=false
    guest.exitCrossing=false
    guest.pace=WALK_SPEED*(.93+(style%7)*.025)
    root.rotation.y=-Math.PI/2
    root.scale.setScalar(1)
    root.visible = true
    guest.id=sequence
    guest.coin.visible = false
    guest.portions = guest.mixed ? 2 : portionsFor(progress,progress.levels[lane.id],Math.random(),lane.id)
    guest.count.textContent = String(guest.mixed?1:guest.portions)
    guest.bubble.hidden = true
    guest.bubble.classList.remove('ordering')
    guest.active = true
    guest.turning = false
    guest.gift.visible = false
    guest.celebrateUntil=0
    lane.queue.push(guest)
  }

  function move(model:Person, target:Point, dt:number, mode:Pose = 'walk', neighbors:Point[] = [], phase = 0, speed = WALK_SPEED) {
    const position = model.root.position
    const {x,z} = position
    const step = advance(position,target,dt*speed,neighbors)
    if(step.moving) model.root.rotation.y = angleToward(model.root.rotation.y,step.angle,dt*16)
    const stationary = mode==='carry' || mode==='leave' ? mode : 'idle'
    pose(model,time+phase,step.moving?mode:stationary,motion,dt,Math.hypot(position.x-x,position.z-z))
    return step.arrived
  }
  function face(model:Person, angle:number, dt:number, mode:Pose = 'idle', phase=0) {
    model.root.rotation.y = angleToward(model.root.rotation.y,angle,dt*16)
    pose(model,time+phase,mode,motion,dt)
  }
  function faceGuest(guest:Guest,heading:number,dt:number,mode:Pose,distance=0) {
    const model=guest.model
    model.root.rotation.y=angleToward(model.root.rotation.y,heading,1-Math.exp(-12*dt))
    pose(model,time+guest.phase,mode,motion,dt,distance)
  }
  function walkGuest(guest:Guest,target:Point,dt:number,neighbors:Point[],leaving=false) {
    const {position,rotation}=guest.model.root
    const {x,z}=position
    const dx=target.x-position.x, dz=target.z-position.z
    const idle=leaving?'leave':'idle'
    if(Math.hypot(dx,dz)>.007) {
      const heading=Math.atan2(dx,dz)
      const error=Math.atan2(Math.sin(heading-rotation.y),Math.cos(heading-rotation.y))
      if(Math.abs(error)>.48) {
        faceGuest(guest,heading,dt,idle)
        return false
      }
    }
    const step=advance(position,target,dt*guest.pace,neighbors)
    faceGuest(guest,step.moving?step.angle:rotation.y,dt,
      step.moving && !leaving?'walk':idle,Math.hypot(position.x-x,position.z-z))
    return step.arrived
  }
  let ownerLane:Station=0
  type Job={actor:Operator; machine:Lane; extra?:{actor:Operator; machine:Lane}}
  const assignments=new Map<ServicePosition,Job>()
  const operators:Operator[]=[lanes[0]]
  const servedByOperator=new Map<Operator,number>()
  const lastAssigned=new Map<Operator,number>()
  const requestedOperators=()=>Math.min(staffing.maxOperators,
    staffing.diagnosticOperators ?? 1+progress.chefs+(mintBay?Number(progress.global>=2)+Number(progress.global>=8):buffs(progress.global).chefs))

  function updateOperators(animate:boolean) {
    for(let index=operators.length;index<requestedOperators();index++) {
      const station=machines[index]
      const worker=station?.worker ?? person(scene,index+1,'chef')
      const actor={worker,utensil:station?.utensil ?? spatula(worker),born:animate?time:-1}
      if(!station) worker.root.position.set(index%2===0?-4.47:4.47,DECK_Y,WORK_Z+Math.floor((index-3)/2)*.34)
      worker.root.visible=true
      worker.root.scale.setScalar(animate && motion?.15:1)
      operators.push(actor)
    }
  }
  const operatorLane=(lane:Lane)=>progress.production ? assignments.get(lane.position)?.actor ?? lanes[0] : lane.dedicated ? lane : lanes[0]
  const operator = (lane:Lane) => operatorLane(lane).worker
  const toolFor = (lane:Lane) => operatorLane(lane).utensil

  const availableActors=()=>operators.filter(actor=>
    ![...assignments.values()].some(job=>job.actor===actor || job.extra?.actor===actor))
    .sort((a,b)=>(lastAssigned.get(a) ?? -1)-(lastAssigned.get(b) ?? -1))
  function holdsOven(task:Lane,actor:Operator) {
    if(task.awaitSide) return false
    const unfinished=!(task.ticket?.side && !task.sideStage && !task.assistant)
    return task.step!=='handoff' && (task.step!=='carry' || actor.worker.root.position.z<WORK_Z+.52) ||
      unfinished && task.transferred+task.batch<(task.ticket?.portions ?? 0)-Number(!!task.assistant)
  }
  const availableMachines=()=>machines.filter(machine=>machine.enabled &&
    ![...assignments].some(([position,job])=>
      job.machine===machine && holdsOven(lanes[position],job.actor) ||
      job.extra?.machine===machine && holdsOven(lanes[position],job.extra.actor)))

  const isPending=(lane:Lane)=>lane.ready && lane.ticket && !lane.reservations.crossing && !assignments.has(lane.position)

  const compatible=(machine:Lane, task:Lane)=>!mintBay || bay.modules[machine.id].group===bay.modules[task.id].group

  function dispatch() {
    const pending=lanes.filter(isPending)
      .sort((a,b)=>a.ticket!.id-b.ticket!.id)
    const free=availableMachines()
    for(const lane of lanes) {
      if(!lane.awaitSide) continue
      const index=free.findIndex(machine=>machine.id===lane.ticket?.side)
      const job=assignments.get(lane.position)
      if(!job || index<0) continue
      const [machine]=free.splice(index,1)
      job.machine=machine
      lane.awaitSide=false
    }
    for(const actor of availableActors()) {
      if(!pending.length || !free.length) break
      const index=pending.findIndex(task=>free.some(machine=>compatible(machine,task)))
      if(index<0) break
      const [task]=pending.splice(index,1)
      free.sort((a,b)=>Math.abs(a.x-task.x)-Math.abs(b.x-task.x))
      lastAssigned.set(actor,time)
      const [machine]=free.splice(free.findIndex(machine=>compatible(machine,task)),1)
      assignments.set(task.position,{actor,machine})
    }
  }

  function moveBetweenRooms(model:Person,target:Point,dt:number,mode:Pose,speed:number,phase=0) {
    const position=model.root.position
    if(Math.abs(position.x-target.x)<.02) return move(model,target,dt,mode,[],phase,speed)
    const aisle=staffAisle(position.x,target.x)
    const next={x:Math.abs(position.z-aisle)>.015?position.x:target.x,z:aisle}
    move(model,next,dt,mode,[],phase,speed)
    return false
  }
  function workplaces(type:'chefs'|'cashiers') {
    const active = stationIds.filter(id=>lanes[id].enabled)
    const prepSlots = [[.52,WORK_Z],[1.28,WORK_Z],[1.55,WORK_Z-.78]]
    const counterSlots = [[.54,-.84],[1.27,-.78],[1.55,.04]]
    if(type==='chefs' && progress.production) return []
    let drivers=type==='chefs' && progress.journey?active.filter(id=>id!==0 && lanes[id].dedicated).length:0
    return active.flatMap(lane=>{
      const count=staffForStation(progress,lane,type)
      const reassigned=Math.min(count,drivers)
      drivers-=reassigned
      return Array.from({length:Math.min(3,count-reassigned)},(_,slot)=>{
        const [x,z]=(type==='chefs'?prepSlots:counterSlots)[slot]
        return {lane,x:LANE_X[lane]+x,z}
      })
    })
  }
  const sameWorkplace=(a:Point,b:Point)=>a.x===b.x && a.z===b.z

  function assignTeam(type:'chefs'|'cashiers', animate:boolean) {
    const team = type==='chefs' ? helpers : cashiers
    const wanted=workplaces(type)
    // Keep existing workplaces and walk transfers through the aisle in front of the ovens.
    const frontier = wanted.filter(target=>!team.some(worker=>sameWorkplace(worker.target,target)))
    const unassigned = team.filter(worker=>!wanted.some(target=>sameWorkplace(worker.target,target)))
    for(const target of frontier) {
      const transferred=unassigned.shift()
      let worker=transferred
      if(!worker) {
        const model=person(scene,team.length+3,type==='chefs'?'helper':'cashier')
        worker={model,lane:target.lane,born:-1,target,arrived:true,route:[],utensil:type==='chefs'?spatula(model):undefined}
        team.push(worker)
      }
      worker.lane=target.lane
      worker.target=target
      worker.arrived=!animate
      const root=worker.model.root
      if(animate && transferred) {
        worker.route=staffRoute(root.position,target)
      } else {
        worker.route=[]
        worker.born=animate?time:-1
        root.position.set(target.x,DECK_Y,animate?STAFF_AISLE_Z:target.z)
        root.rotation.y=type==='chefs'?Math.PI:0
        root.scale.setScalar(animate && motion?.15:1)
      }
    }
    for(const worker of unassigned) {
      team.splice(team.indexOf(worker),1)
      if(!animate) {
        worker.model.root.removeFromParent()
        continue
      }
      const position=worker.model.root.position
      worker.target={x:position.x<0?-4.47:4.47,z:STAFF_AISLE_Z}
      worker.route=staffRoute(position,worker.target)
      worker.arrived=false
      worker.born=-1
      if(worker.utensil) worker.utensil.visible=false
      retiring.push(worker)
    }
  }

  function setStaff(animate = false) {
    if(lanes.some(lane=>lane.assistant)) {
      staffUpdate=Boolean(staffUpdate || animate)
      return
    }
    staffUpdate=undefined
    if(progress.production) updateOperators(animate)
    assignTeam('chefs',animate)
    assignTeam('cashiers',animate)
  }
  function assignStationChefs(animate:boolean) {
    if(!progress.journey || progress.production) return false
    const maximum=progress.chefs+Math.floor((progress.global+5)/10)
    let available=maximum-lanes.filter(lane=>lane.id!==0 && lane.dedicated).length
    let changed=false
    for(const lane of lanes) {
      if(!available || lane.id===0 || lane.dedicated || !lane.enabled || lane.step!=='waiting' || lane.ticket) continue
      if(ownerLane===lane.id) ownerLane=0
      lane.dedicated=true
      const wanted=workplaces('chefs')
      const promoted=animate && helpers.length>wanted.length && helpers.find(helper=>
        helper.arrived && !lanes.some(other=>other.assistant===helper) &&
        !wanted.some(target=>sameWorkplace(helper.target,target)))
      if(promoted) {
        helpers.splice(helpers.indexOf(promoted),1)
        lane.worker.root.removeFromParent()
        lane.worker=promoted.model
        lane.utensil=promoted.utensil!
        lane.born=-1
      } else {
        lane.worker.root.visible=true
        lane.born=animate?time:-1
        lane.worker.root.position.z=animate?STAFF_AISLE_Z:SERVICE_Z
        lane.worker.root.scale.setScalar(animate && motion?.15:1)
      }
      available--
      changed=true
    }
    return changed
  }
  function open(id:Station, animate = false) {
    const lane = lanes[id]
    if(lane.enabled) return
    lane.enabled=true
    if(!progress.production || id===0) {
      lane.worker.root.visible = lane.dedicated
      if(animate && motion) lane.worker.root.scale.setScalar(.15)
      lane.born = animate ? time : -1
    }
    lane.spawnIn = guestInterval(progress)
    if(progress.journey) lane.spawnIn=0
    else lane.spawnIn=.15
    assignStationChefs(animate)
    setStaff(animate)
  }
  for(const id of stationIds) if(progress.levels[id]>0) open(id)
  syncServicePositions()

  function setStep(lane:Lane, step:WorkPhase, duration = 1) {
    if(step!=='waiting' && step!=='taking' && (!lane.ticket || !lane.reservations.advance(lane.ticket,step,time,lane.ticket.portions-Number(!!lane.assistant),
      lane.ticket.side!==undefined && !lane.assistant ? 1 : lane.ticket.portions))) return
    lane.step = step
    lane.duration = duration
    lane.timer = 0
  }
  function releaseAssistant(lane:Lane) {
    lane.secondTray.visible=false
    if(lane.assistant) {
      lane.assistant.arrived=false
      lane.assistant.utensil!.visible=false
      lane.assistant=null
    }
  }

  function tickLane(lane:Lane, dt:number, onDuty:boolean) {
    const {id,position,x} = lane
    const worker=operator(lane), utensil=toolFor(lane)
    const interrupted=lane.reservations.expire(time)
    if(interrupted) {
      lane.recoveries++
      lane.tray.visible=false
      if(lane.buffer) lane.buffer.visible=false
      lane.batch=lane.transferred=0
      lane.sideStage=lane.awaitSide=false
      releaseAssistant(lane)
      if(progress.production) {
        assignments.delete(position)
        onDuty=false
      }
      interrupted.guest.bubble.classList.remove('ordering')
      if(interrupted.guest.gift) interrupted.guest.gift.visible=false
      interrupted.guest.bubble.dataset.remaining=''
      setStep(lane,'waiting')
      // Retain the unpaid ticket and its agreed price and portions on retry.
    }
    const positions = [...lane.queue,...lane.departing].map(guest=>guest.model.root.position)
    const outbound:Point[]=[]
    const mergingExits:Point[]=[]
    const crossings:Point[]=[]
    const walking:Point[]=[]
    const incoming:Point[]=[]
    for(const lane of lanes) {
      for(const guest of lane.departing) {
        const position=guest.model.root.position
        if(guest.beyondGate) outbound.push(position)
        else if(guest.turning && position.z>DEPARTURE_MERGE_Z+.01) {
          mergingExits.push({x:position.x,z:DEPARTURE_STREET_Z})
        }
        // Give the outgoing guest priority through the junction with the arrival path.
        if(guest.exitCrossing && position.z<=ARRIVAL_STREET_Z+SEPARATION) {
          crossings.push({x:position.x,z:ARRIVAL_STREET_Z})
        }
      }
      for(const guest of lane.queue) if(guest.approaching) {
        walking.push(guest.model.root.position)
        if(guest.street) incoming.push(guest.model.root.position)
      }
    }
    for (const guest of lane.departing) {
      const root = guest.model.root
      if(time<guest.celebrateUntil) {
        const elapsed = CELEBRATION_TIME-(guest.celebrateUntil-time)
        const paying = elapsed<PAYMENT_TIME
        guest.coin.visible = paying
        root.position.y = DECK_Y+(paying?0:Math.sin((elapsed-PAYMENT_TIME)/(CELEBRATION_TIME-PAYMENT_TIME)*Math.PI)*.07*motion)
        faceGuest(guest,paying?Math.PI:Math.PI*.73,dt,paying?'pay':'joy')
        continue
      }
      guest.coin.visible=false
      root.position.y = DECK_Y
      const exitX=position===3?-.94:id===1 && progress.production? -2.52:Math.min(x+OUT_OFFSET,3.77)
      const target = !guest.turning ? {x:exitX,z:GUEST_Z}
        : !guest.beyondGate ? {x:exitX,z:DEPARTURE_STREET_Z}
        : {x:-(hooks.streetEdge?.(DEPARTURE_STREET_Z) ?? STREET_EDGE),z:DEPARTURE_STREET_Z}
      const merging=guest.turning && !guest.beyondGate
      const crossingStop=ARRIVAL_STREET_Z-SEPARATION-.05
      if(merging && !guest.exitCrossing && root.position.z<=crossingStop+.015) {
        target.z=crossingStop
        if(root.position.z>=crossingStop-.015 &&
           incoming.every(other=>other.x<exitX-SEPARATION || other.x>exitX+SEPARATION*1.6)) {
          guest.exitCrossing=true
          crossings.push({x:exitX,z:ARRIVAL_STREET_Z})
          target.z=DEPARTURE_STREET_Z
        }
      }
      if(merging && root.position.z<DEPARTURE_MERGE_Z+.01 &&
         outbound.some(other=>other.x>exitX-SEPARATION && other.x<exitX+SEPARATION*2)) target.z=Math.min(target.z,DEPARTURE_MERGE_Z)
      const ahead=guest.beyondGate?[...outbound,...mergingExits]:merging?
        lane.departing.filter(other=>other.turning && !other.beyondGate).map(other=>other.model.root.position):positions
      const arrived = guest.beyondGate && root.position.x<=target.x || walkGuest(guest,target,dt,ahead,true)
      root.position.y=DECK_Y*(1-T.MathUtils.smoothstep(root.position.z,GATE_Z, GATE_Z+.5))
      if(!arrived) continue
      if(!guest.turning) { guest.turning=true; lane.reservations.clearCrossing(guest); continue }
      if(!guest.beyondGate) { if(target.z===DEPARTURE_STREET_Z) guest.beyondGate=true; continue }
      root.visible=false
      guest.active=false
    }
    lane.departing = lane.departing.filter(g=>g.active)

    let firstReady = false
    for(let i=0;i<lane.queue.length;i++) {
      const guest = lane.queue[i]
      const entrance= x+GUEST_OFFSET
      if(guest.approaching) {
        const target = guest.street ? {x:entrance,z:ARRIVAL_STREET_Z} : {x:entrance,z:GATE_Z}
        if(walkGuest(guest,target,dt,guest.street?[...walking,...crossings]:walking)) {
          if(guest.street) guest.street=false
          else guest.approaching=false
        }
        guest.model.root.position.y=DECK_Y*(1-T.MathUtils.smoothstep(guest.model.root.position.z,GATE_Z,GATE_Z+.5))
        continue
      }
      const reached = walkGuest(guest,{x:entrance,z:GUEST_Z+i*QUEUE_GAP},dt,positions)
      if(!reached) {
        guest.bubble.hidden=true
        continue
      }
      faceGuest(guest,Math.PI,dt,i===0 && lane.step==='handoff'?'accept':'idle')
      const facing=Math.cos(guest.model.root.rotation.y)<-.97
      guest.bubble.hidden=!facing
      if(i===0) firstReady=facing
    }
    const front = lane.queue[0]
    const frontMovedOut = !lane.reservations.crossing
    const entry=hooks.streetEdge?.(ARRIVAL_STREET_Z) ?? STREET_EDGE
    const atEntry = incoming.some(p=>Math.hypot(p.x-entry,p.z-ARRIVAL_STREET_Z)<SEPARATION+.08)
    lane.spawnIn -= dt
    if(lane.spawnIn<=0 && lane.queue.length<(position===3?1:stationCapacity(progress,id)) && !atEntry && time>=streetArrivalAt) {
      spawn(lane)
      streetArrivalAt=time+.34
      lane.spawnIn = guestInterval(progress)*(.86+(sequence%7)*.047)
    }

    lane.ready=firstReady
    if(progress.production && firstReady && front && !lane.ticket && frontMovedOut) {
      lane.ticket=assignOrder(progress,id,position,front.portions,progress.active,Math.random,front.id,position===3,front.mixed?1:undefined)
      if(lane.ticket) front.bubble.dataset.ticket=String(lane.ticket.id)
    }
    if(!onDuty) return
    const stationChefs = helpers.filter(helper=>helper.lane===id && helper.arrived).length
    const stationCashiers = cashiers.filter(cashier=>cashier.lane===id && cashier.arrived).length
    const effortId=worker===lanes[0].worker?0:progress.production?undefined:id
    const serviceSpeed = registerDuration(progress,effortId,stationCashiers)
    const register = {x:position===3?x:x+CHEF_OFFSET,z:SERVICE_Z}
    const pace = walkSpeed(progress,effortId)
    const trayBase=lane.tray.children[0] as T.Mesh
    const base=trayColor===undefined ? undefined : trayMaterials.get(trayColor)
    trayBase.material=effortId===0 && base ? base : defaultTrayMaterial
    const secondBase=lane.secondTray.children[0] as T.Mesh
    const assistEffort=lane.assistant?.model===lanes[0].worker ? 0 : undefined
    secondBase.material=assistEffort===0 && base ? base : defaultTrayMaterial
    const assistantRegister={x:position===3?x:x+.52,z:SERVICE_Z-.74}
    lane.timer += dt
    utensil.visible = lane.step==='cook'
    switch(lane.step) {
      case 'waiting':
        const location=worker.root.position
        const betweenLanes=Math.abs(location.x-register.x)>.02
        const aisle=staffAisle(location.x,register.x)
        const target=betweenLanes
          ? {x:Math.abs(location.z-aisle)>.015?location.x:register.x,z:aisle}
          : register
        if(move(worker,target,dt,'walk',[],0,pace) && !betweenLanes && firstReady && frontMovedOut && front) {
          lane.ticket ??= assignOrder(progress,id,position,front.portions,progress.active,Math.random,front.id)
          if(!lane.ticket || !lane.reservations.begin(lane.ticket,front,time)) break
          if(progress.production) lane.ticket.time=progress.active
          front.bubble.classList.add('ordering')
          setStep(lane,'taking',serviceSpeed)
        }
        break
      case 'taking':
        face(worker,0,dt,stationCashiers?'idle':'accept')
        if(lane.timer>=lane.duration) setStep(lane,'to-oven')
        break
      case 'to-oven': {
        const job=assignments.get(position)
        const portions=lane.ticket?.portions ?? 1
        const work={x:(job?.machine.x ?? x)+CHEF_OFFSET,z:WORK_Z}
        if(job && portions>1 && !job.extra && !lanes.some(isPending)) {
          const actor=availableActors()[0]
          const side=lane.ticket?.side
          const machine=side===undefined ? availableMachines().find(machine=>compatible(machine,lane)) ?? job.machine
            : availableMachines().find(machine=>machine.id===side)
          if(actor && machine) {
            lastAssigned.set(actor,time)
            job.extra={actor,machine}
            lane.assistant={model:actor.worker,lane:id,born:-1,target:{x:machine.x+(machine===job.machine ? .52 : CHEF_OFFSET),z:WORK_Z},
              arrived:false,route:[],utensil:actor.utensil}
          }
        }
        const tempo=pace*(progress.journey?1.18:1)
        const ready=job && job.machine.x!==x?moveBetweenRooms(worker,work,dt,'run',tempo):
          move(worker,work,dt,'run',[],0,tempo)
        if(job?.extra && lane.assistant && !lane.assistant.arrived) {
          lane.assistant.arrived=moveBetweenRooms(lane.assistant.model,lane.assistant.target,dt,'run',walkSpeed(progress,assistEffort),.7)
        }
        if(ready && (!job?.extra || lane.assistant?.arrived)) {
          if(portions>1 && !lane.assistant && (!job || job.machine.x===x)) {
            lane.assistant=helpers.find(helper=>helper.lane===id && helper.arrived) ?? null
          }
          const side=lane.ticket?.side
          const primary=side===undefined ? Math.max(1,front.portions-Number(!!job?.extra)) : 1
          const bake=preparationTime(progress,progress.levels[id],stationChefs,primary,effortId,id)
          const sideBake=side!==undefined && job?.extra
            ? preparationTime(progress,progress.levels[side],0,1,job.extra.actor===operators[0]?0:undefined,side):0
          const ownerAssist=lane.assistant?.model===lanes[0].worker
          const duration=Math.max(
            quickPreparation(progress,bake,effortId===0,()=>equipmentRoll(lane.ticket!.id,0)),
            quickPreparation(progress,sideBake,ownerAssist && sideBake>0,()=>equipmentRoll(lane.ticket!.id,1)),
          )
          setStep(lane,'cook',lane.ticket?.instant ? .08 : duration)
        }
        break
      }
      case 'cook':
        face(worker,Math.PI,dt,'cook')
        if(lane.assistant) {
          lane.assistant.utensil!.visible=true
          face(lane.assistant.model,Math.PI,dt,'cook',.7)
        }
        if(lane.timer>=lane.duration) {
          const primary=lane.ticket?.side!==undefined ? 1 : (lane.ticket?.portions ?? front.portions)-Number(!!lane.assistant)
          if(!lane.sideStage) lane.transferred=0
          if(mintBay && id!==1) {
            for(const treat of lane.treats) {
              treat.children[0].visible=!lane.sideStage
              treat.children[1].visible=lane.sideStage
            }
            for(const treat of lane.secondTreats) {
              treat.children[0].visible=lane.ticket?.side===undefined
              treat.children[1].visible=lane.ticket?.side!==undefined
            }
          }
          const capacity=lane.sideStage || effortId!==0 ? 3 :
            budgetedTrayCapacity(progress,id,progress.levels[id],primary,Boolean(lane.ticket?.instant))
          lane.batch=Math.min(primary,capacity)
          lane.treats.forEach((treat,i) => { treat.visible = i<lane.batch })
          updateBuffer(lane,jobFor(lane),primary-lane.batch)
          if(lane.assistant) {
            lane.assistant.utensil!.visible=false
            lane.secondTray.visible=true
            lane.secondTreats.forEach((treat,i)=>{treat.visible=i===0})
          }
          lane.tray.visible = true
          utensil.visible = false
          setStep(lane,'carry')
        }
        break
      case 'pickup': {
        if(lane.awaitSide) {
          lane.reservations.awaitOven(lane.ticket!,time)
          break
        }
        const job=assignments.get(position)!
        const work={x:job.machine.x+CHEF_OFFSET,z:WORK_Z}
        if(moveBetweenRooms(worker,work,dt,'run',pace*1.18)) {
          if(lane.sideStage) {
            const side=lane.ticket!.side!
            setStep(lane,'cook',quickPreparation(progress,preparationTime(progress,progress.levels[side],0,1,effortId,side),effortId===0,()=>equipmentRoll(lane.ticket!.id,2)))
            break
          }
          const remaining=lane.ticket!.portions-Number(!!lane.assistant)-lane.transferred
          const primary=lane.ticket!.portions-Number(!!lane.assistant)
          const capacity=effortId===0 ? budgetedTrayCapacity(progress,id,progress.levels[id],primary,lane.ticket!.instant) : 3
          lane.batch=Math.min(remaining,capacity)
          lane.treats.forEach((treat,i)=>{treat.visible=i<lane.batch})
          lane.tray.visible=true
          updateBuffer(lane,job,remaining-lane.batch)
          setStep(lane,'carry')
        }
        break
      }
      case 'carry': {
        const job=assignments.get(position)
        const ready=job && job.machine.x!==x?moveBetweenRooms(worker,register,dt,'carry',pace):
          move(worker,register,dt,'carry',[],0,pace)
        const assistantReady=!lane.assistant || (job?.extra?
          moveBetweenRooms(lane.assistant.model,assistantRegister,dt,'carry',walkSpeed(progress,assistEffort),.7):
          move(lane.assistant.model,assistantRegister,dt,'carry',[],.7,walkSpeed(progress,assistEffort)))
        if(ready && assistantReady) setStep(lane,'handoff',serviceSpeed+.24)
        break
      }
      case 'handoff': {
        face(worker,0,dt,'serve')
        if(lane.assistant && lane.secondTray.visible) face(lane.assistant.model,0,dt,'serve',.7)
        const mix = Math.max(0,T.MathUtils.smoothstep(lane.timer/lane.duration,.28,1))
        const secondMix=lane.secondTray.visible?T.MathUtils.smoothstep(lane.timer/lane.duration,.42,1):0
        updateTrays(lane,front,mix,secondMix)
        if(lane.ticket) {
          const ticket=lane.ticket
          const units=Math.floor(mix*lane.batch+1e-8)
          let delivered=lane.reservations.deliverThrough(ticket,front,lane.transferred+units,time)
          if(lane.secondTray.visible && secondMix>=1) {
            delivered=lane.reservations.deliverThrough(ticket,front,1,time,1)
            lane.secondTray.visible=false
            lane.secondTreats[0].visible=false
          }
          front.bubble.dataset.remaining=String(ticket.portions-delivered)
          if(ticket.side!==undefined) {
            front.count.textContent=String(1-Math.min(1,delivered))
            const side=front.bubble.querySelector('.order-side small')
            if(side) side.textContent=String(delivered===2?0:1)
          }
          lane.treats.forEach((treat,i)=>{ treat.visible=i>=units && i<lane.batch })
          if(front.gift && delivered) {
            front.gift.visible=true
            front.gift.children.forEach((portion,i)=>{ portion.visible=i<delivered })
          }
        }
        if(lane.timer>=lane.duration && lane.ticket && lane.reservations.pickupRemaining(lane.ticket,time)) {
          lane.transferred+=lane.batch
          lane.batch=0
          if(lane.ticket.side!==undefined && !lane.assistant) lane.sideStage=lane.awaitSide=true
          lane.tray.visible=false
          lane.step='pickup'
          lane.timer=0
          break
        }
        if(lane.timer>=lane.duration && lane.ticket && lane.reservations.canSettle(lane.ticket,front,time)) {
          const ticket=lane.ticket
          const payment=completeOrder(progress,ticket,position,progress.active,effortId===0)
          lane.reservations.leave(front)
          lane.tray.visible=false
          if(front.gift) {
            front.gift.visible=true
            front.gift.children.forEach((portion,i)=>{portion.visible=i<ticket.portions})
          }
          front.celebrateUntil = time+CELEBRATION_TIME
          front.bubble.hidden=true
          front.bubble.dataset.remaining=''
          front.bubble.dataset.status='В очереди'
          lane.queue.shift()
          lane.departing.push(front)
          if(payment) {
            lane.served++
            if(ticket.side!==undefined) lane.mixedSales++
            if(lane.assistant) lane.splitSales++
            lane.finished.push(time)
            hooks.completed(payment,x,GUEST_Z)
          }
          releaseAssistant(lane)
          const job=assignments.get(position)
          if(payment && job) {
            for(const actor of job.extra?[job.actor,job.extra.actor]:[job.actor]) {
              servedByOperator.set(actor,(servedByOperator.get(actor) ?? 0)+1)
            }
          }
          assignments.delete(position)
          lane.ticket = null
          lane.ready=false
          lane.batch=lane.transferred=0
          lane.sideStage=lane.awaitSide=false
          setStep(lane,'waiting')
        }
        break
      }
    }
    if(front && !front.bubble.hidden) {
      const status = lane.step==='waiting'?'В очереди':lane.step==='taking'?'Приём':
        lane.step==='cook'||lane.step==='to-oven'||lane.step==='pickup'?'Готовится':'Выдача'
      if(front.bubble.dataset.status!==status) front.bubble.dataset.status=status
    }
    if(lane.step==='carry' || (lane.step==='handoff' && lane.timer===0)) updateTrays(lane)
    const shown = (lane.tray.visible ? lane.treats.filter(treat=>treat.visible).length : 0) +
      Number(lane.secondTray.visible && lane.secondTreats[0].visible)
    const state = lane.step+':'+shown
    const ownerLoad=String(effortId===0 && lane.tray.visible ? lane.treats.filter(treat=>treat.visible).length:0)
    if(lane.meter.dataset.ownerLoad!==ownerLoad) lane.meter.dataset.ownerLoad=ownerLoad
    if(lane.meter.dataset.serviceState!==state) lane.meter.dataset.serviceState = state
    const carriers=lane.assistant?'2':'1'
    if(lane.meter.dataset.carriers!==carriers) lane.meter.dataset.carriers=carriers
    lane.meter.hidden = lane.step!=='cook'
    lane.meter.classList.toggle('instant',lane.ticket?.instant===true)
    if(!lane.meter.hidden) {
      const prepared=Math.min(1,lane.timer/lane.duration)
      lane.meter.style.setProperty('--progress',`${prepared*360}deg`)
      if(mintBay) {
        const dish=lane.sideStage || id===1?'waffle':'scoop'
        if(lane.meter.dataset.dish!==dish) lane.meter.dataset.dish=dish
      }
      const label=(mintBay?bay.modules[lane.sideStage?1:id].steps:recipes[id].steps)[productionStep(prepared)]
      if(lane.meter.dataset.operation!==label) lane.meter.dataset.operation=label
    }
    if (!progress.production && lane.dedicated && lane.born>=0) appearance(worker,lane.born)
  }

  const jobFor=(lane:Lane)=>assignments.get(lane.position)

  function updateBuffer(lane:Lane,job:Job|undefined,count:number) {
    if(!job || !count) {
      if(lane.buffer) lane.buffer.visible=false
      return
    }
    if(!lane.buffer) {
      lane.buffer=lane.tray.clone()
      scene.add(lane.buffer)
    }
    lane.buffer.position.set(job.machine.x+.57,DECK_Y+1.16,WORK_Z-.55)
    lane.buffer.rotation.y=0
    lane.buffer.children.forEach((piece,index)=>{piece.visible=index<=count})
    lane.buffer.visible=true
  }

  function updateTrays(lane:Lane,guest?:Guest,transfer=0,secondTransfer=0) {
    updateTray(lane.tray,operator(lane),guest,transfer)
    if(lane.assistant && lane.secondTray.visible) updateTray(lane.secondTray,lane.assistant.model,guest,secondTransfer)
  }

  function updateTray(tray:T.Group,worker:Person,guest?:Guest,transfer=0) {
    worker.grip.localToWorld(handStart.copy(trayOffset))
    carried.copy(handStart)
    if(guest && transfer>0) {
      guest.model.grip.localToWorld(handEnd.copy(receivingOffset))
      carried.lerp(handEnd,transfer)
      carried.y += .19*Math.sin(Math.PI*transfer)
    }
    tray.position.copy(carried)
    tray.rotation.y=worker.root.rotation.y
  }

  function appearance(model:Person,born:number) {
    const blend = born<0 ? 1 : Math.min(1,(time-born)/.58)
    const pulse = blend+Math.sin(blend*Math.PI)*.38
    model.root.scale.setScalar(Math.max(.04,1-(1-pulse)*motion))
    model.root.position.y = DECK_Y+Math.sin(blend*Math.PI)*.27*motion
  }

  function moveToWorkplace(worker:Worker,dt:number,phase=0) {
    const waypoint=worker.route[0]
    if(move(worker.model,waypoint ?? worker.target,dt,waypoint?'run':'walk',[],phase,walkSpeed(progress))) {
      if(waypoint) worker.route.shift()
      else worker.arrived=true
    }
    appearance(worker.model,worker.born)
  }

  return {
    open, setStaff,
    equipOwner(loadout:Loadout) {
      dressOwner(loadout)
      trayColor=equipmentItem(loadout.tool)?.color
      for(const band of toolBands.values()) band.visible=false
      if(trayColor===undefined) return
      if(!trayMaterials.has(trayColor)) trayMaterials.set(trayColor,new T.MeshStandardMaterial({color:trayColor,roughness:.83,flatShading:true}))
      let band=toolBands.get(trayColor)
      if(!band) {
        band=box(machines[0].utensil,trayColor,0,0,.033,.052,.052,.086)
        toolBands.set(trayColor,band)
      }
      band.visible=true
    },
    guestTraffic() {
      return lanes.flatMap(lane=>[...lane.queue,...lane.departing].map(guest=>({
        id:guest.id, lane:lane.position, x:guest.model.root.position.x, z:guest.model.root.position.z,
        phase:lane.departing.includes(guest)?(guest.beyondGate?'outbound':'leaving'):
          guest.approaching?(guest.street?'inbound':'approach'):'queue',
      })))
    },
    servicePositions:()=>lanes.filter(lane=>lane.enabled).map(lane=>({
      position:lane.position, phase:lane.step, ticket:lane.ticket?.id, portions:lane.ticket?.portions,
      machine:jobFor(lane)?.machine.id, ownerLoad:Number(lane.meter.dataset.ownerLoad ?? 0),
      paid:lane.served, mixedSales:lane.mixedSales, splitSales:lane.splitSales, recoveries:lane.recoveries,
    })),
    operatorSales:()=>operators.map(actor=>servedByOperator.get(actor) ?? 0),
    showOwner() { lanes[0].worker.root.visible=true },
    status(id:Station) {
      const lane=lanes[id]
      while(lane.finished.length && lane.finished[0]<=time-60) lane.finished.shift()
      return {
        phase:lane.step,
        portionCount:lane.ticket?.portions ?? 0,
        progress:lane.step==='cook'?Math.min(1,lane.timer/lane.duration):0,
        queue:lane.queue.length,
        crossing:lane.reservations.crossing,
        occupied:lane.reservations.occupied,
        teamReady:[...helpers,...cashiers].filter(worker=>worker.lane===id && worker.arrived).length,
        served:lane.served,
        splitSales:lane.splitSales,
        departing:lane.departing.length,
        perMinute:lane.finished.length,
        recoveries:lane.recoveries,
      }
    },
    tick(dt:number) {
      time += dt
      syncServicePositions()
      if(assignStationChefs(true)) setStaff(true)
      if(staffUpdate!==undefined && !lanes.some(lane=>lane.assistant)) setStaff(staffUpdate)
      if(progress.production) dispatch()
      for(const lane of lanes) {
        if(lane.enabled) tickLane(lane,dt,progress.production?assignments.has(lane.position):lane.id===0 ? ownerLane===0 : lane.dedicated || ownerLane===lane.id)
      }
      if(progress.production) for(const actor of operators) {
        appearance(actor.worker,actor.born)
        if(![...assignments.values()].some(job=>job.actor===actor || job.extra?.actor===actor)) pose(actor.worker,time,'idle',motion,dt)
      }
      const current=lanes[ownerLane]
      const ownerPosition=lanes[0].worker.root.position
      if(!progress.production && current.step==='waiting' && !current.ticket &&
          Math.abs(ownerPosition.x-current.x-CHEF_OFFSET)<.02 && Math.abs(ownerPosition.z-SERVICE_Z)<.02) {
        for(let offset=1;offset<lanes.length;offset++) {
          const candidate=lanes[(ownerLane+offset)%lanes.length]
          const front=candidate.queue[0]?.model.root.position
          if(!candidate.enabled || (candidate.id!==0 && candidate.dedicated) || !front ||
              Math.abs(front.z-GUEST_Z)>.06 || candidate.reservations.crossing) continue
          ownerLane=candidate.id
          break
        }
      }
      for(const assistant of helpers) {
        if(lanes[assistant.lane].assistant===assistant) continue
        if(!assistant.arrived) {
          moveToWorkplace(assistant,dt,.7)
          continue
        }
        assistant.utensil!.visible=false
        face(assistant.model,Math.PI,dt,'idle',.7)
        appearance(assistant.model,assistant.born)
      }
      for(const cashier of cashiers) {
        if(!cashier.arrived) {
          moveToWorkplace(cashier,dt)
          continue
        }
        const step = lanes[cashier.lane].step
        face(cashier.model,0,dt,step==='taking'?'accept':step==='handoff'?'pay':'idle')
        appearance(cashier.model,cashier.born)
      }
      for(let i=retiring.length-1;i>=0;i--) {
        const worker=retiring[i]
        moveToWorkplace(worker,dt)
        const distance=Math.hypot(worker.model.root.position.x-worker.target.x,worker.model.root.position.z-worker.target.z)
        worker.model.root.scale.setScalar(Math.min(1,distance/.48))
        if(worker.arrived) {
          worker.model.root.removeFromParent()
          retiring.splice(i,1)
        }
      }
    },
    productionAt(id:Station) {
      if(!progress.production) return null
      for(const [taskId,job] of assignments) {
        const task=lanes[taskId]
        if(task.step!=='cook') continue
        const extra=job.extra?.machine.id===id && job.machine.id!==id
        if(job.machine.id!==id && !extra) continue
        return {phase:task.step,progress:Math.min(1,task.timer/task.duration),
          portionCount:extra || task.ticket?.side!==undefined?1:(task.ticket?.portions ?? 0)-Number(!!job.extra && job.extra.machine!==job.machine)}
      }
      const phase=lanes[id].step
      return {phase:phase==='cook'?'waiting':phase,progress:0,portionCount:0}
    },
    project() {
      for(const lane of lanes) {
        const moving=String(helpers.filter(worker=>worker.lane===lane.id && !worker.arrived).length+
          cashiers.filter(worker=>worker.lane===lane.id && !worker.arrived).length)
        if(lane.meter.dataset.teamMoving!==moving) lane.meter.dataset.teamMoving=moving
        for(const guest of lane.queue) {
          const {x,y,z} = guest.model.root.position
          hooks.project(guest.bubble,x,y+BUBBLE_HEIGHT,z)
        }
        if (!lane.meter.hidden) {
          const {x,y,z} = operator(lane).root.position
          hooks.project(lane.meter,x,y+1.99,z)
        }
      }
    },
  }
}
