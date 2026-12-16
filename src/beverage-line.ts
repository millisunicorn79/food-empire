export const berryLighthouse = {
  restaurant:'R03',
  description:'Охлаждение партии, выбор сиропа и выдача на общей стойке.',
  coolingSeconds:5,
  batchSize:4,
  storage:8,
  syrups:{
    lemonade:{title:'Лимонад',seconds:1.35},
    mors:{title:'Ягодный морс',seconds:1.8},
  },
} as const

export type Syrup=keyof typeof berryLighthouse.syrups
type DrinkOrder=Readonly<{id:number;syrup:Syrup;portions:number}>
type Mixing={order:DrinkOrder;left:number}

export class BeverageLine {
  private latest=0
  private cold=0
  private cooling:number|null=null
  private mixing:Mixing|null=null
  private queue:DrinkOrder[]=[]
  private ready=new Map<number,DrinkOrder>()

  get chilled() { return this.cold }
  get waiting() { return this.queue.length }
  get active() { return this.mixing?.order }

  order(id:number,syrup:Syrup,portions:number) {
    if(!Number.isSafeInteger(id) || id<=this.latest || !Object.hasOwn(berryLighthouse.syrups,syrup) ||
      !Number.isInteger(portions) || portions<1 || portions>3) return false
    this.latest=id
    this.queue.push({id,syrup,portions})
    return true
  }

  collect(id:number) {
    const order=this.ready.get(id)
    if(order) this.ready.delete(id)
    return order
  }

  cancel(id:number) {
    const waiting=this.queue.findIndex(order=>order.id===id)
    if(waiting!==-1) {
      this.queue.splice(waiting,1)
      return true
    }
    // A drink with syrup cannot be returned to the chilled base.
    if(this.mixing?.order.id===id) {
      this.mixing=null
      return true
    }
    return this.ready.delete(id)
  }

  tick(seconds:number) {
    if(!Number.isFinite(seconds) || seconds<0) return
    const config=berryLighthouse
    while(true) {
      if(this.cooling===0) {
        this.cold+=config.batchSize
        this.cooling=null
      }
      if(this.mixing?.left===0) {
        this.ready.set(this.mixing.order.id,this.mixing.order)
        this.mixing=null
      }
      const next=this.queue[0]
      if(!this.mixing && next && this.cold>=next.portions) {
        this.queue.shift()
        this.cold-=next.portions
        this.mixing={order:next,left:config.syrups[next.syrup].seconds+.18*(next.portions-1)}
      }
      if(this.cooling===null && this.cold+config.batchSize<=config.storage) this.cooling=config.coolingSeconds
      if(seconds===0 || this.cooling===null && !this.mixing) return
      const step=Math.min(seconds,this.cooling ?? Infinity,this.mixing?.left ?? Infinity)
      if(this.cooling!==null) this.cooling-=step
      if(this.mixing) this.mixing.left-=step
      seconds-=step
    }
  }
}
