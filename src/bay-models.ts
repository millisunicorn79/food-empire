import { type Group } from 'three'
import { box, cylinder, group, oval } from './models.ts'
import { bay } from './bay.ts'
import { type Station } from './economy.ts'

export function bayPortion(parent:Group,x:number,y:number,z:number,size:number,id:Station,finished=true) {
  const product=group(parent,x,y,z)
  const scale=size/.065
  cylinder(product,0xd59b5a,0,.063,0,.071,.135,.021)
  if(id===1) {
    for(let i=0;i<3;i++) box(product,0xecc087,0,.026+i*.033,.035+i*.011,.063+i*.024,.013,.008)
    cylinder(product,0xa86a38,0,.134,0,.062,.007,.062)
  } else {
    oval(product,finished?0x9fe0bf:0xe3f6e8,0,.14,0,.086,.07,.086)
    if(finished) oval(product,0xd4f2dc,.027,.169,-.013,.028,.027,.026)
  }
  product.scale.setScalar(scale)
  return product
}

export function bayFixture(root:Group,id:Station,tier:number) {
  const color=bay.modules[id].color
  box(root,0xe5c7a6,0,.13,0,1.88,.26,1.25)
  box(root,color,0,.52,0,1.82,.76,1.19)
  box(root,0xffefd7,0,.92,0,1.96,.14,1.3)
  if(id===1) {
    for(const x of [-.51,.02,.55]) {
      cylinder(root,0xb68157,x,1.01,0,.22,.07,.22)
      cylinder(root,0x765844,x,1.061,0,.20,.045,.20)
      box(root,0xc89671,x,1.11,.02,.23,.05,.07)
    }
  } else {
    box(root,0x67988e,-.45,1.27,-.14,.84,.59,.79)
    box(root,0xe8f5e9,-.45,1.57,-.14,.88,.12,.83)
    for(const x of [-.7,-.43,-.16]) {
      cylinder(root,0x557483,x,1.08,-.62,.052,.25,.052)
      oval(root,0xffffff,x,1.36,-.57,.057,.058,.019)
    }
    for(const x of [.30,.65]) {
      cylinder(root,0xe8faf2,x,1.04,-.23,.145,.2,.125)
      cylinder(root,color,x,1.15,-.23,.153,.045,.153)
    }
  }
  box(root,0xffedd7,-.36,.62,-.606,.71,.22,.025)
  for(let i=0;i<=tier;i++) oval(root,0x528e7e,-.57+i*.135,.62,-.625,.033,.033,.018)
}
