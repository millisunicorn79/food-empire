import * as T from 'three'
import { ownerWardrobe, person, pose } from './characters.ts'
import { equipmentItem, type Loadout } from './equipment.ts'
import { box, cylinder, group } from './models.ts'

export function createOwnerPreview(loadout:Loadout) {
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(33,1,.1,12)
  camera.position.set(0,1.52,3.8)
  camera.lookAt(0,.88,0)
  scene.add(new T.HemisphereLight(0xfff8ec,0x94819a,2.4))
  const key=new T.DirectionalLight(0xfff2d4,2)
  key.position.set(1,4,3)
  scene.add(key)
  const owner=person(scene,1,'owner')
  const dress=ownerWardrobe(owner)
  const platform=group(scene)
  cylinder(platform,0xeccba3,0,-.055,0,.62,.1,.62)
  const tools=group(owner.grip,0,-.013,.044)
  box(tools,0xc3cec7,0,0,.157,.102,.018,.137)
  const grip=box(tools,0x966049,0,0,.033,.052,.052,.086)
  grip.material=grip.material.clone()
  owner.root.rotation.y=-.28
  const canvas=renderer.domElement
  canvas.setAttribute('aria-label','Вращаемая трёхмерная модель владельца')
  canvas.setAttribute('role','img')
  const draw=()=>renderer.render(scene,camera)
  const rotate=(radians:number)=>{
    owner.root.rotation.y+=radians
    draw()
  }
  function update(next:Loadout) {
    dress(next)
    const tool=equipmentItem(next.tool)
    tools.visible=Boolean(tool)
    if(tool) grip.material.color.setHex(tool.color)
    for(let i=0;i<32;i++) pose(owner,.3,tool?'carry':'idle',1,.033)
    draw()
  }
  let drag:{id:number;x:number}|undefined
  canvas.addEventListener('pointerdown',event=>{
    drag={id:event.pointerId,x:event.clientX}
    canvas.setPointerCapture(event.pointerId)
  })
  canvas.addEventListener('pointermove',event=>{
    if(drag?.id!==event.pointerId) return
    rotate((event.clientX-drag.x)*.02)
    drag.x=event.clientX
  })
  canvas.addEventListener('lostpointercapture',()=>{drag=undefined})
  const resize=(host:HTMLElement)=>{
    const width=Math.max(1,host.clientWidth)
    const height=Math.max(1,host.clientHeight)
    camera.aspect=width/height
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(1.5,devicePixelRatio))
    renderer.setSize(width,height,false)
    draw()
  }
  update(loadout)
  return {canvas,rotate,update,resize,dispose(){
    grip.material.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }}
}
