import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { Mesh, Scene } from 'three'
import { ownerWardrobe, person, pose, VISITOR_VARIANTS } from '../src/characters.ts'

const scene = new Scene()
const meshes = root => {
  const result = []
  root.traverse(node => { if(node instanceof Mesh) result.push(node) })
  return result
}

test('character rigs share baked geometry and animate independently', () => {
  const first = person(scene,3)
  const second = person(scene,3)
  const firstMeshes = meshes(first.root)
  assert.equal(firstMeshes.length,7)
  assert.equal(firstMeshes.filter(mesh=>mesh.castShadow).length,2)
  meshes(second.root).forEach((mesh,i)=>{
    assert.equal(mesh.geometry,firstMeshes[i].geometry)
    assert.equal(mesh.material,firstMeshes[i].material)
  })
  pose(first,1,'carry',1,.08,.19)
  assert.ok(first.grip.getWorldPosition(first.root.position.clone()).z>.1)
  assert.equal(Math.abs(second.arms[1].rotation.x),0)
})

test('wardrobe, hair and work roles produce distinct baked shapes', () => {
  const guests = Array.from({length:VISITOR_VARIANTS},(_,i)=>person(scene,i))
  const signature = object => {
    const attribute = meshes(object)[0].geometry.getAttribute('position')
    return createHash('sha256').update(Buffer.from(attribute.array.buffer)).digest('hex')
  }
  assert.ok(new Set(guests.slice(0,12).map(guest=>signature(guest.head))).size>=10)
  assert.equal(new Set(guests.slice(0,15).map(guest=>signature(guest.body.children[1]))).size,15)
  const roles = ['chef','cashier','helper','owner'].map(role=>person(scene,0,role))
  assert.equal(new Set(roles.map(role=>signature(role.head)+signature(role.body.children[1]))).size,4)
})

test('gait advances with actual travel and action poses settle with reduced motion', () => {
  const actor = person(scene,1)
  pose(actor,2,'run',1,.016,.047)
  const phase = actor.gait
  pose(actor,3,'walk',1,.016)
  assert.equal(actor.gait,phase)
  for(let i=0;i<30;i++) pose(actor,i*.016,'serve',0,.016)
  assert.ok(actor.arms[1].rotation.x< -1.2)
  assert.ok(Math.abs(actor.legs[0].rotation.x)<.001)
})

test('gear switches on the owner clone without mutating templates or accumulating meshes',()=>{
  const owner=person(scene,1,'owner')
  const baseline=meshes(owner.root).length
  const dress=ownerWardrobe(owner)
  dress({head:'linen-cap',clothes:'mint-apron',shoes:'pier-shoes',accessory:'copper-badge'})
  const equipped=meshes(owner.root).length
  assert.ok(equipped>baseline)
  for(let i=0;i<30;i++) {
    dress({})
    const effective=meshes(owner.root).filter(mesh=>mesh.parent.visible)
    assert.equal(effective.length,baseline)
    dress({head:'linen-cap',clothes:'mint-apron',shoes:'pier-shoes',accessory:'copper-badge'})
  }
  assert.equal(meshes(owner.root).length,equipped)
  assert.equal(meshes(person(scene,1,'owner').root).length,baseline)
})
