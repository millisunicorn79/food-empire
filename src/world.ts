import * as T from 'three'
import { StartupError } from './startup-error.ts'
import { batchRigid, box, cylinder, donut, group, mesh, oval, sign, stone } from './models.ts'
import { stations, stationIds, type Station } from './economy.ts'
import { COUNTER_Z, DECK_Y, LANE_X, OVEN_Z } from './routes.ts'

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
    const portrait = aspect < .85
    const target = new T.Vector3(0,0,portrait ? .35 : -.61)
    const distance = 25
    const ground = distance*Math.cos(T.MathUtils.degToRad(65))
    const yaw = portrait ? .049 : .19
    camera.position.copy(target).add(new T.Vector3(Math.sin(yaw)*ground,distance*Math.sin(T.MathUtils.degToRad(65)),Math.cos(yaw)*ground))
    camera.lookAt(target)
    const width = (portrait ? Math.max(12.67,14.6*aspect) : Math.max(14.1,13.50*aspect))*(zoomed?.86:1)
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

  const water = new T.Mesh(new T.PlaneGeometry(200,40),new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: `
      varying vec2 world;
      void main() {
        vec4 p = modelMatrix * vec4(position,1.);
        world = p.xz;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 world;
      uniform float time;
      void main() {
        float shore = -6.9 + sin(world.x*.31)*.27;
        float shallow = 1. - smoothstep(.1,5.1,abs(world.y-shore));
        vec3 color = mix(vec3(.061,.32,.38),vec3(.27,.69,.65),shallow*.84);
        vec2 p = world;
        float ripples = sin(p.y*3.4 + sin(p.x*.9)*1.6 - time*1.25);
        float glint = smoothstep(.946,1.,ripples) * smoothstep(.25,.91,sin(p.x*1.65 + p.y*.43 + time*.55));
        float swell = sin(p.x*.7 + p.y*.8 + time*.4)*sin(p.y*1.1-time*.5);
        float edge = smoothstep(.91,1.,sin(abs(p.y-shore)*7.2-time*1.6)) * shallow;
        color += swell*.037 + glint*.092 + edge*.074;
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }`
  }))
  water.rotation.x = -Math.PI/2
  water.position.set(0,-.48,-26)
  water.renderOrder = 1
  scene.add(water)

  const landscape = group(scene)
  // The beach continues past both sides of the camera.
  const grass = new T.Shape()
  grass.moveTo(-27.2,-21.48)
  for(let i=0;i<34;i++) {
    const x = (i-16.5)*1.6
    const shore = -6.91+Math.sin(x*.31)*.27
    box(landscape,0xebc697,x,-.32,(shore+21)/2,1.6,.27,21-shore)
    grass.lineTo(x-.8,-shore-.48)
    grass.lineTo(x+.8,-shore-.48)
  }
  grass.lineTo(27.2,-21.48)
  grass.closePath()
  mesh(landscape,new T.ShapeGeometry(grass),0x8dbd66,0,-.01,0,1,1,1).rotation.x = -Math.PI/2
  box(landscape,0x966347,0,.045,4.35,11.68,.22,20.05)
  const planks = [0xd8a879,0xdbad80,0xe2b486,0xe8b98a,0xd7a378]
  for(let i=0;i<35;i++) {
    const x = (i-17)*.329
    box(landscape,planks[i%5],x,.146,4.34,.321,.047,20.05)
    for (let j=0;j<4;j++) {
      const z = -4.62+j*5.25+Math.sin(i*1.7+j)*1.23
      box(landscape,0xb98562,x,.171,z,.315,.005,.021)
    }
  }
  for(const x of [-5.81,5.81]) box(landscape,0xf5c996,x,.187,4.27,.13,.105,20.08)
  const railZ = -5.83
  box(landscape,0xaf7754,0,.54,railZ,11.67,.106,.10)
  box(landscape,0xeebc86,0,.95,railZ,11.74,.11,.14)
  for(let i=0;i<9;i++) {
    const x = -5.72+i*1.43
    box(landscape,0xaa7452,x,.58,railZ,.136,.99,.14)
    box(landscape,0xffd5a2,x,1.08,railZ,.185,.092,.183)
  }

  let seed = 12
  const random = () => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const greens = [0x488957,0x66a35b,0x8dbf5e,0xb0cb63]
  for (const [x,z,s] of [[-6.55,-4.75,.95],[6.75,-4.7,.98],[-8.3,-4.1,.78],[8.65,-4.45,1.05],[-7.25,2.1,1.14],[6.92,1.86,.97],[-8.84,5.7,1.03],[8.57,5.75,.91],[-6.72,7.05,.82],[6.97,7.4,1.02]]) {
    const tree = group(landscape,x,-.01,z)
    tree.scale.setScalar(s)
    cylinder(tree,0x795742,0,.62,0,.123,1.25,.12).rotation.z = -.1
    cylinder(tree,0x8c5f44,.17,.97,0,.076,.65,.07).rotation.z = -.47
    stone(tree,greens[0],-.12,1.4,.02,.78,.71,.67)
    stone(tree,greens[1],.26,1.65,.03,.71,.83,.69)
    stone(tree,greens[2],-.29,2.03,-.05,.63,.74,.58)
    stone(tree,greens[3],.07,2.42,-.13,.48,.56,.45)
  }
  for(let i=0;i<165;i++) {
    const x = (random()<.5?-1:1)*(5.93+random()*5.4)
    const z = -6.2+random()*16
    const s = .08 + random()*.17
    if (i%7===0) {
      stone(landscape,0xd0c2aa,x,-.008,z,s*2.7,s,s*2)
      continue
    }
    for (let j=0;j<3;j++) cylinder(landscape,greens[(i+j)%4],x+j*.061,s*.4,z,.026,s*1.48,.023).rotation.z = (j-1)*.49
    if (i%3===0) oval(landscape,i%2 ? 0xf6d071 : 0xf4a0a9,x+.06,.05+s,z,.082,.038,.071)
  }
  for (const [x,z] of [[-6.8,-1.62],[6.9,-1.22],[-7.5,4.3],[7.35,4.7]]) {
    const picnic = group(landscape,x,0,z)
    cylinder(picnic,0x8d664c,0,.29,0,.093,.54,.093)
    cylinder(picnic,0xf8d2a0,0,.54,0,.47,.09,.47)
    for(const dx of [-.67,.67]) {
      cylinder(picnic,0xb67a50,dx,.155,0,.084,.31,.084)
      cylinder(picnic,0xeda08d,dx,.316,0,.23,.084,.22)
    }
    cylinder(picnic,0xf6e1bb,.13,.66,.095,.075,.16,.075)
    cylinder(picnic,0xd88586,.13,.746,.095,.082,.025,.082)
    cylinder(picnic,0xe8b68c,0,1.13,0,.035,1.3,.035)
    for(let i=0;i<10;i++) {
      const angle = Math.PI*i/5
      const color = i%2===0?0xf08ca7:0xffe9be
      mesh(picnic,new T.ConeGeometry(.72,.27,3,1,true,angle,Math.PI/5),color,0,1.76,0,1,1,1)
      const mid = angle+Math.PI/10
      const edge = oval(picnic,color,Math.sin(mid)*.69,1.615,Math.cos(mid)*.69,.211,.065,.066)
      edge.rotation.y = mid
    }
    oval(picnic,0xf5c78f,0,1.914,0,.08,.063,.078)
  }
  const buoy = group(scene,4,-.4,-8.25)
  cylinder(buoy,0xf6d298,0,.22,0,.26,.45,.26)
  cylinder(buoy,0xd75a64,0,.23,0,.265,.14,.265)
  cylinder(buoy,0xffeee0,0,.48,0,.115,.12,.115)
  const buoy2 = group(scene,-3,-.4,-9.6)
  cylinder(buoy2,0xf6d298,0,.25,0,.27,.5,.27)
  cylinder(buoy2,0xd75a64,0,.23,0,.277,.15,.277)

  const equipment = stationIds.map(i => {
    const x = LANE_X[i]
    const color = stations[i].color
    const fixtures = group(scene,x,DECK_Y,0)
    const stand = group(fixtures,0,0,COUNTER_Z)
    counter(stand,2.4,color)
    sign(stand,i===0?'ВЫДАЧА':stations[i].title.toUpperCase(),0,.5,.55,1.4,.34)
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
  // The kiosk roof sits on the shore side, away from the cooks' walking lanes.
  const kiosk = group(landscape,0,DECK_Y,-5.43)
  for(const x of [-1.43,1.43]) box(kiosk,0xf9dca8,x,1.03,-.18,.13,2.12,.13)
  const profile = [[-.54,2.18],[-.28,2.44],[0,2.48],[.24,2.33],[.48,2.13]]
  for(let i=0;i<11;i++) {
    const x = (i-5)*.277, color = i%2 ? 0xfff1d6 : 0xea80a4
    for(let j=0;j<profile.length-1;j++) {
      const [a,y] = profile[j], [b,h] = profile[j+1]
      box(kiosk,color,x,(y+h)/2,(a+b)/2,.278,.047,Math.hypot(b-a,h-y)+.025).rotation.x=Math.atan2(y-h,b-a)
    }
    oval(kiosk,color,x,2.06,.48,.14,.078,.035)
  }
  const title = sign(kiosk,'ПОНЧИКИ',0,2.55,.29,1.78,.43)
  title.rotation.x = -.52
  const emblem = donut(kiosk,0,2.98,-.24,.232)
  emblem.rotation.x = -.60
  for(const x of [-4.62,4.54]) {
    const planter = group(landscape,x,DECK_Y,-5.31)
    box(planter,0x98674d,0,.15,0,1.16,.30,.56)
    for(let i=0;i<7;i++) {
      const dx = (i-3)*.153
      stone(planter,greens[i%3],dx,.38,(i%2-.5)*.15,.18,.23,.18)
      oval(planter,i%2===0?0xf69fb5:0xffda73,dx,.52,(i%2-.5)*.12,.094,.049,.084)
    }
  }
  for(const x of [-5.58,5.58]) for(const z of [-2.4,4.94]) {
    const lamp = group(landscape,x,DECK_Y,z)
    cylinder(lamp,0x536d61,0,.75,0,.047,1.5,.047)
    cylinder(lamp,0x33594f,0,.037,0,.13,.074,.13)
    box(lamp,0x416357,0,1.53,0,.23,.072,.23)
    box(lamp,0xffe5a0,0,1.65,0,.167,.18,.167)
    box(lamp,0x436a5e,0,1.76,0,.24,.057,.24)
  }
  for(const [x,z] of [[-1.94,3.8],[1.94,4.78],[-4.92,6.12],[4.99,7.43],[-5.46,.86],[5.48,1.12]]) {
    const pot = group(landscape,x,DECK_Y,z)
    cylinder(pot,0xba7555,0,.124,0,.226,.25,.226)
    cylinder(pot,0xe39367,0,.263,0,.264,.063,.264)
    cylinder(pot,0x785841,0,.302,0,.223,.035,.223)
    for(let i=0;i<5;i++) {
      const angle = i*2.39
      const dx = Math.cos(angle)*.13, dz = Math.sin(angle)*.13
      stone(pot,greens[i%3],dx,.435,dz,.146,.204,.126)
      oval(pot,i%2?0xef8ca7:0xffd77d,dx,.58+(i%3)*.035,dz,.066,.047,.061)
    }
  }
  for(const [x,z] of [[-2.8,-4.76],[2.8,-4.76]]) {
    const shelf = group(landscape,x,DECK_Y,z)
    box(shelf,0xa47656,0,.36,0,1.11,.72,.54)
    box(shelf,0xf6ca94,0,.75,0,1.22,.11,.63)
    for(let i=0;i<3;i++) {
      const color = [0xffe6bc,0xe68daa,0xa49bd6][i]
      cylinder(shelf,color,(i-1)*.31,.92,0,.11,.24,.11)
      cylinder(shelf,0xf8dba0,(i-1)*.31,1.05,0,.13,.057,.13)
    }
  }
  batchRigid(landscape,true)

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
      water.material.uniforms.time.value = time*motion
      buoy.position.y = -.41 + Math.sin(time*1.5)*.09*motion
      buoy.rotation.z = Math.sin(time*1.3)*.14*motion
      buoy2.position.y = -.41 + Math.sin(time*1.3+1)*.08*motion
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
