export function createAudio(enabled:()=>boolean) {
  let context:AudioContext|undefined
  async function chime(kind:'tier'|'finish'|'perk') {
    if(!enabled() || !window.AudioContext) return
    try {
      context ??= new AudioContext()
      if(context.state==='suspended') await context.resume()
      const notes = kind==='finish'?[523.25,659.25,783.99,1046.5]:kind==='tier'?[659.25,783.99,1046.5]:[523.25,783.99]
      notes.forEach((hz,index)=>{
        const pitch = context!.createOscillator(), envelope = context!.createGain()
        const at = context!.currentTime + index*.095
        pitch.type='sine'
        pitch.frequency.value=hz
        envelope.gain.setValueAtTime(.0001,at)
        envelope.gain.exponentialRampToValueAtTime(.085,at+.025)
        envelope.gain.exponentialRampToValueAtTime(.0001,at+.31)
        pitch.connect(envelope).connect(context!.destination)
        pitch.start(at)
        pitch.stop(at+.32)
      })
    } catch { /* Audio availability varies by device. */ }
  }
  return {chime}
}
