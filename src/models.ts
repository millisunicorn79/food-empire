import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const materials = new Map<number, T.MeshStandardMaterial>()
const cube = new T.BoxGeometry()
const round = new T.SphereGeometry(1, 16, 10)
const facets = new T.IcosahedronGeometry(1, 1)
const tube = new T.CylinderGeometry(1, 1, 1, 12)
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

const smoothVertexMaterial = new T.MeshStandardMaterial({ vertexColors:true, roughness:.74 })

export function batchRigid(root:T.Object3D, nested = false, smooth = false) {
  root.updateWorldMatrix(true,true)
  const inverse = root.matrixWorld.clone().invert()
  const pieces:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[] = []
  const collect = (object:T.Object3D) => {
    if(object instanceof T.Mesh && object.material instanceof T.MeshStandardMaterial && !object.material.transparent) pieces.push(object)
  }
  if(nested) root.traverse(collect)
  else root.children.forEach(collect)
  if(pieces.length < 2) return
  const preserveIndex=pieces.every(piece=>piece.geometry.index!==null)
  const geometries = pieces.map(piece => {
    const geometry = !preserveIndex && piece.geometry.index ? piece.geometry.toNonIndexed() : piece.geometry.clone()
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
  const mesh = new T.Mesh(merged,smooth ? smoothVertexMaterial : vertexMaterial)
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

const donutMeshes=new Map<string,T.Group>()

export function bakedDonut(parent:T.Object3D,x:number,y:number,z:number,size:number,color:number,smooth=false) {
  const key=color+':'+smooth
  let template=donutMeshes.get(key)
  if(!template) {
    template=donut(new T.Group(),0,0,0,1,color)
    batchRigid(template,true,smooth)
    donutMeshes.set(key,template)
  }
  const instance=template.clone()
  instance.position.set(x,y,z)
  instance.scale.setScalar(size)
  parent.add(instance)
  return instance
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
