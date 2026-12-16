import {expect, test} from '@playwright/test'

const slot='food-empire.r01-shared.v1'
const campaign=slot+'.campaign.v1'
const bay=slot+'.r02.v1'
const closedR01={production:'shared-v1',restaurantOpened:true,tutorialSkipped:true,journey:true,
  levels:[25,25,25],global:4,orders:23,sold:26,lifetime:450,coins:95,rewardClaimed:true,finaleSeen:true,sound:false}
const completeProfile={version:1,current:'R02',world:1,unlocked:['R01','R02'],
  completed:[{restaurant:'R01',orders:23,revenue:450,active:300},{restaurant:'R02',orders:253,revenue:40212,active:1065}],
  rewards:[{restaurant:'R01',crystals:10,coins:150},{restaurant:'R02',crystals:0,coins:380}],crystals:10,settings:{sound:false}}

test('map shows six worlds, all planned venues, crystals and a safe return',async({page},info)=>{
  await page.addInitScript(({bay,campaign,completeProfile})=>{
    if(localStorage.getItem(campaign)) return
    localStorage.setItem(campaign,JSON.stringify(completeProfile))
    localStorage.setItem(bay,JSON.stringify({production:'shared-v1',restaurantOpened:true,tutorialSkipped:true,journey:true,
      levels:[50,50,50],global:10,orders:253,sold:288,coins:200,lifetime:40212,rewardClaimed:true,finaleSeen:true}))
  },{bay,campaign,completeProfile})
  await page.goto('/?kitchen=shared')
  await page.locator('#world-map-button').click()
  const map=page.locator('.empire-map')
  await expect(map.locator('.map-summary')).toContainText('2/42')
  await expect(map.locator('.map-crystals')).toContainText('10')
  await expect(map.locator('[data-world]')).toHaveCount(6)
  await page.screenshot({path:info.outputPath('overview.png'),scale:'css',animations:'disabled'})
  for(let id=1;id<=6;id++) {
    await map.locator(`[data-world="${id}"]`).click()
    await expect(map.locator('[data-venue-id]')).toHaveCount(7)
    if(id>1) await expect(map.locator('[data-content="PLANNED"]')).toHaveCount(7)
    await page.screenshot({path:info.outputPath(`region-${id}.png`),scale:'css',animations:'disabled'})
    await map.getByRole('button',{name:'Все миры'}).click()
  }
  await map.getByRole('button',{name:'К ресторану'}).click()
  await expect(map.locator('.map-details')).toContainText('Мятная бухта')
  await expect(map.locator('.map-details')).toContainText('253 заказов')
  await page.screenshot({path:info.outputPath('r02.png'),scale:'css',animations:'disabled'})
  await map.getByRole('button',{name:'Закрыть карточку'}).click()
  await map.locator('[data-venue-id="R03"]').click()
  await expect(map.locator('.map-details')).toContainText('Появится в следующих обновлениях')
  await expect(map.locator('.map-details')).toContainText('Охлаждение партии, выбор сиропа')
  await expect(map.locator('.map-details').getByRole('button')).toHaveCount(1)
  await page.screenshot({path:info.outputPath('r03.png'),scale:'css',animations:'disabled'})
  await map.getByRole('button',{name:'Увеличить карту'}).click()
  expect(Number(await map.getAttribute('data-zoom'))).toBeGreaterThan(1.18)
  const viewport=map.locator('.map-viewport')
  const box=await viewport.boundingBox()
  expect(box).toBeTruthy()
  const zoomBefore=Number(await map.getAttribute('data-zoom'))
  await viewport.evaluate(el=>{
    const rect=el.getBoundingClientRect()
    const {x,y}=rect
    const emit=(type:string,pointerId:number,x:number,y:number)=>el.dispatchEvent(new PointerEvent(type,{
      pointerId,pointerType:'touch',clientX:x,clientY:y,bubbles:true,
    }))
    emit('pointerdown',1,x+60,y+60)
    emit('pointerdown',2,x+120,y+60)
    emit('pointermove',2,x+160,y+60)
    emit('pointerup',1,x+60,y+60)
    emit('pointerup',2,x+160,y+60)
  })
  expect(Number(await map.getAttribute('data-zoom'))).toBeGreaterThan(zoomBefore)
  await map.getByRole('button',{name:'В смену'}).click()
  await expect(map).toHaveCount(0)
  await expect(page.locator('.brand h1')).toHaveText('Мятная бухта')
  await page.locator('#world-map-button').click()
  await page.reload()
  await expect(map).toHaveCount(0)
  const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),campaign)
  expect(saved).toEqual(completeProfile)
})

test('map before LEVEL UP reads R01 completion and opens the existing transition',async({page},info)=>{
  await page.addInitScript(({slot,closedR01})=>{
    if(!localStorage.getItem(slot)) localStorage.setItem(slot,JSON.stringify(closedR01))
  },{slot,closedR01})
  await page.goto('/?kitchen=shared')
  await page.locator('#world-map-button').click()
  const map=page.locator('.empire-map')
  await expect(map.locator('.map-summary')).toContainText('1/42')
  await map.locator('[data-world="1"]').click()
  await map.locator('[data-venue-id="R01"]').click()
  await expect(map.locator('.map-details')).toContainText('Сладкий причал')
  await page.screenshot({path:info.outputPath('r01.png'),scale:'css',animations:'disabled'})
  await map.getByRole('button',{name:'Закрыть карточку'}).click()
  await map.locator('[data-venue-id="R02"]').click()
  await expect(map.locator('.map-details')).toContainText('Доступен')
  await map.getByRole('button',{name:'Условия LEVEL UP'}).click()
  await expect(page.locator('#panel-title')).toHaveText('LEVEL UP')
  await page.locator('#confirm-transition').click()
  await expect(page.locator('.brand h1')).toHaveText('Мятная бухта')
  const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),campaign)
  expect(saved.crystals).toBe(10)
  expect(saved.rewards).toHaveLength(1)
})

test('fresh shift stays paused across map gestures, landscape and a background event',async({page},info)=>{
  await page.goto('/?kitchen=shared')
  await page.locator('#open-restaurant').click()
  await page.locator('#first-crate').click()
  await page.locator('#world-map-button').click()
  const map=page.locator('.empire-map')
  await expect(map.locator('.map-summary')).toContainText('0/42')
  await expect(map.locator('.map-crystals')).toContainText('0')
  const before=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),slot)
  const size=page.viewportSize()!
  await page.setViewportSize({width:Math.max(size.height,680),height:Math.min(size.width,430)})
  await map.locator('[data-world="1"]').click()
  await map.getByRole('button',{name:'Увеличить карту'}).click()
  const field=await map.locator('.map-viewport').boundingBox()
  expect(field).toBeTruthy()
  await page.mouse.move(field!.x+field!.width*.55,field!.y+field!.height*.5)
  await page.mouse.down()
  await page.mouse.move(field!.x+field!.width*.27,field!.y+field!.height*.63,{steps:9})
  await page.mouse.up()
  await expect(map.locator('.map-details')).toBeHidden()
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true})
    document.dispatchEvent(new Event('visibilitychange'))
    Reflect.deleteProperty(document,'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const after=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),slot)
  expect(after.active).toBe(before.active)
  expect(after.coins).toBe(before.coins)
  await page.screenshot({path:info.outputPath('landscape.png'),scale:'css',animations:'disabled'})
  await map.getByRole('button',{name:'В смену'}).click()
  await expect(page.locator('.empire-map')).toHaveCount(0)
  expect(await page.evaluate(()=>document.querySelectorAll('#world canvas').length)).toBe(1)
})
