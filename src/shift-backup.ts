/** Independent fallback for the user's restaurant shift, scoped to its exact save key. */
export type ShiftStorage=Pick<Storage,'getItem'|'setItem'>
export const shiftBackupKey=(key:string)=>key+'.last-good'

export function validShift(raw:string|null):raw is string {
  if(raw===null) return false
  try {
    const s=JSON.parse(raw)
    const valid=(n:unknown):n is number=>typeof n==='number' && Number.isSafeInteger(n) && n>=0
    return !!s && typeof s==='object' && !Array.isArray(s) &&
      Array.isArray(s.levels) && s.levels.length===3 && s.levels.every(valid) &&
      valid(s.coins) && valid(s.sold) &&
      (s.paid===undefined || (Array.isArray(s.paid) && s.paid.length===3 && s.paid.every(valid))) &&
      (s.income===undefined || Array.isArray(s.income))
  } catch { return false }
}

export function recoverShift(primary:string|null,backup:string|null) {
  return validShift(primary)?primary:validShift(backup)?backup:null
}

/** Preserve a validated previous snapshot; never replace it with a corrupt primary.
 * Throw on primary write failure. Backup failure must not block a healthy primary.
 */
export function writeShift(storage:ShiftStorage,key:string,next:string,previous:string|null) {
  if(!validShift(next)) throw new Error('Invalid restaurant checkpoint')
  if(storage.getItem(key)!==previous) throw new Error('Restaurant checkpoint changed')
  storage.setItem(key,next)
  try {
    if(validShift(previous) && previous!==next) storage.setItem(shiftBackupKey(key),previous)
    else if(!validShift(storage.getItem(shiftBackupKey(key)))) storage.setItem(shiftBackupKey(key),next)
  } catch { /* primary checkpoint was committed successfully */ }
}
