import './world-map.css'
import { mapGeometry, paintBuilding, paintMap, themeFor } from './world-map-art.ts'
import { worldTitles, type MapProgress } from './world-map-model.ts'

const statusNames={CURRENT:'Текущий',COMPLETED:'Завершён',AVAILABLE:'Доступен',LOCKED:'Заблокирован'}
const worldName=(id:number)=>worldTitles[id-1] ?? `Мир ${id}`
const number=new Intl.NumberFormat('ru-RU')
const mapIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/></svg>'
const closeIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>'
const defaultOptions={passive:false} as const

export function openWorldMap(progress:MapProgress, onClose:(transition:boolean)=>void) {
  const life=new AbortController()
  const signals={signal:life.signal}
  const dialog=document.createElement('dialog')
  dialog.className='empire-map'
  dialog.setAttribute('aria-labelledby','empire-map-title')
  dialog.innerHTML=`
    <header class="map-header">
      <div class="map-brand">${mapIcon}<div><small>FOOD EMPIRE</small><h2 id="empire-map-title">Карта мира</h2></div></div>
      <div class="map-summary"><span><strong>${progress.completed}/${progress.total}</strong> ресторанов</span>
      <span><strong>${progress.worldsDone}/${progress.worlds.length}</strong> миров</span>
      <span class="map-crystals" aria-label="Кристаллы: ${progress.crystals}">◆ <strong>${progress.crystals}</strong></span></div>
      <button class="map-control map-close" type="button" aria-label="Закрыть карту" data-action="close">${closeIcon}</button>
    </header>
    <div class="map-context"><div><strong id="map-view-title"></strong><small id="map-view-detail"></small></div>
      <button type="button" class="map-control" data-action="overview" hidden>Все миры</button>
    </div>
    <div class="map-viewport" aria-label="Маршруты ресторанов" tabindex="0">
      <div class="map-plane"><canvas class="map-drawing" aria-hidden="true"></canvas><div class="map-pins"></div></div>
    </div>
    <aside class="map-details" aria-label="Ресторан" hidden></aside>
    <footer class="map-footer">
      <div class="map-zoom">
        <button type="button" class="map-control" data-action="out" aria-label="Уменьшить карту">−</button>
        <button type="button" class="map-control" data-action="in" aria-label="Увеличить карту">+</button>
      </div>
      <button type="button" class="map-control map-locate" data-action="locate">К ресторану</button>
      <span class="map-paused">Смена на паузе</span>
      <button type="button" class="map-control map-return" data-action="close">В смену</button>
    </footer>`
  document.body.append(dialog)
  const viewport=dialog.querySelector<HTMLDivElement>('.map-viewport')!
  const plane=dialog.querySelector<HTMLDivElement>('.map-plane')!
  const canvas=dialog.querySelector<HTMLCanvasElement>('.map-drawing')!
  const pins=dialog.querySelector<HTMLDivElement>('.map-pins')!
  const details=dialog.querySelector<HTMLElement>('.map-details')!
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
  const completed=new Set(progress.worlds.flatMap(world=>world.venues.filter(venue=>progress.venue(venue.id).status==='COMPLETED').map(venue=>venue.id)))
  let world:number|null=null, selected:string|null=null, openingTransition=false
  let geometry=mapGeometry(false,true,progress.worlds.length)
  let zoom=1, x=0, y=0, fit=1, suppressClick=false
  const pointers=new Map<number,{x:number;y:number}>()
  let dragged=false

  function paint() {
    const group=progress.worlds.find(entry=>entry.id===world)
    const overview=!group
    const entries=group?.venues ?? progress.worlds.flatMap(entry=>entry.venues)
    geometry=mapGeometry(viewport.clientWidth<viewport.clientHeight,overview,overview?progress.worlds.length:entries.length)
    const {width,height,points}=geometry
    const dpr=Math.min(devicePixelRatio,1.3,1_400/Math.max(width,height))
    canvas.width=Math.round(width*dpr)
    canvas.height=Math.round(height*dpr)
    canvas.getContext('2d')?.setTransform(dpr,0,0,dpr,0,0)
    const ctx=canvas.getContext('2d')
    if(ctx) paintMap(ctx,geometry,world,entries,completed,progress.worlds.map(entry=>entry.id))
    plane.style.width=`${width}px`
    plane.style.height=`${height}px`
    const focused=(document.activeElement as HTMLElement|null)?.dataset.pin
    if(overview) {
      pins.innerHTML=progress.worlds.map((entry,i)=>{
        const current=entry.id===progress.world
        return `<button type="button" class="map-pin world-pin ${current?'is-current':''} ${entry.unlocked && entry.id>1 && entry.done===0?'new-world':''}" data-pin="world-${entry.id}" data-world="${entry.id}"
          style="left:${points[i].x}px;top:${points[i].y+45}px" aria-label="${worldName(entry.id)}. ${entry.done} из ${entry.total}. ${entry.unlocked?'Открыт':'Заблокирован'}">
          <span class="pin-region">${entry.unlocked?themeFor(entry.id).mark:'○'}</span><strong>${worldName(entry.id)}</strong>
          <small>${entry.done}/${entry.total} · ${entry.unlocked?'Открыт':'Закрыт'}</small>
          <progress value="${entry.done}" max="${entry.total}" aria-label="Прогресс мира"></progress></button>`
      }).join('')
    } else {
      pins.innerHTML=entries.map((entry,i)=>{
        const info=progress.venue(entry.id)
        return `<button type="button" class="map-pin venue-pin ${info.active?'is-current':''}" data-pin="${entry.id}" data-venue-id="${entry.id}"
          data-status="${info.status}" data-content="${info.development}" aria-pressed="${selected===entry.id}"
          style="left:${points[i].x}px;top:${points[i].y+22}px" aria-label="${entry.name}. ${statusNames[info.status]}">
          <span class="pin-region">${info.status==='COMPLETED'?'✓':info.active?'◆':info.status==='AVAILABLE'?'✦':entry.id}</span>
          <strong>${entry.name}</strong></button>`
      }).join('')
    }
    if(focused) [...pins.querySelectorAll<HTMLButtonElement>('[data-pin]')].find(button=>button.dataset.pin===focused)?.focus({preventScroll:true})
    dialog.querySelector('#map-view-title')!.textContent=group?worldName(group.id):'Ресторанная империя'
    dialog.querySelector('#map-view-detail')!.textContent=group?
      `${group.done} из ${group.total} · ${group.unlocked?themeFor(group.id).description:'Откроется после завершения предыдущего мира'}`:
      `Текущий мир · ${worldName(progress.world)} · ${progress.venue(progress.current).entry.name}${progress.playableDone===progress.playableTotal?' · Доступные рестораны пройдены':''}`
    dialog.querySelector<HTMLButtonElement>('[data-action="overview"]')!.hidden=overview
    fit=Math.min(viewport.clientWidth/width,viewport.clientHeight/height)
    move()
  }
  function move(smooth=false) {
    const scale=fit*zoom
    const boundX=Math.max(0,(geometry.width*scale-viewport.clientWidth)/2)
    const boundY=Math.max(0,(geometry.height*scale-viewport.clientHeight)/2)
    x=Math.max(-boundX,Math.min(boundX,x))
    y=Math.max(-boundY,Math.min(boundY,y))
    plane.style.transition=smooth && !reduce?'transform 250ms ease-out':'none'
    plane.style.transform=`translate3d(${viewport.clientWidth/2+x}px,${viewport.clientHeight/2+y}px,0) scale(${scale}) translate(-50%,-50%)`
    plane.style.setProperty('--pin-scale',String(Math.max(.9,Math.min(3.2,.92/Math.max(.25,scale)))))
    dialog.dataset.zoom=zoom.toFixed(2)
    dialog.querySelector<HTMLButtonElement>('[data-action="out"]')!.disabled=zoom<=1
    dialog.querySelector<HTMLButtonElement>('[data-action="in"]')!.disabled=zoom>=2.7
  }
  function setZoom(value:number,atX=viewport.clientWidth/2,atY=viewport.clientHeight/2,smooth=false) {
    const next=Math.max(1,Math.min(2.7,value))
    const ratio=next/zoom
    x+= (atX-viewport.clientWidth/2-x)*(1-ratio)
    y+= (atY-viewport.clientHeight/2-y)*(1-ratio)
    zoom=next
    move(smooth)
  }
  function switchWorld(id:number|null) {
    world=id
    selected=null
    details.hidden=true
    details.replaceChildren()
    zoom=1
    x=y=0
    dialog.dataset.world=String(id ?? 'overview')
    paint()
  }
  function select(id:string,focus=false) {
    const info=progress.venue(id),entry=info.entry
    selected=id
    pins.querySelectorAll('[data-venue-id]').forEach(pin=>pin.setAttribute('aria-pressed',String((pin as HTMLElement).dataset.venueId===id)))
    details.hidden=false
    const blocked=info.predecessor?(info.predecessorDone?`«${info.predecessor.name}» уже завершён.`:`Сначала завершите «${info.predecessor.name}».`):'Первое заведение кампании.'
    const condition=info.development==='PLANNED'?
      `Появится в следующих обновлениях. ${blocked}`:
      info.canTransition?'Условия выполнены. Подтвердите переход через LEVEL UP.':
      info.status==='LOCKED' && progress.legacy?'Этот слот сохраняет прежнюю экономику R01. Для кампании доступен отдельный профиль общей кухни.':
      info.status==='LOCKED'?`${blocked} Для перехода нужны три модуля, уровень 25 и выполненные цели R01.`:
      info.status==='COMPLETED'?'Цели ресторана выполнены.': 'Ваша текущая смена.'
    const history=info.history
    const metrics=history?[`${number.format(Number(history.orders)||0)} заказов`,`${number.format(Number(history.revenue)||0)} монет выручки`,`${Math.floor((Number(history.active)||0)/60)} мин игры`].join(' · '):''
    const reward=id==='R01'?'За завершение · 150 монет. За переход · 10 кристаллов.':id==='R02'?'За завершение · 380 монет':''
    const picture=id==='R01'?'/map/r01.webp':id==='R02'?'/map/r02.webp':null
    details.innerHTML=`
      <div class="map-miniature">${picture?`<img src="${picture}" alt="">`:'<canvas width="250" height="160" aria-hidden="true"></canvas>'}</div>
      <div class="map-venue-copy">
        <div class="map-overline">${entry.id} · ${worldName(entry.world)}</div>
        <h3 tabindex="-1">${entry.name}</h3>
        <div class="map-venue-status">${statusNames[info.status]}${info.development==='PLANNED'?' · Запланирован':''}</div>
        <p>${entry.menu} · ${entry.service}</p>${entry.process?`<p>${entry.process}</p>`:''}<p>${condition}</p>
        ${metrics?`<p>${metrics}</p>`:''}${info.active && info.status!=='COMPLETED'?`<p>Прогресс смены · ${info.progress}%</p>`:''}${reward?`<p class="map-reward">${reward}</p>`:''}
        ${info.active?'<button type="button" class="map-control map-return" data-action="close">Продолжить</button>':
          info.canTransition?'<button type="button" class="map-control map-return" data-action="transition">Условия LEVEL UP</button>':''}
      </div>
      <button type="button" class="map-control map-detail-close" aria-label="Закрыть карточку" data-action="details">${closeIcon}</button>`
    const thumbnail=details.querySelector('canvas')?.getContext('2d')
    if(thumbnail) {
      thumbnail.fillStyle=themeFor(entry.world).turf
      thumbnail.fillRect(0,0,250,160)
      paintBuilding(thumbnail,125,124,1.2,entry,Number(entry.id.slice(1))-1)
    }
    const group=progress.worlds.find(item=>item.id===world)
    const point=geometry.points[group?.venues.findIndex(item=>item.id===id) ?? -1]
    if(point) {
      zoom=Math.max(zoom,1.18)
      const scale=fit*zoom
      x=(geometry.width/2-point.x)*scale
      y=(geometry.height/2-point.y)*scale-(viewport.clientHeight<590?60:32)
      move(true)
    }
    if(focus) details.querySelector('h3')?.focus({preventScroll:true})
  }
  function point(event:PointerEvent) {
    const box=viewport.getBoundingClientRect()
    return {x:event.clientX-box.left,y:event.clientY-box.top}
  }
  viewport.addEventListener('pointerdown',event=>{
    if(event.pointerType==='mouse' && event.button!==0) return
    if(!pointers.size) {dragged=false;suppressClick=false}
    pointers.set(event.pointerId,point(event))
    if(pointers.size>=2) dragged=true
  },signals)
  viewport.addEventListener('pointermove',event=>{
    const old=pointers.get(event.pointerId)
    if(!old) return
    const next=point(event)
    const other=[...pointers].find(([id])=>id!==event.pointerId)?.[1]
    if(!dragged && Math.hypot(next.x-old.x,next.y-old.y)<7) return
    dragged=true
    if(event.isTrusted) viewport.setPointerCapture(event.pointerId)
    pointers.set(event.pointerId,next)
    if(other) {
      const was=Math.hypot(old.x-other.x,old.y-other.y)
      const now=Math.hypot(next.x-other.x,next.y-other.y)
      if(was>0) setZoom(zoom*now/was,(old.x+other.x)/2,(old.y+other.y)/2)
      x+=(next.x-old.x)/2;y+=(next.y-old.y)/2
    } else {
      x+=next.x-old.x;y+=next.y-old.y
    }
    move()
  },signals)
  function release(event:PointerEvent) {
    pointers.delete(event.pointerId)
    if(dragged) suppressClick=true
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'] as const) {
    dialog.addEventListener(name,release,signals)
  }
  viewport.addEventListener('pointerleave',event=>{
    if(!viewport.hasPointerCapture(event.pointerId)) release(event)
  },signals)
  viewport.addEventListener('wheel',event=>{
    event.preventDefault()
    const box=viewport.getBoundingClientRect()
    setZoom(zoom*Math.exp(-event.deltaY*.002),event.clientX-box.left,event.clientY-box.top)
  },{...signals,...defaultOptions})
  viewport.addEventListener('keydown',event=>{
    switch(event.key) {
      case '+': case '=': setZoom(zoom+.27); break
      case '-': setZoom(zoom-.27); break
      case 'ArrowLeft': x+=50;move();break
      case 'ArrowRight': x-=50;move();break
      case 'ArrowUp': y+=50;move();break
      case 'ArrowDown': y-=50;move();break
      default:return
    }
    event.preventDefault()
  },signals)
  dialog.addEventListener('click',event=>{
    const button=(event.target as Element).closest<HTMLButtonElement>('button')
    if(!button) return
    if(event.detail && suppressClick && button.dataset.pin) return
    if(button.dataset.world) {
      const id=Number(button.dataset.world)
      switchWorld(id)
      if(id===progress.world) pins.querySelector<HTMLButtonElement>('.is-current')?.focus({preventScroll:true})
      else viewport.focus({preventScroll:true})
    } else if(button.dataset.venueId) select(button.dataset.venueId,event.detail===0)
    switch(button.dataset.action) {
      case 'close':dialog.close();break
      case 'transition':openingTransition=true;dialog.close();break
      case 'details': details.hidden=true;details.replaceChildren()
        ;[...pins.querySelectorAll<HTMLButtonElement>('[data-pin]')].find(pin=>pin.dataset.pin===selected)?.focus({preventScroll:true})
        selected=null
        pins.querySelectorAll('[aria-pressed]').forEach(pin=>pin.setAttribute('aria-pressed','false'))
        break
      case 'overview':switchWorld(null);viewport.focus({preventScroll:true});break
      case 'locate':switchWorld(progress.world);select(progress.current,event.detail===0);break
      case 'out':setZoom(zoom-.27,undefined,undefined,true);break
      case 'in':setZoom(zoom+.27,undefined,undefined,true);break
    }
  },signals)
  const resize=new ResizeObserver(()=>paint())
  dialog.addEventListener('close',()=>{
    life.abort()
    resize.disconnect()
    canvas.width=0; canvas.height=0
    dialog.remove()
    onClose(openingTransition)
  },{once:true})
  dialog.showModal()
  switchWorld(null)
  resize.observe(viewport)
}
