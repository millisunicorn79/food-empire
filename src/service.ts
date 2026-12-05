import * as T from 'three'
import { assignOrder, buffs, completeOrder, guestInterval, portionsFor, preparationTime, registerTime, stationIds, staffForStation, stations, walkSpeed, type Progress, type Station, type Ticket } from './economy.ts'
import { batchRigid, box, cylinder, donut, group } from './models.ts'
import { person, pose, VISITOR_VARIANTS, type Person, type Pose } from './characters.ts'
import { productionStep, recipes, StationReservations, type WorkPhase } from './production.ts'
import { advance, angleToward, DECK_Y, ENTRY_Z, GUEST_Z, LANE_X, QUEUE_GAP, QUEUE_LIMIT, SEPARATION, SERVICE_Z, WORK_Z, type Point } from './routes.ts'

const CHEF_OFFSET = -.58
const OUT_OFFSET = 1.07
const GUEST_OFFSET = -.14
const WALK_SPEED = 2.85
const BUBBLE_HEIGHT = 1.76
const CELEBRATION_TIME = .36
const PAYMENT_TIME = .12
type Guest = {
  model: Person; bubble: HTMLDivElement; count: HTMLElement; gifts: Map<Station,T.Group>; gift?: T.Group; coin: T.Mesh; celebrateUntil: number; born: number; style: number
  portions: number; active: boolean; turning: boolean; phase: number
}
type Worker = { model: Person; lane: Station; born: number; target: Point; utensil?: T.Group }
type Lane = {
  id: Station; x: number; queue: Guest[]; departing: Guest[]
  spawnIn: number; worker: Person; tray: T.Group; treats: T.Group[]; meter: HTMLDivElement
  step: WorkPhase; timer: number; duration: number; ticket: Ticket | null; born: number; utensil: T.Group
  reservations: StationReservations<Guest>; finished: number[]; served: number; recoveries: number
}

type Hooks = {
  project: (node: HTMLElement,x:number,y:number,z:number) => void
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
    return { utensil,id,x,worker,tray,treats,meter,queue:[],departing:[],spawnIn:guestInterval(progress),step:'waiting',timer:0,duration:1,ticket:null,born:-1, reservations:new StationReservations<Guest>(id),finished:[],served:0,recoveries:0 }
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
      guest = {model,bubble,count:bubble.querySelector('b')!,gifts:new Map(),coin,portions:1,active:false,turning:false,phase:style*.61,celebrateUntil:0,born:0,style}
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
    const root = guest.model.root
    root.position.set(lane.x+GUEST_OFFSET,DECK_Y,warm ? GUEST_Z+lane.queue.length*QUEUE_GAP : ENTRY_Z)
    root.rotation.y = Math.PI
    root.scale.setScalar(warm || !motion ? 1 : .15)
    root.visible = true
    guest.born = warm ? -1 : time
    guest.coin.visible = false
    guest.portions = portionsFor(progress,progress.levels[lane.id],Math.random())
    guest.count.textContent = String(guest.portions)
    guest.bubble.hidden = false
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
  function assignTeam(type:'chefs'|'cashiers', animate:boolean) {
    const team = type==='chefs' ? helpers : cashiers
    const active = stationIds.filter(id=>progress.levels[id]>0)
    const prepSlots = [[.52,WORK_Z],[1.28,WORK_Z],[1.55,WORK_Z-.78]]
    const counterSlots = [[.54,-.84],[1.27,-.78],[1.55,.04]]
    const wanted = active.flatMap(lane=>Array.from({length:Math.min(3,staffForStation(progress,lane,type))},(_,slot)=>{
      const [x,z]=(type==='chefs'?prepSlots:counterSlots)[slot]
      return {lane,x:LANE_X[lane]+x,z}
    }))
    // Keep occupied places on unlock. New assignments enter at their reserved
    // workplace instead of cutting through another station's transport aisle.
    const frontier = wanted.filter(target=>!team.some(worker=>worker.target.x===target.x && worker.target.z===target.z))
    const unassigned = team.filter(worker=>!wanted.some(target=>worker.target.x===target.x && worker.target.z===target.z))
    for(const target of frontier) {
      let worker=unassigned.shift()
      if(!worker) {
        const model=person(scene,team.length+3,type==='chefs'?'helper':'cashier')
        worker={model,lane:target.lane,born:-1,target,utensil:type==='chefs'?spatula(model):undefined}
        team.push(worker)
      }
      worker.lane=target.lane
      worker.target=target
      worker.born=animate?time:-1
      const root=worker.model.root
      root.position.set(target.x,DECK_Y,target.z)
      root.rotation.y=type==='chefs'?Math.PI:0
      root.scale.setScalar(animate && motion?.15:1)
    }
  }

  function setStaff(animate = false) {
    assignTeam('chefs',animate)
    assignTeam('cashiers',animate)
  }
  function open(id:Station, animate = false) {
    const lane = lanes[id]
    lane.worker.root.visible = true
    if(animate && motion) lane.worker.root.scale.setScalar(.15)
    lane.born = animate ? time : -1
    lane.spawnIn = guestInterval(progress)
    for(let i=0;i<(id===0?4:2);i++) spawn(lane,true)
    setStaff(animate)
  }
  for(const id of stationIds) if(progress.levels[id]>0) open(id)

  function setStep(lane:Lane, step:WorkPhase, duration = 1) {
    if(step!=='waiting' && step!=='taking' && (!lane.ticket || !lane.reservations.advance(lane.ticket,step,time))) return
    lane.step = step
    lane.duration = duration
    lane.timer = 0
  }
  function tickLane(lane:Lane, dt:number) {
    const {id,x,worker} = lane
    const interrupted=lane.reservations.expire(time)
    if(interrupted) {
      lane.recoveries++
      lane.tray.visible=false
      interrupted.guest.bubble.classList.remove('ordering')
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
      const exit = ENTRY_Z+.72
      const target = guest.turning ? {x:x+OUT_OFFSET,z:exit} : {x:x+OUT_OFFSET,z:GUEST_Z}
      const arrived = move(guest.model,target,dt,'leave',positions,guest.phase,2.95)
      if(guest.turning) root.scale.setScalar(1-.85*T.MathUtils.smoothstep(root.position.z,exit-.52,exit)*motion)
      if(!arrived) continue
      if(!guest.turning) { guest.turning=true; lane.reservations.clearCrossing(guest); continue }
      root.visible=false
      guest.active=false
    }
    lane.departing = lane.departing.filter(g=>g.active)

    let firstReady = false
    for(let i=0;i<lane.queue.length;i++) {
      const guest = lane.queue[i]
      const arriving = guest.born>=0 && time-guest.born<.40
      const reached = move(guest.model,{x:x+GUEST_OFFSET,z:GUEST_Z+i*QUEUE_GAP},dt,arriving?'run':'walk',positions,guest.phase)
      if(guest.born>=0) guest.model.root.scale.setScalar(1-.85*(1-T.MathUtils.smoothstep(time-guest.born,0,.30))*motion)
      if(reached) face(guest.model,Math.PI,dt,i===0 && lane.step==='handoff'?'accept':'idle',guest.phase)
      if(i===0) firstReady = reached
    }
    const front = lane.queue[0]
    const frontMovedOut = !lane.reservations.crossing
    const atEntry = positions.some(p=>Math.hypot(p.x-(x+GUEST_OFFSET),p.z-ENTRY_Z)<SEPARATION+.08)
    lane.spawnIn -= dt
    if(lane.spawnIn<=0 && lane.queue.length<QUEUE_LIMIT && !atEntry) {
      spawn(lane)
      lane.spawnIn = guestInterval(progress)
    }

    const stationChefs = helpers.filter(helper=>helper.lane===id).length
    const stationCashiers = cashiers.filter(cashier=>cashier.lane===id).length
    const serviceSpeed = registerTime(stationCashiers)
    const register = {x:x+CHEF_OFFSET,z:SERVICE_Z}
    const pace = walkSpeed(progress)
    lane.timer += dt
    lane.utensil.visible = lane.step==='cook'
    switch(lane.step) {
      case 'waiting':
        if(move(worker,register,dt,'walk',[],0,pace) && firstReady && frontMovedOut && front) {
          lane.ticket ??= assignOrder(progress,id,id,front.portions,progress.active,Math.random)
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
        if(move(worker,{x:register.x,z:WORK_Z},dt,'walk',[],0,pace)) {
          setStep(lane,'cook',lane.ticket?.instant ? .08 : preparationTime(progress,progress.levels[id],stationChefs,front.portions))
        }
        break
      case 'cook':
        face(worker,Math.PI,dt,'cook')
        if(lane.timer>=lane.duration) {
          lane.treats.forEach((treat,i) => { treat.visible = i<(lane.ticket?.portions ?? front.portions) })
          lane.tray.visible = true
          lane.utensil.visible = false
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
    if (lane.born>=0) appearance(worker,lane.born)
  }

  function updateTray(lane:Lane, guest?:Guest, transfer=0) {
    lane.worker.grip.localToWorld(handStart.copy(trayOffset))
    carried.copy(handStart)
    if(guest && transfer>0) {
      guest.model.grip.localToWorld(handEnd.copy(receivingOffset))
      carried.lerp(handEnd,transfer)
      carried.y += .19*Math.sin(Math.PI*transfer)
    }
    lane.tray.position.copy(carried)
    lane.tray.rotation.y=lane.worker.root.rotation.y
  }

  function appearance(model:Person,born:number) {
    const blend = born<0 ? 1 : Math.min(1,(time-born)/.58)
    const pulse = blend+Math.sin(blend*Math.PI)*.38
    model.root.scale.setScalar(Math.max(.04,1-(1-pulse)*motion))
    model.root.position.y = DECK_Y+Math.sin(blend*Math.PI)*.27*motion
  }

  return {
    open, setStaff,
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
        served:lane.served,
        perMinute:lane.finished.length,
        recoveries:lane.recoveries,
      }
    },
    tick(dt:number) {
      time += dt
      for(const lane of lanes) if(progress.levels[lane.id]>0) tickLane(lane,dt)
      for(const assistant of helpers) {
        const cooking = lanes[assistant.lane].step==='cook'
        assistant.utensil!.visible = cooking
        face(assistant.model,Math.PI,dt,cooking?'cook':'idle',.7)
        appearance(assistant.model,assistant.born)
      }
      for(const cashier of cashiers) {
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
          const {x,y,z} = lane.worker.root.position
          hooks.project(lane.meter,x,y+1.99,z)
        }
      }
    },
  }
}
