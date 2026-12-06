import * as T from 'three'
import { assignOrder, buffs, completeOrder, guestInterval, portionsFor, preparationTime, registerDuration, stationCapacity, stationIds, staffForStation, stations, walkSpeed, type Progress, type Station, type Ticket } from './economy.ts'
import { batchRigid, box, cylinder, donut, group } from './models.ts'
import { person, pose, VISITOR_VARIANTS, type Person, type Pose } from './characters.ts'
import { productionStep, recipes, StationReservations, type WorkPhase } from './production.ts'
import { advance, angleToward, DECK_Y, ENTRY_Z, GUEST_Z, LANE_X, QUEUE_GAP, SEPARATION, SERVICE_Z, WORK_Z, type Point } from './routes.ts'

const CHEF_OFFSET = -.58
const OUT_OFFSET = 1.07
const GUEST_OFFSET = -.14
const WALK_SPEED = 2.85
const GATE_Z = ENTRY_Z+.76
const streetEnd = 8.6
const BUBBLE_HEIGHT = 1.76
const CELEBRATION_TIME = .36
const PAYMENT_TIME = .12
type Guest = {
  model: Person; bubble: HTMLDivElement; count: HTMLElement; gifts: Map<Station,T.Group>; gift?: T.Group; coin: T.Mesh; celebrateUntil: number; id: number; style: number
  portions: number; active: boolean; turning: boolean; phase: number; approaching:boolean; beyondGate:boolean; pace:number
}
type Worker = { model: Person; lane: Station; born: number; target: Point; arrived: boolean; utensil?: T.Group }
type Lane = {
  id: Station; x: number; enabled: boolean; dedicated: boolean; queue: Guest[]; departing: Guest[]
  spawnIn: number; worker: Person; tray: T.Group; treats: T.Group[]; meter: HTMLDivElement
  step: WorkPhase; timer: number; duration: number; ticket: Ticket | null; born: number; utensil: T.Group
  reservations: StationReservations<Guest>; finished: number[]; served: number; recoveries: number
}

type Hooks = {
  project: (node: HTMLElement,x:number,y:number,z:number) => void
  streetEnd?: () => number
  completed: (reward: {amount:number;tip:number;perfect:boolean},x:number,z:number) => void
}
export function createService(scene:T.Scene, overlay:HTMLElement, progress:Progress, hooks:Hooks, motion:number) {
  let sequence = 0
  const guestPool: Guest[] = []
  let time = 0
  const helpers: Worker[] = []
  const cashiers: Worker[] = []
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

  const lanes: Lane[] = stationIds.map(id => {
    const x = LANE_X[id]
    const worker = person(scene,id+1,id===0?'owner':'chef')
    worker.root.position.set(x+CHEF_OFFSET,DECK_Y,SERVICE_Z)
    worker.root.visible = progress.levels[id]>0
    const meter = document.createElement('div')
    meter.className = 'meter'
    meter.dataset.station = String(id)
    meter.hidden = true
    overlay.append(meter)
    const tray = group(scene)
    cylinder(tray,0xffe7b6,0,-.013,0,.235,.034,.18)
    const treats = Array.from({length:3},(_,i) => {
      const treat = donut(tray,((i%3)-1)*.111,.044+Math.floor(i/3)*.035,(i%2-.5)*.10,.066,stations[id].color)
      treat.rotation.x = -Math.PI/2
      batchRigid(treat,true)
      return treat
    })
    tray.visible = false
    const utensil = spatula(worker)
    return { utensil,id,x,worker,tray,treats,meter,enabled:false,dedicated:id===0 || !progress.journey,queue:[],departing:[],spawnIn:guestInterval(progress),step:'waiting',timer:0,duration:1,ticket:null,born:-1, reservations:new StationReservations<Guest>(id),finished:[],served:0,recoveries:0 }
  })

  function spawn(lane:Lane, warm = false) {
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
      guest = {model,bubble,count:bubble.querySelector('b')!,gifts:new Map(),coin,portions:1,active:false,turning:false,approaching:false,beyondGate:false,pace:WALK_SPEED,phase:style*.61,celebrateUntil:0,id:0,style}
      guestPool.push(guest)
    }
    if(guest.gift) guest.gift.visible=false
    const selected = guest.gifts.get(lane.id)
    if(selected) guest.gift = selected
    else {
      const gift = group(guest.model.grip,0,.012,.06)
      gift.rotation.x = -.62
      for(let i=0;i<3;i++) {
        const portion = donut(gift,(i-1)*.11,.055*i,-.028*i,.075,stations[lane.id].color)
        batchRigid(portion,true)
      }
      guest.gifts.set(lane.id,gift)
      guest.gift=gift
    }
    guest.bubble.dataset.station = String(lane.id)
    guest.bubble.dataset.flavor = String(lane.id)
    guest.bubble.title = stations[lane.id].subtitle
    guest.bubble.dataset.status = 'В очереди'
    guest.bubble.dataset.remaining = ''
    const root = guest.model.root
    const entrance=lane.x+GUEST_OFFSET
    const offset=(style%2===0?-.48:.48)
    root.position.set(warm?entrance:entrance+offset,warm?DECK_Y:0,
      warm ? GUEST_Z+lane.queue.length*QUEUE_GAP : hooks.streetEnd?.() ?? streetEnd)
    guest.approaching=!warm
    guest.beyondGate=false
    guest.pace=WALK_SPEED*(.93+(style%7)*.025)
    root.rotation.y = Math.PI
    root.scale.setScalar(1)
    root.visible = true
    guest.id=sequence
    guest.coin.visible = false
    guest.portions = portionsFor(progress,progress.levels[lane.id],Math.random(),lane.id)
    guest.count.textContent = String(guest.portions)
    guest.bubble.hidden = !warm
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
  let ownerLane:Station=0
  const operator = (lane:Lane) => lane.dedicated ? lane.worker : lanes[0].worker
  const toolFor = (lane:Lane) => lane.dedicated ? lane.utensil : lanes[0].utensil
  function assignTeam(type:'chefs'|'cashiers', animate:boolean) {
    const team = type==='chefs' ? helpers : cashiers
    const active = stationIds.filter(id=>lanes[id].enabled)
    const prepSlots = [[.52,WORK_Z],[1.28,WORK_Z],[1.55,WORK_Z-.78]]
    const counterSlots = [[.54,-.84],[1.27,-.78],[1.55,.04]]
    let drivers=type==='chefs' && progress.journey?active.filter(id=>id!==0 && lanes[id].dedicated).length:0
    const wanted = active.flatMap(lane=>{
      const count=staffForStation(progress,lane,type)
      const reassigned=Math.min(count,drivers)
      drivers-=reassigned
      return Array.from({length:Math.min(3,count-reassigned)},(_,slot)=>{
        const [x,z]=(type==='chefs'?prepSlots:counterSlots)[slot]
        return {lane,x:LANE_X[lane]+x,z}
      })
    })
    // Keep existing workplaces. New arrivals approach within their assigned lane.
    const frontier = wanted.filter(target=>!team.some(worker=>worker.target.x===target.x && worker.target.z===target.z))
    const unassigned = team.filter(worker=>!wanted.some(target=>worker.target.x===target.x && worker.target.z===target.z))
    for(const target of frontier) {
      let worker=unassigned.shift()
      if(!worker) {
        const model=person(scene,team.length+3,type==='chefs'?'helper':'cashier')
        worker={model,lane:target.lane,born:-1,target,arrived:true,utensil:type==='chefs'?spatula(model):undefined}
        team.push(worker)
      }
      worker.lane=target.lane
      worker.target=target
      worker.born=animate?time:-1
      worker.arrived=!animate
      const root=worker.model.root
      root.position.set(target.x,DECK_Y,animate?WORK_Z-1.6:target.z)
      root.rotation.y=type==='chefs'?Math.PI:0
      root.scale.setScalar(animate && motion?.15:1)
    }
    for(const worker of unassigned) {
      worker.model.root.removeFromParent()
      team.splice(team.indexOf(worker),1)
    }
  }

  function setStaff(animate = false) {
    assignTeam('chefs',animate)
    assignTeam('cashiers',animate)
  }
  function assignStationChefs(animate:boolean) {
    if(!progress.journey) return false
    const maximum=progress.chefs+Math.floor((progress.global+5)/10)
    let available=maximum-lanes.filter(lane=>lane.id!==0 && lane.dedicated).length
    let changed=false
    for(const lane of lanes) {
      if(!available || lane.id===0 || lane.dedicated || !lane.enabled || lane.step!=='waiting' || lane.ticket) continue
      if(ownerLane===lane.id) ownerLane=0
      lane.dedicated=true
      lane.worker.root.visible=true
      lane.born=animate?time:-1
      lane.worker.root.position.z=animate?WORK_Z-1.6:SERVICE_Z
      lane.worker.root.scale.setScalar(animate?.15:1)
      available--
      changed=true
    }
    return changed
  }
  function open(id:Station, animate = false) {
    const lane = lanes[id]
    if(lane.enabled) return
    lane.enabled=true
    lane.worker.root.visible = lane.dedicated
    if(animate && motion) lane.worker.root.scale.setScalar(.15)
    lane.born = animate ? time : -1
    lane.spawnIn = guestInterval(progress)
    for(let i=0;i<(progress.journey?1:id===0?4:2);i++) spawn(lane,!progress.journey)
    assignStationChefs(animate)
    setStaff(animate)
  }
  for(const id of stationIds) if(progress.levels[id]>0) open(id)

  function setStep(lane:Lane, step:WorkPhase, duration = 1) {
    if(step!=='waiting' && step!=='taking' && (!lane.ticket || !lane.reservations.advance(lane.ticket,step,time))) return
    lane.step = step
    lane.duration = duration
    lane.timer = 0
  }
  function tickLane(lane:Lane, dt:number, onDuty:boolean) {
    const {id,x} = lane
    const worker=operator(lane), utensil=toolFor(lane)
    const interrupted=lane.reservations.expire(time)
    if(interrupted) {
      lane.recoveries++
      lane.tray.visible=false
      interrupted.guest.bubble.classList.remove('ordering')
      if(interrupted.guest.gift) interrupted.guest.gift.visible=false
      interrupted.guest.bubble.dataset.remaining=''
      setStep(lane,'waiting')
      // Retain the unpaid ticket and its agreed price and portions on retry.
    }
    const all = [...lane.queue,...lane.departing]
    const positions = all.map(g=>g.model.root.position)
    for (const guest of lane.departing) {
      const root = guest.model.root
      if(time<guest.celebrateUntil) {
        const elapsed = CELEBRATION_TIME-(guest.celebrateUntil-time)
        const paying = elapsed<PAYMENT_TIME
        guest.coin.visible = paying
        root.position.y = DECK_Y+(paying?0:Math.sin((elapsed-PAYMENT_TIME)/(CELEBRATION_TIME-PAYMENT_TIME)*Math.PI)*.07*motion)
        face(guest.model,paying?Math.PI:Math.PI*.73,dt,paying?'pay':'joy',guest.phase)
        continue
      }
      guest.coin.visible=false
      root.position.y = DECK_Y
      const exitX=Math.min(x+OUT_OFFSET,3.77)
      const target = !guest.turning ? {x:exitX,z:GUEST_Z}
        : !guest.beyondGate ? {x:exitX,z:GATE_Z}
        : {x:exitX,z:hooks.streetEnd?.() ?? streetEnd}
      const arrived = move(guest.model,target,dt,'leave',guest.beyondGate?[]:positions,guest.phase,guest.pace)
      root.position.y=DECK_Y*(1-T.MathUtils.smoothstep(root.position.z,GATE_Z, GATE_Z+.5))
      if(!arrived) continue
      if(!guest.turning) { guest.turning=true; lane.reservations.clearCrossing(guest); continue }
      if(!guest.beyondGate) { guest.beyondGate=true; continue }
      root.visible=false
      guest.active=false
    }
    lane.departing = lane.departing.filter(g=>g.active)

    let firstReady = false
    for(let i=0;i<lane.queue.length;i++) {
      const guest = lane.queue[i]
      const entrance= x+GUEST_OFFSET
      if(guest.approaching) {
        if(move(guest.model,{x:entrance,z:GATE_Z},dt,'walk',positions,guest.phase,guest.pace)) guest.approaching=false
        guest.model.root.position.y=DECK_Y*(1-T.MathUtils.smoothstep(guest.model.root.position.z,GATE_Z,GATE_Z+.5))
        continue
      }
      const reached = move(guest.model,{x:entrance,z:GUEST_Z+i*QUEUE_GAP},dt,'walk',positions,guest.phase,guest.pace)
      if(reached) guest.bubble.hidden=false
      if(reached) face(guest.model,Math.PI,dt,i===0 && lane.step==='handoff'?'accept':'idle',guest.phase)
      if(i===0) firstReady = reached
    }
    const front = lane.queue[0]
    const frontMovedOut = !lane.reservations.crossing
    const atEntry = lane.queue.some(guest=>guest.approaching) || positions.some(p=>Math.hypot(p.x-(x+GUEST_OFFSET),p.z-GATE_Z)<SEPARATION+.08)
    lane.spawnIn -= dt
    if(lane.spawnIn<=0 && lane.queue.length<stationCapacity(progress,id) && !atEntry) {
      spawn(lane)
      lane.spawnIn = guestInterval(progress)
    }

    if(!onDuty) return
    const stationChefs = helpers.filter(helper=>helper.lane===id && helper.arrived).length
    const stationCashiers = cashiers.filter(cashier=>cashier.lane===id && cashier.arrived).length
    const effortId=worker===lanes[0].worker?0:id
    const serviceSpeed = registerDuration(progress,effortId,stationCashiers)
    const register = {x:x+CHEF_OFFSET,z:SERVICE_Z}
    const pace = walkSpeed(progress,effortId)
    lane.timer += dt
    utensil.visible = lane.step==='cook'
    switch(lane.step) {
      case 'waiting':
        const position=worker.root.position
        const betweenLanes=Math.abs(position.x-register.x)>.02
        const transferZ=WORK_Z-1.6
        const target=betweenLanes
          ? {x:Math.abs(position.z-transferZ)>.015?position.x:register.x,z:transferZ}
          : register
        if(move(worker,target,dt,'walk',[],0,pace) && !betweenLanes && firstReady && frontMovedOut && front) {
          lane.ticket ??= assignOrder(progress,id,id,front.portions,progress.active,Math.random,front.id)
          if(!lane.ticket || !lane.reservations.begin(lane.ticket,front,time)) break
          front.bubble.classList.add('ordering')
          setStep(lane,'taking',serviceSpeed)
        }
        break
      case 'taking':
        face(worker,0,dt,stationCashiers?'idle':'accept')
        if(lane.timer>=lane.duration) setStep(lane,'to-oven')
        break
      case 'to-oven':
        if(move(worker,{x:register.x,z:WORK_Z},dt,pace>=2.8?'run':'walk',[],0,pace)) {
          setStep(lane,'cook',lane.ticket?.instant ? .08 : preparationTime(progress,progress.levels[id],stationChefs,front.portions,effortId))
        }
        break
      case 'cook':
        face(worker,Math.PI,dt,'cook')
        if(lane.timer>=lane.duration) {
          lane.treats.forEach((treat,i) => { treat.visible = i<(lane.ticket?.portions ?? front.portions) })
          lane.tray.visible = true
          utensil.visible = false
          setStep(lane,'carry')
        }
        break
      case 'carry':
        if(move(worker,register,dt,'carry',[],0,pace)) setStep(lane,'handoff',serviceSpeed+.24)
        break
      case 'handoff': {
        face(worker,0,dt,'serve')
        const mix = Math.max(0,T.MathUtils.smoothstep(lane.timer/lane.duration,.28,1))
        updateTray(lane,front,mix)
        if(lane.ticket) {
          const ticket=lane.ticket
          const delivered=lane.reservations.deliverThrough(ticket,front,Math.floor(mix*ticket.portions+1e-8),time)
          front.bubble.dataset.remaining=String(ticket.portions-delivered)
          lane.treats.forEach((treat,i)=>{ treat.visible=i>=delivered && i<ticket.portions })
          if(front.gift && delivered) {
            front.gift.visible=true
            front.gift.children.forEach((portion,i)=>{ portion.visible=i<delivered })
          }
        }
        if(lane.timer>=lane.duration && lane.ticket && lane.reservations.canSettle(lane.ticket,front,time)) {
          const ticket=lane.ticket
          const payment=completeOrder(progress,ticket,id,progress.active)
          lane.reservations.leave(front)
          lane.tray.visible=false
          if(front.gift) {
            front.gift.visible=true
            front.gift.children.forEach((portion,i)=>{portion.visible=i<ticket.portions})
          }
          front.celebrateUntil = time+CELEBRATION_TIME
          front.bubble.hidden=true
          lane.queue.shift()
          lane.departing.push(front)
          if(payment) {
            lane.served++
            lane.finished.push(time)
            hooks.completed(payment,x,GUEST_Z)
          }
          lane.ticket = null
          setStep(lane,'waiting')
        }
        break
      }
    }
    if(front && !front.bubble.hidden) {
      const status = lane.step==='waiting'?'В очереди':lane.step==='taking'?'Приём':
        lane.step==='cook'||lane.step==='to-oven'?'Готовится':'Выдача'
      if(front.bubble.dataset.status!==status) front.bubble.dataset.status=status
    }
    if(lane.step==='carry' || (lane.step==='handoff' && lane.timer===0)) updateTray(lane)
    const shown = lane.tray.visible ? lane.treats.reduce((sum,treat)=>sum+Number(treat.visible),0) : 0
    const state = lane.step+':'+shown
    if(lane.meter.dataset.serviceState!==state) lane.meter.dataset.serviceState = state
    lane.meter.hidden = lane.step!=='cook'
    lane.meter.classList.toggle('instant',lane.ticket?.instant===true)
    if(!lane.meter.hidden) {
      const prepared=Math.min(1,lane.timer/lane.duration)
      lane.meter.style.setProperty('--progress',`${prepared*360}deg`)
      const label=recipes[id].steps[productionStep(prepared)]
      if(lane.meter.dataset.operation!==label) lane.meter.dataset.operation=label
    }
    if (lane.dedicated && lane.born>=0) appearance(worker,lane.born)
  }

  function updateTray(lane:Lane, guest?:Guest, transfer=0) {
    operator(lane).grip.localToWorld(handStart.copy(trayOffset))
    carried.copy(handStart)
    if(guest && transfer>0) {
      guest.model.grip.localToWorld(handEnd.copy(receivingOffset))
      carried.lerp(handEnd,transfer)
      carried.y += .19*Math.sin(Math.PI*transfer)
    }
    lane.tray.position.copy(carried)
    lane.tray.rotation.y=operator(lane).root.rotation.y
  }

  function appearance(model:Person,born:number) {
    const blend = born<0 ? 1 : Math.min(1,(time-born)/.58)
    const pulse = blend+Math.sin(blend*Math.PI)*.38
    model.root.scale.setScalar(Math.max(.04,1-(1-pulse)*motion))
    model.root.position.y = DECK_Y+Math.sin(blend*Math.PI)*.27*motion
  }

  return {
    open, setStaff,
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
        perMinute:lane.finished.length,
        recoveries:lane.recoveries,
      }
    },
    tick(dt:number) {
      time += dt
      if(assignStationChefs(true)) setStaff(true)
      for(const lane of lanes) {
        if(lane.enabled) tickLane(lane,dt,lane.id===0 ? ownerLane===0 : lane.dedicated || ownerLane===lane.id)
      }
      const current=lanes[ownerLane]
      const ownerPosition=lanes[0].worker.root.position
      if(current.step==='waiting' && !current.ticket &&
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
        if(!assistant.arrived) {
          assistant.arrived=move(assistant.model,assistant.target,dt)
          appearance(assistant.model,assistant.born)
          continue
        }
        const cooking = lanes[assistant.lane].step==='cook'
        assistant.utensil!.visible = cooking
        face(assistant.model,Math.PI,dt,cooking?'cook':'idle',.7)
        appearance(assistant.model,assistant.born)
      }
      for(const cashier of cashiers) {
        if(!cashier.arrived) {
          cashier.arrived=move(cashier.model,cashier.target,dt)
          appearance(cashier.model,cashier.born)
          continue
        }
        const step = lanes[cashier.lane].step
        face(cashier.model,0,dt,step==='taking'?'accept':step==='handoff'?'pay':'idle')
        appearance(cashier.model,cashier.born)
      }
    },
    project() {
      for(const lane of lanes) {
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
