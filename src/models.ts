import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const materials = new Map<number, T.MeshStandardMaterial>()
const cube = new T.BoxGeometry()
const round = new T.SphereGeometry(1, 16, 10)
const facets = new T.IcosahedronGeometry(1, 1)
const tube = new T.CylinderGeometry(1, 1, 1, 12)
const cone = new T.CylinderGeometry(.76, 1, 1, 12)
const ring = new T.TorusGeometry(1, .42, 10, 24)

export function mesh(parent: T.Object3D, geometry: T.BufferGeometry, color: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
  let material = materials.get(color)
  if (!material) {
    material = new T.MeshStandardMaterial({ color, roughness: 0.83, flatShading: true })
    materials.set(color, material)
  }
  const object = new T.Mesh(geometry, material)
  object.position.set(x, y, z)
  object.scale.set(sx, sy, sz)
  object.castShadow = true
  object.receiveShadow = true
  parent.add(object)
  return object
}
export const box = (p: T.Object3D, c: number, x: number, y: number, z: number, w: number, h: number, d: number) => mesh(p,cube,c,x,y,z,w,h,d)
export const oval = (p: T.Object3D, c: number, x: number, y: number, z: number, w: number, h: number, d: number) => mesh(p,round,c,x,y,z,w,h,d)
export const stone = (p: T.Object3D, c: number, x: number, y: number, z: number, w: number, h: number, d: number) => mesh(p,facets,c,x,y,z,w,h,d)
export const cylinder = (p: T.Object3D, c: number, x: number, y: number, z: number, w: number, h: number, d: number) => mesh(p,tube,c,x,y,z,w,h,d)
export function group(p: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x,y,z)
  p.add(g)
  return g
}

const vertexMaterial = new T.MeshStandardMaterial({ vertexColors:true, roughness:.83, flatShading:true })

export function batchRigid(root:T.Object3D, nested = false) {
  root.updateWorldMatrix(true,true)
  const inverse = root.matrixWorld.clone().invert()
  const pieces:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[] = []
  const collect = (object:T.Object3D) => {
    if(object instanceof T.Mesh && object.material instanceof T.MeshStandardMaterial) pieces.push(object)
  }
  if(nested) root.traverse(collect)
  else root.children.forEach(collect)
  if(pieces.length < 2) return
  const geometries = pieces.map(piece => {
    const geometry = piece.geometry.index ? piece.geometry.toNonIndexed() : piece.geometry.clone()
    geometry.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,piece.matrixWorld))
    const { r,g,b } = piece.material.color
    const colors = new Float32Array(geometry.attributes.position.count*3)
    for(let i=0;i<colors.length;i+=3) {
      colors[i]=r
      colors[i+1]=g
      colors[i+2]=b
    }
    geometry.setAttribute('color',new T.BufferAttribute(colors,3))
    return geometry
  })
  const merged = mergeGeometries(geometries)
  geometries.forEach(geometry => geometry.dispose())
  if(!merged) return
  const mesh = new T.Mesh(merged,vertexMaterial)
  mesh.castShadow = true
  mesh.receiveShadow = true
  pieces.forEach(piece => piece.removeFromParent())
  root.add(mesh)
}

export function donut(p: T.Object3D, x: number, y: number, z: number, size: number, frosting = 0xed6e9a) {
  const g = group(p,x,y,z)
  g.scale.setScalar(size)
  mesh(g,ring,0xc88948,0,0,0,1,1,.87)
  mesh(g,ring,frosting,0,0,.14,1.005,1.005,.68)
  const sprinkles = [0xffe6a1,0xfff9eb,0x9fe0bf,0x9e5284]
  for (let i=0;i<14;i++) {
    const a = i * 2.4
    const radius = 1 + .21 * Math.sin(i * 5)
    box(g,sprinkles[i%4],Math.cos(a)*radius,Math.sin(a)*radius,.402,.18,.042,.062).rotation.z = a + i
  }
  return g
}

const looks = [
  [0xc27e57,0xffce68,0x476367,0x342634],
  [0xf8c19d,0x8669bf,0x47506e,0x643a2b],
  [0x9a5c43,0x41b9a2,0x414f6b,0x211d30],
  [0xf5ae84,0xeb7191,0x506794,0x984f35],
  [0xe8a171,0x72a9e3,0x46584b,0x462e27],
  [0x764331,0xec946b,0x625e96,0x211c29],
  [0xf8bc99,0x75b87a,0x4f619b,0xbb763c],
  [0xb4785b,0xe681a4,0x52654d,0x513b36],
]
export type Person = ReturnType<typeof person>
export function person(p: T.Object3D, index: number, role: 'guest' | 'chef' | 'cashier' | 'owner' = 'guest') {
  const root = group(p)
  const [skin, shirt, trousers, naturalHair] = looks[index % looks.length]
  const wardrobe = Math.floor(index/looks.length)%4
  const hair = wardrobe===3 ? 0xb95045 : naturalHair
  const top = role==='owner' ? 0xf9aa86 : role==='chef' ? 0xfdf2d6 : role==='cashier' ? 0xe58fa6 : [shirt,0x68b4a1,0xe68b9e,0x789dd4][wardrobe]
  const body = group(root)
  mesh(body,cone,top,0,.71,0,.24,.43,.16)
  oval(body,skin,0,.96,0,.095,.105,.09)
  oval(body,skin,0,1.263,.014,.336,.345,.321)
  for (const side of [-1,1]) {
    oval(body,skin,side*.314,1.215,.017,.065,.09,.054)
    oval(body,0x342837,side*.113,1.285,.31,.027,.035,.02)
    oval(body,0xd58475,side*.172,1.197,.285,.041,.018,.016)
  }
  oval(body,skin,0,1.245,.32,.045,.04,.05)
  oval(body,0x793e43,0,1.153,.304,.045,.013,.012)
  oval(body,hair,0,1.415,-.071,.341,.226,.312)
  if (role==='guest') {
    if (index % 8 === 6) {
      oval(body,0xe99d57,0,1.47,-.028,.349,.22,.319)
      oval(body,0xe99d57,0,1.473,.263,.27,.039,.18)
    } else if (index % 8 === 5) {
      oval(body,hair,0,1.66,-.173,.165,.141,.15)
      for(const side of [-1,1]) oval(body,0x5c493e,side*.116,1.277,.321,.084,.037,.021)
    } else if (index % 3 === 0) {
      for (let i=0;i<5;i++) oval(body,hair,(i-2)*.127,1.429,.163,.104,.104,.117)
    } else {
      oval(body,hair,-.145,1.407,.15,.15,.11,.114).rotation.z = .5
      if (index % 3 === 1) oval(body,hair,.167,1.28,-.228,.134,.186,.121)
    }
    if (index%2===0) for(const side of [-1,1]) box(body,0xffe7b5,side*.115,.73,.156,.037,.26,.024)
    else box(body,0xffe7b5,.094,.754,.15,.104,.086,.029)
    if (wardrobe===1) {
      oval(body,0x7664a1,0,1.58,-.06,.35,.19,.33)
      oval(body,0xbbaccf,0,1.78,-.056,.087,.081,.084)
    } else if (wardrobe===2) {
      for(const side of [-1,1]) box(body,0xfcecbe,side*.13,.773,.165,.075,.039,.028)
      oval(body,0xd78f49,0,1.57,-.03,.333,.113,.296)
      oval(body,0xe8a958,0,1.542,.016,.411,.036,.36)
    } else if (wardrobe===3) {
      oval(body,hair,.20,1.54,-.205,.15,.176,.153)
      oval(body,hair,-.20,1.54,-.205,.15,.176,.153)
      box(body,0xfff0cc,0,.699,.161,.182,.062,.032)
    }
  } else if (role==='chef' || role==='owner') {
    oval(body,0xfffbeb,0,1.567,0,.321,.069,.288)
    for (const dx of [-.125,0,.125]) oval(body,0xfffbeb,dx,1.652,0,.135,.143,.193)
    box(body,role==='owner'?0x874765:0x2d9c86,0,.682,.152,.285,.32,.053)
    if(role==='owner') box(body,0xe6a45e,0,1.573,.27,.39,.066,.049)
    box(body,0xf5c15d,0,.64,.185,.115,.08,.019)
  } else {
    oval(body,0x825377,0,1.50,-.02,.35,.16,.30)
    oval(body,0x825377,0,1.478,.25,.26,.045,.18)
    box(body,0xffe5b7,-.097,.747,.167,.113,.065,.028)
  }
  const arms: T.Group[] = []
  const legs: T.Group[] = []
  for (const side of [-1,1]) {
    const arm = group(body,side*.248,.87,0)
    arm.rotation.z = side*.15
    oval(arm,top,0,-.078,0,.087,.121,.09)
    oval(arm,skin,0,-.205,0,.066,.123,.065)
    oval(arm,skin,0,-.304,.014,.072,.077,.068)
    arms.push(arm)
    const leg = group(body,side*.113,.507,0)
    oval(leg,trousers,0,-.178,0,.099,.23,.1)
    oval(leg,0xfff2d5,0,-.443,.055,.107,.079,.153)
    legs.push(leg)
  }
  batchRigid(body)
  for (const limb of [...arms,...legs]) batchRigid(limb)
  const grip = group(arms[1],0,-.313,.084)
  return { root, body, arms, legs, grip }
}

export type Pose = 'idle' | 'walk' | 'cook' | 'carry' | 'serve' | 'accept' | 'joy'
export function pose(p: Person, time: number, mode: Pose, motion: number, dt: number) {
  const walking = mode==='walk' || mode==='carry'
  const stride = Math.sin(time*11) * motion
  const smooth = 1-Math.exp(-dt*13)
  const blend = T.MathUtils.lerp
  p.body.position.y = blend(p.body.position.y,walking ? Math.abs(stride)*.064 : Math.sin(time*4)*.014*motion,smooth)
  for (let i=0;i<2;i++) {
    const side = i===0 ? 1 : -1
    p.legs[i].rotation.x = blend(p.legs[i].rotation.x,walking ? stride*side*.68 : 0,smooth)
    let target = 0
    if (mode==='walk' || (mode==='carry' && i===0)) target = -stride*side*.58
    if (mode==='cook') target = -.94+stride*side*.37
    if (mode==='carry' && i===1) target = -1.19
    if (mode==='joy') target = -2.35+stride*.19
    if (mode==='serve' || mode==='accept') target = mode==='serve' ? -1.48 : -1.15
    p.arms[i].rotation.x = blend(p.arms[i].rotation.x,target,smooth)
    p.arms[i].rotation.z = blend(p.arms[i].rotation.z, (i===0?-1:1)*(mode==='carry' || mode==='serve' ? .06 : .15),smooth)
  }
}

export function sign(parent: T.Object3D, label: string, x: number, y: number, z: number, width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff1cb'
  ctx.fillRect(0,0,512,128)
  ctx.strokeStyle = '#e4966a'
  ctx.lineWidth = 5
  ctx.strokeRect(12,13,488,102)
  ctx.fillStyle = '#773750'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 59px Georgia'
  ctx.fillText(label,256,66,463)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const face = new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map}))
  face.position.set(x,y,z)
  parent.add(face)
  return face
}
