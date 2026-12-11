import { bay } from './bay.ts'
import { bayFixture, bayPortion } from './bay-models.ts'
import { profileWorld, profiling } from './performance.ts'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { StartupError } from './startup-error.ts'
import { bakedDonut, batchRigid, box, cylinder, donut, group, mesh, oval, sign } from './models.ts'
import { stations, stationIds, type Station } from './economy.ts'
import { COUNTER_Z, DECK_Y, EXTRA_COUNTER_X, LANE_X, OVEN_Z } from './routes.ts'
import { createPier } from './pier.ts'
import { productionStep, type WorkPhase } from './production.ts'

const rounded = new RoundedBoxGeometry(1,1,1,1,.14)
const curved = (g:T.Group,color:number,x:number,y:number,z:number,w:number,h:number,d:number) =>
  mesh(g,rounded,color,x,y,z,w,h,d)
const glass = new T.MeshPhysicalMaterial({
  color:0xbbf2e7, transparent:true, opacity:.27, roughness:.25, metalness:.02, depthWrite:false,
})
const glassPanel = new T.BoxGeometry()
function pane(parent:T.Group,x:number,y:number,z:number,w:number,h:number,d:number) {
  const panel=new T.Mesh(glassPanel,glass)
  panel.position.set(x,y,z)
  panel.scale.set(w,h,d)
  parent.add(panel)
  return panel
}

export function createWorld(host: HTMLElement, mintBay=false) {
  let renderer:T.WebGLRenderer
  try {
    renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  } catch (cause) {
    throw new StartupError('webgl', cause)
  }
  let shaderError: Error | undefined
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    const log = [gl.getProgramInfoLog(program),gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment)]
      .filter(Boolean).join('\n')
    shaderError = new Error(log || 'WebGL shader compilation failed')
  }
  const nativeRatio=Math.min(window.devicePixelRatio || 1, 1.5)
  const ratios=[nativeRatio,Math.min(nativeRatio,.85),Math.min(nativeRatio,.60),Math.min(nativeRatio,.45)]
  let quality=0, windowStart=0, windowFrames=0, goodWindows=0
  let frameNumber=0, shadowFrame=-2, shadowAt=-Infinity
  renderer.setPixelRatio(nativeRatio)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.outputColorSpace = T.SRGBColorSpace
  host.append(renderer.domElement)
  if(profiling) profileWorld(()=>{
    const materials=new Set<T.Material>()
    scene.traverseVisible(node=>{
      if(node instanceof T.Mesh) for(const material of Array.isArray(node.material)?node.material:[node.material]) materials.add(material)
    })
    return {calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,...renderer.info.memory,
      materials:materials.size,pixelRatio:renderer.getPixelRatio()}
  })
  const scene = new T.Scene()
  scene.background = new T.Color(0x86d8d6)
  scene.add(new T.HemisphereLight(0xfff8ea,0x8c9bbb,2.24))
  const sun = new T.DirectionalLight(0xffe9cf,1.9)
  sun.position.set(-7,13,7)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024,1024)
  Object.assign(sun.shadow.camera,{ left:-14,right:14,top:14,bottom:-14,near:1,far:34 })
  sun.shadow.normalBias = .035
  sun.shadow.radius = 3
  sun.shadow.bias = -.00025
  scene.add(sun)
  const camera = new T.OrthographicCamera()
  let zoomed = false
  let dirty = true
  function resize() {
    const { clientWidth:w,clientHeight:h } = host
    if (!w || !h) return
    const aspect = w/h
    const target = new T.Vector3(0, .35, 3.25)
    const elevation = T.MathUtils.degToRad(52)
    camera.position.set(target.x, target.y+25*Math.sin(elevation), target.z-25*Math.cos(elevation))
    camera.lookAt(target)
    const scale = zoomed ? .92 : 1
    const width = Math.max(13.2, 15.4*aspect)*scale
    camera.left = -width/2
    camera.right = width/2
    camera.top = width/aspect/2
    camera.bottom = -width/aspect/2
    camera.updateProjectionMatrix()
    renderer.setSize(w,h)
    dirty = true
  }
  new ResizeObserver(resize).observe(host)
  resize()

  const animatePier = createPier(scene,mintBay)

  let extraCounter:T.Group|undefined
  function openExtraCounter() {
    if(extraCounter) return
    extraCounter=group(scene,EXTRA_COUNTER_X,DECK_Y,COUNTER_Z)
    curved(extraCounter,0x966049,0,.43,0,.55,.85,1.04)
    curved(extraCounter,0xffd7a0,0,.869,.014,.66,.13,1.22)
    box(extraCounter,0xf18aab,0,.45,.526,.49,.66,.041)
    box(extraCounter,0xf6d8a4,-.14,.005,1.13,.50,.006,.073)
    batchRigid(extraCounter,true)
    sign(extraCounter,'ВЫДАЧА',0,.47,.552,.46,.17)
    dirty=true
  }

  const equipment = stationIds.map(i => {
    const x = LANE_X[i]
    const station = mintBay ? bay.modules[i] : stations[i]
    const color = station.color
    const fixtures = group(scene,x,DECK_Y,0)
    const stand = group(fixtures,0,0,COUNTER_Z)
    const register = counter(stand,2.4,color)
    sign(stand,i===0?'ВЫДАЧА':station.title.toUpperCase(),0,.5,.55,1.4,.34)
    sign(stand,'ВЫДАЧА',0,.52,-.53,1.35,.32).rotation.y = Math.PI
    const oven = group(fixtures,0,0,OVEN_Z)
    const cooking = group(oven,.57,1.065,.08)
    const pan = cylinder(cooking,0x51474f,0,0,0,.273,.075,.246)
    pan.receiveShadow=true
    const light = new T.Mesh(new T.BoxGeometry(.61,.13,.025),new T.MeshBasicMaterial({color:0xffad5f}))
    light.position.set(-.37,1.084,-.605)
    oven.add(light)
    const batch = [0,1,2].map(n=>[0xf2b65f,color].map(frosting=>{
      if(mintBay) return bayPortion(cooking,(n-1)*.142,.052,(n%2-.5)*.123,.059,i,frosting===color)
      const portion=bakedDonut(cooking,(n-1)*.142,.052,(n%2-.5)*.123,.059,frosting,true)
      portion.rotation.x=-Math.PI/2
      return portion
    }))
    const steam = group(cooking)
    const bubbles=[0,1,2].map(n=>oval(steam,0xffe6c6,(n-1)*.14,.12,.02,.031,.052,.025))
    cooking.visible=false
    light.visible=false
    const variants = new Map<number,T.Group>()
    const standard = group(oven)
    if(mintBay) bayFixture(standard,i,0)
    else buildOven(standard,color,0)
    batchRigid(standard,true)
    variants.set(0,standard)
    const mat = group(stand,0,0,.98)
    box(mat,0xb98562,0,.008,0,1.35,.014,.61)
    box(mat,0xf5c996,0,.018,0,1.28,.013,.54)
    box(mat,color,0,.029,0,1.17,.012,.39)
    const pad = group(scene,x,DECK_Y,OVEN_Z)
    box(pad,0xd4a374,0,.014,0,2.64,.025,1.65)
    for(const dx of [-1.25,1.25]) box(pad,0xf8d4a0,dx,.032,0,.05,.024,1.57)
    for(const dz of [-.78,.78]) box(pad,0xf8d4a0,0,.032,dz,2.53,.024,.05)
    const crate = group(pad,0,0,-.06)
    box(crate,0xbb865f,0,.37,0,1.14,.73,.75)
    for(const y of [.15,.63]) box(crate,0xe7b286,0,y,.392,1.17,.102,.056)
    box(crate,0xf0c691,0,.43,.407,.74,.09,.051).rotation.z=.51
    const lids = [-1,1].map(side=>{
      const hinge=group(crate,side*.585,.75,0)
      box(hinge,0xf6d7a2,-side*.285,0,0,.57,.057,.78)
      box(hinge,0xe7b286,-side*.27,.033,0,.075,.014,.78)
      return hinge
    })
    batchRigid(crate)
    const label=sign(crate,mintBay?'МОДУЛЬ':'ПЕЧЬ',0,.43,.439,.66,.23)
    label.rotation.y=0
    const trimParent=register.trim.parent!
    trimParent.remove(register.trim)
    batchRigid(stand,true)
    trimParent.add(register.trim)
    return { fixtures, pad, crate, lids, oven, variants, register, cooking, light, batch, steam, bubbles, stage:0, tier:0, time:-1, flash:-1 }
  })
  const raycaster=new T.Raycaster()
  const pointer=new T.Vector2()
  let previousRender = -1
  return {
    stationAt(clientX:number,clientY:number) {
      const bounds=host.getBoundingClientRect()
      pointer.set((clientX-bounds.left)/bounds.width*2-1,1-(clientY-bounds.top)/bounds.height*2)
      raycaster.setFromCamera(pointer,camera)
      let nearest=Infinity
      let station:Station|undefined
      for(const id of stationIds) {
        const {pad,crate,fixtures,oven}=equipment[id]
        const hit=raycaster.intersectObject(pad.visible ? crate : oven,true)
          .find(hit=>hit.object.visible && (pad.visible || fixtures.visible))
        if(hit && hit.distance<nearest) { station=id; nearest=hit.distance }
      }
      return station
    },
    openExtraCounter,
    scene,camera,canvas:renderer.domElement,
    assertReady() {
      renderer.debug.onShaderError = null
      if (shaderError || renderer.getContext().isContextLost()) throw new StartupError('webgl',shaderError)
      if (!host.clientWidth || !host.clientHeight || renderer.info.render.calls===0) {
        throw new StartupError('scene')
      }
    },
    invalidate() { dirty = true },
    toggleZoom() { zoomed = !zoomed; resize(); return zoomed },
    setStation(id:Station, open:boolean, time?:number) {
      const item = equipment[id]
      item.pad.visible = !open || time!==undefined
      item.fixtures.visible = open
      item.time = time ?? -1
      dirty = true
    },
    setTier(id:Station, tier:number, time?:number) {
      const item = equipment[id]
      if(item.tier===tier) return
      item.tier=tier
      if(!item.variants.has(tier)) {
        const variant = group(item.oven)
        if(mintBay) bayFixture(variant,id,tier)
        else buildOven(variant,stations[id].color,tier)
        batchRigid(variant,true)
        item.variants.set(tier,variant)
      }
      for(const [key,variant] of item.variants) variant.visible=key===tier
      item.register.trim.scale.x=1+tier*.10
      item.register.screen.material.color.setHex(tier>=3?0x8ddcc1:0x9bd5bf)
      for(let index=0;index<item.register.indicators.length;index++) item.register.indicators[index].visible=index<tier
      item.flash=time??-1
      dirty=true
    },
    setProduction(id:Station,phase:WorkPhase,progress:number,portions:number) {
      const item=equipment[id]
      item.cooking.visible=phase==='cook'
      item.stage=productionStep(progress)
      item.light.visible=item.cooking.visible && item.stage===1
      item.steam.visible=item.light.visible
      if(item.cooking.visible) item.batch.forEach(([dough,glazed],index)=>{
        dough.visible=index<portions && item.stage<2
        dough.scale.setScalar(item.stage===0?.043:.059)
        glazed.visible=index<portions && item.stage===2
      })
      item.register.screen.visible=phase==='taking'||phase==='handoff'
    },
    render(time:number, motion:number) {
      const now=performance.now()
      const repaint=dirty
      if (!dirty && previousRender===time) return
      dirty = false
      previousRender = time
      animatePier(time, motion)
      for(const item of equipment) {
        const elapsed=item.time<0 ? 2 : time-item.time
        const opening=T.MathUtils.smoothstep(elapsed,0,.52)
        item.lids.forEach((lid,index)=>{lid.rotation.z=(index ? -1 : 1)*opening*2.35})
        item.crate.scale.setScalar(Math.max(.01,1-T.MathUtils.smoothstep(elapsed,.55,1.08)))
        if(item.time>=0) item.pad.visible=elapsed<1.12
        if(item.time<0 && !item.fixtures.visible) {
          item.crate.scale.setScalar(1)
          item.lids.forEach(lid=>{lid.rotation.z=0})
        }
        const fade = T.MathUtils.smoothstep(elapsed,.32,1.12)
        const bounce = fade + Math.sin(fade*Math.PI)*.28
        item.fixtures.scale.setScalar(Math.max(.02,bounce))
        const flash = item.flash<0?1:Math.min(1,(time-item.flash)/.52)
        item.oven.scale.setScalar(1+Math.sin(flash*Math.PI)*.11*motion)
        if(item.steam.visible) item.bubbles.forEach((bubble,index)=>{
          const cycle=(time*1.35+index*.31)%1
          bubble.position.y=.12+cycle*.40*motion
          bubble.scale.setScalar(.032*(1-cycle*.75))
        })
      }
      if(!windowStart || now-windowStart>5000) {
        windowStart=now
        windowFrames=0
        goodWindows=0
      }
      windowFrames++
      if(now-windowStart>=1600) {
        const fps=1000*windowFrames/(now-windowStart)
        const previousQuality=quality
        if(fps<26 && quality<ratios.length-1) { quality++; goodWindows=0 }
        else if(fps>52) {
          goodWindows++
          if(goodWindows>=4 && quality>0) { quality--; goodWindows=0 }
        } else goodWindows=0
        if(quality!==previousQuality && ratios[quality]!==renderer.getPixelRatio()) renderer.setPixelRatio(ratios[quality])
        windowStart=now
        windowFrames=0
      }
      frameNumber++
      if(repaint || (now-shadowAt>=1000/24 && (quality===0 || frameNumber-shadowFrame>=2))) {
        renderer.shadowMap.needsUpdate=true
        shadowFrame=frameNumber
        shadowAt=now
      }
      renderer.render(scene,camera)
    }
  }
}

function buildOven(g:T.Group,color:number,tier:number) {
  const panel = [color,0xe6a387,0x70b69b,0x9c78be,0xc17fac,0x75668e][tier]
  const trim = [0xffecc9,0xffddb0,0xd8eee1,0xe8c5f3,0xffdc94,0xffd679][tier]
  curved(g,tier>=3?0x80606b:0x926852,0,.39,0,2.19,.78,1.28)
  curved(g,0xffd8a6,0,.82,0,2.34,.12,1.37)
  for(const x of [-.97,.97]) curved(g,trim,x,.20,-.641,.16,.28,.036)
  curved(g,panel,-.36,1.10,-.08,1.20,.52,.93)
  box(g,trim,-.36,1.384,-.08,1.25,.089,.96)
  box(g,0x4a454b,-.39,1.09,.403,.70,.31,.026)
  box(g,0x705568,-.39,1.09,.418,.59,.22,.02)
  box(g,0xffdca4,-.38,1.226,.46,.39,.029,.048)
  cylinder(g,0xfae191,.119,1.09,.413,.062,.032,.062).rotation.x=Math.PI/2
  box(g,0x9d6450,.57,.913,.11,.64,.079,.52)
  cylinder(g,0x614d52,.61,.967,.095,.268,.067,.24)
  cylinder(g,0xffca79,.61,1.006,.095,.203,.018,.189)
  box(g,0x775957,.858,1.003,.095,.32,.046,.09)
  for(let i=0;i<2;i++) cylinder(g,0xf9dfaa,.52+.29*i,.973,-.41,.108,.19,.107)
  box(g,trim,-.37,1.09,-.554,.97,.34,.044)
  box(g,0x554451,-.37,1.084,-.585,.75,.22,.022)
  box(g,0xffdca4,-.37,1.229,-.604,.39,.025,.054)
  for(let i=0;i<5;i++) box(g,0x7d6571,-.77+i*.19,1.431,-.235,.097,.012,.048)
  cylinder(g,0xf1ad64,.69,1.16,-.421,.09,.04,.09).rotation.x=Math.PI/2
  if(tier>=1) {
    for(let i=0;i<Math.min(4,tier+1);i++) cylinder(g,trim,-.73+i*.21,1.46,-.08,.052,.04,.052)
    for(const x of [-.92,.17]) box(g,trim,x,1.12,.387,.045,.30,.055)
  }
  if(tier>=2) {
    box(g,panel,-.38,1.49,-.40,1.19,.25,.23)
    box(g,trim,-.38,1.63,-.40,1.25,.057,.27)
  }
  if(tier>=3) {
    box(g,trim,0,.45,.65,2.2,.18,.047)
    donut(g,-.36,1.58,-.253,.104,panel).rotation.x=-.44
  }
  if(tier>=4) for(const x of [-.93,.19]) cylinder(g,trim,x,1.63,-.41,.071,.38,.071)
  if(tier===5) {
    const cap = donut(g,-.36,1.88,-.39,.133,0xf3bd59)
    cap.rotation.x=-.58
    box(g,0x6ba991,-.32,1.091,.443,.45,.13,.028)
  }
}

function counter(g:T.Group, width:number, color:number) {
  curved(g,0x966049,0,.43,0,width-.13,.85,1.04)
  box(g,color,0,.45,.526,width-.22,.66,.041)
  for(let i=0;i<8;i++) box(g,0xffe2b5,((i+.5)/8-.5)*(width-.24),.447,.548,.019,.63,.008)
  curved(g,0xffd7a0,0,.869,.014,width,.13,1.22)
  box(g,0xa66c51,0,.113,.552,width-.17,.13,.09)
  const x = -width*.27
  curved(g,0x6a556f,x,.984,-.06,.61,.16,.44)
  const monitor=group(g,x,1.103,.01)
  monitor.rotation.x=-.26
  curved(monitor,0x443b56,0,.08,0,.53,.26,.088)
  curved(monitor,0x62887e,0,.08,-.052,.399,.155,.026)
  const screen=new T.Mesh(new T.PlaneGeometry(.388,.144),new T.MeshBasicMaterial({color:0x9bd5bf}))
  screen.position.set(0,.08,-.067)
  screen.rotation.y=Math.PI
  screen.visible=false
  monitor.add(screen)
  for(let i=0;i<3;i++) for(let j=0;j<2;j++) curved(g,0xf6daab,x+(i-1)*.092,1.075,.202+j*.068,.057,.024,.044)

  const display=group(g,.52,.946,.12)
  curved(display,0xa66e54,0,.021,0,1.02,.08,.54)
  curved(display,0xffe2b5,0,.302,0,1.04,.063,.55)
  for(const side of [-1,1]) {
    for(const z of [-.24,.24]) curved(display,color,side*.48,.176,z,.052,.28,.052)
    pane(display,side*.48,.166,0,.025,.225,.48)
  }
  pane(display,0,.168,.247,.925,.232,.021)
  pane(display,0,.168,-.247,.925,.232,.021)
  for(let i=0;i<3;i++) {
    const treat = donut(display,(i-1)*.291,.07,.02,.086,[color,0xf0bc64,0x99705e][i])
    treat.rotation.x = -Math.PI/2
  }
  const rail=group(g,.52,1.28,.13)
  curved(rail,0xffd9a1,0,0,0,.56,.05,.065)
  const trim=group(rail)
  curved(trim,color,0,.03,0,.54,.04,.05)
  batchRigid(trim)
  const indicators=Array.from({length:5},(_,i)=>{
    const indicator=new T.Mesh(new T.SphereGeometry(.023,8,6),new T.MeshBasicMaterial({color:0xffde86}))
    indicator.position.set(-.18+i*.09,.065,-.029)
    indicator.visible=false
    rail.add(indicator)
    return indicator
  })
  return {screen,trim,indicators}
}
