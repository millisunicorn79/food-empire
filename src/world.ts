import * as T from 'three'
import { StartupError } from './startup-error.ts'
import { batchRigid, box, cylinder, donut, group, sign } from './models.ts'
import { stations, stationIds, type Station } from './economy.ts'
import { COUNTER_Z, DECK_Y, LANE_X, OVEN_Z } from './routes.ts'
import { createPier } from './pier.ts'

export function createWorld(host: HTMLElement) {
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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.outputColorSpace = T.SRGBColorSpace
  host.append(renderer.domElement)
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
    const portrait = aspect < 1
    const target = new T.Vector3(0, .35, .76)
    const pitch = T.MathUtils.degToRad(portrait ? 66 : 61)
    const yaw = T.MathUtils.degToRad(portrait ? 2 : 8)
    const ground = 25 * Math.cos(pitch)
    camera.position.copy(target).add(new T.Vector3(
      Math.sin(yaw) * ground,
      25 * Math.sin(pitch),
      -Math.cos(yaw) * ground,
    ))
    camera.lookAt(target)
    const width = Math.max(11.9, 12.8 * aspect) * (zoomed ? .9 : 1)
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

  const animatePier = createPier(scene)

  const equipment = stationIds.map(i => {
    const x = LANE_X[i]
    const color = stations[i].color
    const fixtures = group(scene,x,DECK_Y,0)
    const stand = group(fixtures,0,0,COUNTER_Z)
    counter(stand,2.4,color)
    sign(stand,i===0?'ВЫДАЧА':stations[i].title.toUpperCase(),0,.5,.55,1.4,.34)
    sign(stand,'ВЫДАЧА',0,.52,-.53,1.35,.32).rotation.y = Math.PI
    const oven = group(fixtures,0,0,OVEN_Z)
    const variants = new Map<number,T.Group>()
    const standard = group(oven)
    buildOven(standard,color,0)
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
    box(crate,0xf6d7a2,0,.75,0,1.17,.057,.78)
    batchRigid(pad,true)
    batchRigid(stand,true)
    return { fixtures, pad, oven, variants, tier:0, time:-1, flash:-1 }
  })
  let previousRender = -1
  return {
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
      item.pad.visible = !open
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
        buildOven(variant,stations[id].color,tier)
        batchRigid(variant,true)
        item.variants.set(tier,variant)
      }
      for(const [key,variant] of item.variants) variant.visible=key===tier
      item.flash=time??-1
      dirty=true
    },
    render(time:number, motion:number) {
      if (!dirty && previousRender===time) return
      dirty = false
      previousRender = time
      animatePier(time, motion)
      for(const item of equipment) {
        const fade = item.time<0 ? 1 : Math.min(1,(time-item.time)/.52)
        const bounce = fade + Math.sin(fade*Math.PI)*.28
        item.fixtures.scale.setScalar(Math.max(.02,1-(1-bounce)*motion))
        const flash = item.flash<0?1:Math.min(1,(time-item.flash)/.52)
        item.oven.scale.setScalar(1+Math.sin(flash*Math.PI)*.11*motion)
      }
      renderer.render(scene,camera)
    }
  }
}

function buildOven(g:T.Group,color:number,tier:number) {
  const panel = [color,0xe6a387,0x70b69b,0x9c78be,0xc17fac,0x75668e][tier]
  const trim = [0xffecc9,0xffddb0,0xd8eee1,0xe8c5f3,0xffdc94,0xffd679][tier]
  box(g,tier>=3?0x80606b:0x926852,0,.39,0,2.19,.78,1.28)
  box(g,0xffd8a6,0,.82,0,2.34,.12,1.37)
  box(g,panel,-.36,1.10,-.08,1.20,.52,.93)
  box(g,trim,-.36,1.384,-.08,1.25,.089,.96)
  box(g,0x4a454b,-.39,1.09,.403,.70,.31,.026)
  box(g,0x705568,-.39,1.09,.418,.59,.22,.02)
  box(g,0xffdca4,-.38,1.226,.46,.39,.029,.048)
  cylinder(g,0xfae191,.119,1.09,.413,.062,.032,.062).rotation.x=Math.PI/2
  box(g,0x9d6450,.57,.913,.11,.64,.079,.52)
  cylinder(g,0x614d52,.61,.981,.095,.247,.067,.235)
  cylinder(g,0xffca79,.61,1.012,.095,.179,.019,.172)
  box(g,0x775957,.858,1.003,.095,.32,.046,.09)
  for(let i=0;i<2;i++) cylinder(g,0xf9dfaa,.52+.29*i,.973,-.41,.108,.19,.107)
  box(g,trim,-.37,1.09,-.554,.97,.34,.044)
  box(g,0x554451,-.37,1.084,-.585,.75,.22,.022)
  box(g,0xffdca4,-.37,1.229,-.604,.39,.025,.054)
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
  box(g,0x966049,0,.43,0,width-.13,.85,1.04)
  box(g,color,0,.45,.526,width-.22,.66,.041)
  for(let i=0;i<8;i++) box(g,0xffe2b5,((i+.5)/8-.5)*(width-.24),.447,.548,.019,.63,.008)
  box(g,0xffd7a0,0,.869,.014,width,.13,1.22)
  box(g,0xa66c51,0,.113,.552,width-.17,.13,.09)
  box(g,0x7b605e,-width*.27,1.015,-.05,.61,.23,.49)
  box(g,0x312f3f,-width*.27,1.142,.022,.49,.032,.32)
  for(let i=0;i<3;i++) {
    const treat = donut(g,(i-1)*.31+width*.19,.98,.17,.101,[0xf480aa,0xf0bc64,0x99705e][i])
    treat.rotation.x = -Math.PI/2
  }
}
