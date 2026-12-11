export type Point = { x: number; z: number }
export const LANE_X = [0, -3.14, 3.14] as const
export const EXTRA_COUNTER_X = -1.60
export const DECK_Y = .17
export const COUNTER_Z = .05
export const OVEN_Z = -3.32
export const SERVICE_Z = -.91
export const WORK_Z = OVEN_Z+1.03
export const GUEST_Z = 1.18
export const ENTRY_Z = 5.86
export const QUEUE_GAP = 1.06
export const QUEUE_LIMIT = 5
export const SEPARATION = .69
export const STAFF_AISLE_Z = -1.65
const STAFF_PASS_OFFSET = .34

export function staffAisle(fromX:number,toX:number) {
  return STAFF_AISLE_Z+(toX>fromX?STAFF_PASS_OFFSET:-STAFF_PASS_OFFSET)
}

export function staffRoute(position:Point,target:Point):Point[] {
  if(Math.abs(position.x-target.x)<.02) return []
  const z=staffAisle(position.x,target.x)
  return [{x:position.x,z},{x:target.x,z}]
}

export function angleToward(from: number, target: number, rate: number) {
  const delta = Math.atan2(Math.sin(target-from),Math.cos(target-from))
  return from + delta*Math.min(rate,1)
}

export function advance(position: Point, target: Point, distance: number, neighbors: readonly Point[] = []) {
  const dx = target.x-position.x, dz = target.z-position.z
  const length = Math.hypot(dx,dz)
  if (length<.001) return { arrived:true, moving:false, angle:0 }
  let step = Math.min(length,distance)
  const ux = dx/length, uz = dz/length
  for (const neighbor of neighbors) {
    if (neighbor===position) continue
    const nx = neighbor.x-position.x, nz = neighbor.z-position.z
    const along = nx*ux+nz*uz
    if(along<=0) continue
    const sidewaysSquared = nx*nx+nz*nz-along*along
    if(sidewaysSquared>=SEPARATION*SEPARATION) continue
    const clearance = along-Math.sqrt(Math.max(0,SEPARATION*SEPARATION-sidewaysSquared))
    step = Math.max(0,Math.min(step,clearance))
  }
  position.x += ux*step
  position.z += uz*step
  return { arrived:length-step<.007, moving:step>.001, angle:Math.atan2(dx,dz) }
}
