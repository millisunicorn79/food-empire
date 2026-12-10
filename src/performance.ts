export type RenderCounters = { calls:number; triangles:number; geometries:number; textures:number; materials:number; pixelRatio:number }
export const profiling=import.meta.env.VITE_PROFILE==='1'
let readRender: (()=>RenderCounters)|undefined
let readState: (()=>unknown)|undefined
const sampleLimit=2400
const frames: {interval:number;simulation:number;render:number;hud:boolean}[]=[]
let previous=0

export function profileFrame(now:number,simulation:number,render:number,hud:boolean) {
  if(previous) {
    if(frames.length===sampleLimit) frames.shift()
    frames.push({interval:now-previous,simulation,render,hud})
  }
  previous=now
}

export function profileWorld(read:()=>RenderCounters) { readRender=read }

export function enableProfile(read:()=>unknown) {
  readState=read
  Object.defineProperty(window,'foodEmpireProfile',{
    value:{
      reset(){ frames.length=0; previous=0 },
      read(){return {frames:[...frames],renderer:readRender?.(),state:readState?.()}},
    },
  })
}
