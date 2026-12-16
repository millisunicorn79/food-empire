import { Scene } from 'three'
import { readProgress } from '../src/economy.ts'
import { createService } from '../src/service.ts'
import { applyEquipment } from '../src/equipment.ts'
function testNode() {
  return {
    dataset:{},
    classList:{ add(){}, remove(){}, toggle(){} },
    style:{setProperty(){}},
    querySelector:()=>({textContent:'',remove(){}}),
    append(){},
  }
}
globalThis.document={createElement:testNode}
const cases = {
  'R01 entry':{ levels:[1,0,0], traffic:0 },
  'R01 solo rush':{ levels:[25,25,25], traffic:4, global:1, owner:{pace:2,bake:2} },
  'R02 entry':{ levels:[1,0,0], restaurant:'R02', traffic:0 },
  'R02 solo rush':{ levels:[50,50,50], restaurant:'R02', traffic:4, owner:{pace:2,bake:2} },
  'R02 maximum':{ levels:[50,50,50], restaurant:'R02', traffic:4, global:10, chefs:4, cashiers:4, walking:4, prep:4, owner:{carry:2,pace:2,bake:2} },
  'R01 solo':{ levels:[16,0,0], traffic:2 },
  'R01 team':{ levels:[25,25,25], traffic:2, global:4, chefs:2 },
  'R02 team':{ levels:[25,25,25], restaurant:'R02', traffic:2, global:6, chefs:2 },
}
const builds = {
  none:{},
  delivery:{head:'plum-beret',clothes:'harbor-jacket',shoes:'bay-shoes',accessory:'sun-badge',tool:'cream-tray'},
  profit:{head:'linen-cap',clothes:'mint-apron',shoes:'bay-shoes',accessory:'sun-badge',tool:'amber-tray'},
}
for(const [venue,profile] of Object.entries(cases)) {
  for(const [build,loadout] of Object.entries(builds)) {
    const data=[]
    for(let seed of [7,19,43]) {
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
      const state=readProgress(JSON.stringify({...profile,production:'shared-v1',journey:true,restaurantOpened:true}),null,null,true,profile.restaurant)
      const levels=process.argv.includes('--upgraded') ? Object.fromEntries(Object.values(loadout).map(id=>[id,3])) : {}
      applyEquipment(state,loadout,levels)
      const service=createService(new Scene(),testNode(),state,{project(){},completed(){}},0)
      for(let tick=0;tick<4800;tick++) {
        state.active=(tick+1)*.05
        service.tick(.05)
      }
      data.push({orders:state.orders,coins:state.lifetime,recoveries:service.servicePositions().reduce((n,lane)=>n+lane.recoveries,0)})
    }
    console.log(JSON.stringify({venue,build,data}))
  }
}
