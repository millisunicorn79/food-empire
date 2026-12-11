import { expect, test, type Page } from '@playwright/test'
const key3 = 'food-empire.v3'
const key2 = 'food-empire.v2'
const base = (coins:number,levels:number[]=[1,0,0])=>({coins,levels,orders:0,sold:0,sound:false})
const data = (page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key3)
async function seed(page:Page,key:string,state:Record<string,unknown>) {
  await page.addInitScript(({key,state})=>{
    if(localStorage.getItem(key)===null) localStorage.setItem(key,JSON.stringify(state))
  },{key,state})
}

test('first order pays only after handoff and buys the first upgrade in the scene',async({page})=>{
  const faults:string[]=[]
  page.on('pageerror', fault=>faults.push(fault.message))
  await page.addInitScript(()=>{
    const snapshotCookingBalance = () => {
      const meter = document.querySelector<HTMLElement>('.meter[data-station="0"]')
      if(!meter || meter.hidden) return
      meter.dataset.firstCookingBalance = document.getElementById('coins')!.textContent!
      observer.disconnect()
    }
    const observer = new MutationObserver(snapshotCookingBalance)
    observer.observe(document, {subtree:true, attributes:true, attributeFilter:['hidden']})
  })
  await seed(page,key3,base(0))
  await page.goto('/')
  const classic = page.locator('.station-pin[data-station="0"]')
  await expect(page.locator('#world canvas')).toBeVisible()
  await expect(page.locator('#coins')).toHaveText('0')
  await expect(page.locator('.order[data-station="0"] b').first()).toHaveText('1')
  await expect(classic).toBeEnabled()
  await expect(classic.locator('.pin-cost')).toHaveText('10')
  await expect(page.locator('.meter[data-station="0"]')).toHaveAttribute('data-first-cooking-balance','0')
  await expect.poll(async()=> (await data(page)).paid[0],{timeout:35000}).toBeGreaterThan(0)
  const first = await data(page)
  expect(first.income[0][1]).toBe(5)
  expect(first.income[0][0]).toBeGreaterThanOrEqual(5)
  expect(first.income[0][0]).toBeLessThanOrEqual(10)
  await expect.poll(async()=> (await data(page)).coins,{timeout:35000}).toBeGreaterThanOrEqual(10)
  expect((await data(page)).income[1][0]).toBeGreaterThanOrEqual(15)
  expect((await data(page)).income[1][0]).toBeLessThanOrEqual(30)
  await classic.click()
  await page.locator('[data-local-buy]').click()
  await page.locator('#stations-tab').click()
  await expect(page.locator('#level-0')).toHaveText('2')
  await expect(page.locator('#forecast-0')).toContainText('→')
  await page.keyboard.press('Escape')
  await page.locator('#settings').click()
  await page.locator('#pause').click()
  await expect(page.locator('#status')).toHaveText('Пауза')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width)
  expect(faults).toEqual([])
})

test('service counters unlock in sequence, bulk upgrades work, and global bonuses are purchasable',async({page})=>{
  await seed(page,key3,{...base(1_000_000),orders:55,sold:55})
  await page.goto('/')
  await page.locator('#stations-tab').click()
  await expect(page.locator('#buy-2')).toBeDisabled()
  await page.locator('#buy-1').click()
  await page.locator('#buy-2').click()
  await page.locator('#qty-10').click()
  await page.locator('#buy-0').click()
  await expect(page.locator('#level-0')).toHaveText('11')
  await expect(page.locator('#forecast-0')).toHaveText(/Оценка: .* → .* монет\/мин/)
  await expect(page.locator('#station-flow-0')).toContainText('заказов за 60 с')
  await page.locator('#qty-5').click()
  await expect(page.locator('#station-comparison-0')).toContainText('11 → 16')
  await page.locator('#buy-0').click()
  await expect(page.locator('#level-0')).toHaveText('16')
  await page.locator('#qty-25').click()
  await expect(page.locator('#station-comparison-0')).toContainText('16 → 41')
  await page.locator('#buy-0').click()
  await expect(page.locator('#level-0')).toHaveText('41')
  await page.locator('#qty-max').click()
  await page.locator('#buy-1').click()
  await expect(page.locator('#level-1')).toHaveText('100')
  await page.locator('#close').click()
  await page.locator('#progress-tab').click()
  await page.locator('#buy-perk').click()
  await expect(page.locator('.next-perk')).toContainText('Горячие печи I')
  expect((await data(page)).global).toBe(1)
})

test('migrates the v0.2 save and persists staff and equipment upgrades',async({page})=>{
  const old = {coins:5000,sold:66,orders:42,levels:[23,17,9],chefs:1,cashiers:2,traffic:1}
  await seed(page,key2,old)
  await page.addInitScript(key=>{
    document.addEventListener('food-empire:ready',()=>{
      document.documentElement.dataset.migrated=localStorage.getItem(key) ?? ''
    },{once:true})
  },key3)
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-boot','ready')
  const migrated=JSON.parse((await page.locator('html').getAttribute('data-migrated')) ?? '{}')
  expect(migrated.coins).toBe(old.coins)
  expect(migrated.levels).toEqual(old.levels)
  expect(migrated.sold).toBe(old.sold)
  expect(migrated.cashiers).toBe(old.cashiers)
  await page.locator('#team-tab').click()
  await page.locator('#hire-chefs').click()
  await page.locator('#hire-cashiers').click()
  await page.locator('#hire-walking').click()
  await page.locator('#hire-prep').click()
  expect(await data(page)).toMatchObject({chefs:2,cashiers:3,walking:1,prep:1})
  await page.reload()
  expect(await data(page)).toMatchObject({levels:old.levels,chefs:2,cashiers:3,walking:1,prep:1})
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key2)).toEqual(old)
})

test('fully staffed physical lanes hand off repeated multi-portion orders without stalls',async({page})=>{
  const faults:string[]=[]
  page.on('pageerror', fault=>faults.push(fault.message))
  await seed(page,key3,{...base(50,[55,55,55]),global:28,chefs:3,cashiers:3,traffic:4,walking:4,prep:4})
  await page.addInitScript(()=>{
    Math.random=()=>.04
    const observed = new Set<string>()
    const observer = new MutationObserver(records=>{
      for(const {target,oldValue} of records) {
        const node = target as HTMLElement
        if(oldValue) observed.add(node.dataset.station+':'+oldValue)
        if(node.dataset.serviceState) observed.add(node.dataset.station+':'+node.dataset.serviceState)
      }
      document.documentElement.dataset.trayHistory = Array.from(observed).join(' ')
    })
    observer.observe(document,{subtree:true,attributes:true,attributeOldValue:true,attributeFilter:['data-service-state']})
  })
  await page.goto('/')
  for(const station of [0,1,2]) {
    const row = page.locator('.order[data-station="'+station+'"]:visible').first()
    await expect(row.locator('b')).toHaveText('3',{timeout:45000})
  }
  await expect.poll(async()=> (await data(page)).paid.every((n:number)=>n>0),{timeout:45000}).toBe(true)
  const paid = (await data(page)).paid
  await expect.poll(async()=> (await data(page)).paid.every((n:number,i:number)=>n>paid[i]),{timeout:45000}).toBe(true)
  for(const station of [0,1,2]) {
    const phases = await page.locator('html').getAttribute('data-tray-history')
    const seen = new Set(phases?.split(' '))
    for(const phase of ['cook:0','carry:3','handoff:3','waiting:0']) expect(seen.has(station+':'+phase)).toBe(true)
  }
  const served = await data(page)
  expect(served.sold).toBe(served.orders*3)
  expect(served.coins).toBe(served.lifetime+50)
  expect(served.tips).toBeGreaterThan(0)
  await expect.poll(async()=>new Set(await page.locator('.order[data-look]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('data-look')))).size,{timeout:35000}).toBeGreaterThanOrEqual(20)
  expect(faults).toEqual([])
})

test('returning offline credits one capped payout and preserves it on reload',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-01-01T00:00:00Z'))
  await page.addInitScript(key=>{
    if(localStorage.getItem(key)===null) {
      localStorage.setItem(key,JSON.stringify({coins:50,sold:5,orders:5,levels:[1,0,0],active:60,
        income:[[59,120]],lastSeen:Date.now()-8*3600*1000,sound:false}))
    }
  },key3)
  await page.goto('/')
  await expect(page.locator('#panel-title')).toHaveText('С возвращением')
  expect(await data(page)).toMatchObject({coins:14450,offline:14400,orders:5})
  await page.locator('#accept-offline').click()
  await expect(page.locator('#panel')).toBeHidden()
  await expect.poll(async()=> (await data(page)).offlineNotice).toBeNull()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-boot','ready')
  await expect(page.locator('#panel')).toBeHidden()
  expect((await data(page)).offline).toBe(14400)
})

test('the last perk completes the venue and exposes the next restaurant handoff',async({page})=>{
  await seed(page,key3,{...base(1_000_000,[100,100,100]),global:29,orders:380,sold:810})
  await page.goto('/')
  await page.locator('#progress-tab').click()
  await page.locator('#buy-perk').click()
  await expect(page.locator('#panel-title')).toHaveText('Пончиковая завершена')
  await expect(page.locator('#progress-value')).toHaveText('100%')
  await expect(page.locator('[data-next-restaurant="restaurant-2"]')).toBeVisible()
  await page.locator('#end-finale').click()
  expect(await data(page)).toMatchObject({global:30,finaleSeen:true})
})

test('frames the queue above equipment and captures the pier and income forecast',async({page},testInfo)=>{
  await seed(page,key3,{...base(540,[28,13,0]),global:6,chefs:1,cashiers:1,orders:28,sold:53,active:60,income:[[26,72],[55,124]]})
  await page.addInitScript(()=>{ Math.random=()=>.24 })
  await page.goto('/')
  await expect(page.locator('.meter:visible').first()).toBeVisible()
  await expect(page.locator('.brand span')).toHaveText((await page.title()).replace('FOOD EMPIRE ',''))
  const pin = page.locator('.station-pin[data-station="0"]')
  for (const zoomed of [false, true]) {
    await expect.poll(() => page.evaluate(() => {
      const guest = [...document.querySelectorAll<HTMLElement>('.order[data-station="0"]')]
        .find(node=>!node.hidden)
      const dock = document.querySelector('.dock')!
      if(!guest) return false
      const guestBottom = guest.getBoundingClientRect().bottom
      const dockTop = dock.getBoundingClientRect().top
      return [...document.querySelectorAll('.station-pin')].every(node=>{
        const bounds = node.getBoundingClientRect()
        return guestBottom<bounds.top && bounds.left>=0 && bounds.right<=innerWidth && bounds.bottom<dockTop
      })
    })).toBe(true)
    await page.locator('#zoom').click()
    await expect(page.locator('#zoom')).toHaveAttribute('aria-pressed',String(!zoomed))
  }
  await expect(pin).toBeInViewport()
  const profile=testInfo.project.name.split(' ')[0].toLowerCase()
  const output=process.env.FOOD_EMPIRE_CAPTURE
  await page.screenshot({path:output?output+'/'+profile+'-game.png':testInfo.outputPath('game.png'),scale:'css'})
  await page.locator('#stations-tab').click()
  await expect(page.locator('#forecast-0')).toBeVisible()
  await page.screenshot({path:output?output+'/'+profile+'-upgrades.png':testInfo.outputPath('upgrades.png'),scale:'css',animations:'disabled'})
})

for (const orientation of ['portrait', 'landscape']) {
  test(`touch controls open panels and zoom in ${orientation}`, async ({page, hasTouch}) => {
    test.skip(!hasTouch, 'Requires a touch device profile')
    const portrait = page.viewportSize()!
    const viewport = orientation==='portrait' ? portrait : {width:portrait.height, height:portrait.width}
    await page.setViewportSize(viewport)
    await page.emulateMedia({reducedMotion:'reduce'})
    await page.goto('/')
    await page.locator('#open-without-guide').tap()
    await expect(page.locator('html')).toHaveAttribute('data-boot','ready')
    const zoom = page.locator('#zoom')
    await zoom.tap()
    await expect(zoom).toHaveAttribute('aria-pressed','true')
    await zoom.tap()
    await expect(zoom).toHaveAttribute('aria-pressed','false')
    for (const [id, title] of [['stations-tab','Станции'],['team-tab','Команда'],['progress-tab','Развитие'],['settings','Настройки']]) {
      await page.locator('#'+id).tap()
      await expect(page.locator('#panel-title')).toHaveText(title)
      await page.locator('#close').tap()
      await expect(page.locator('#panel')).toBeHidden()
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
  })
}

test('new shift opens once and the free starter crate survives reload',async({page})=>{
  await page.goto('/')
  await expect(page.locator('#open-restaurant')).toBeVisible()
  expect(await data(page)).toMatchObject({restaurantOpened:false,levels:[0,0,0],coins:5,orders:0})
  await page.locator('#open-restaurant').click()
  await expect(page.locator('#first-crate')).toHaveClass(/tutorial-target/)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-boot','ready')
  await expect(page.locator('#panel')).toBeHidden()
  await page.locator('#first-crate').click()
  await expect.poll(()=>data(page)).toMatchObject({restaurantOpened:true,levels:[1,0,0],coins:5})
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-boot','ready')
  await expect(page.locator('#first-crate')).not.toHaveClass(/locked/)
  expect((await data(page)).levels).toEqual([1,0,0])
})

for(const phase of ['cook','carry','staff'] as const) {
  test(`reloading during ${phase} preserves paid orders and reconstructs the kitchen`,async({page})=>{
    await seed(page,key3,{
      ...base(150,[12,0,0]),journey:true,restaurantOpened:true,tutorialSkipped:true,
      orders:20,sold:20,cashiers:3,lifetime:100,paid:[20,0,0],nextTicket:21,
    })
    await page.addInitScript(({key,phase})=>{
      if(sessionStorage.getItem('qa-before-reload')) {
        addEventListener('DOMContentLoaded',()=>{
          document.documentElement.dataset.qaReloadPhase=sessionStorage.getItem('qa-reload-phase') ?? ''
        },{once:true})
        return
      }
      const observer=new MutationObserver(records=>{
        const found=records.some(({target})=>{
          const meter=target as HTMLElement
          if(!meter.matches('.meter[data-station="'+(phase==='staff'?1:0)+'"]')) return false
          return phase==='staff'?Number(meter.dataset.teamMoving)>0:meter.dataset.serviceState?.startsWith(phase+':')
        })
        if(!found) return
        observer.disconnect()
        addEventListener('pagehide',()=>{
          sessionStorage.setItem('qa-before-reload',localStorage.getItem(key)!)
          sessionStorage.setItem('qa-reload-phase',phase)
        },{once:true})
        location.reload()
      })
      observer.observe(document,{subtree:true,attributes:true,attributeFilter:['data-service-state','data-team-moving']})
    },{key:key3,phase})
    await page.goto('/')
    if(phase==='staff') await page.locator('#vanilla-crate').click()
    await expect(page.locator('html')).toHaveAttribute('data-qa-reload-phase',phase,{timeout:75000})
    await expect(page.locator('html')).toHaveAttribute('data-boot','ready')
    const before=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('qa-before-reload')!))
    expect(before).toBeTruthy()
    const loaded=await data(page)
    for(const field of ['coins','orders','sold','lifetime','paid','levels','cashiers']) {
      expect(loaded[field],field).toEqual(before[field])
    }
    if(phase==='staff') {
      expect(loaded.levels).toEqual([12,1,0])
      await expect(page.locator('.meter[data-station="1"]')).toHaveAttribute('data-team-moving','0')
    }
    await expect.poll(async()=> (await data(page)).orders,{timeout:55000}).toBeGreaterThan(before.orders)
    const settled=await data(page)
    expect(settled.coins-loaded.coins).toBe(settled.lifetime-loaded.lifetime)
    expect(settled.paid.some((ticket:number,id:number)=>ticket>before.paid[id])).toBe(true)
  })
}

test('shared production upgrades all open modules and preserves legacy progress in a separate profile',async({page})=>{
  const legacy={...base(321,[70,30,12]),chefs:2,rewardClaimed:true,restaurantOpened:false}
  await seed(page,key3,legacy)
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-boot','ready')
  expect(await data(page)).toMatchObject(legacy)
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('food-empire.spec8.backup')!))).toEqual(legacy)
  await page.goto('/?kitchen=shared')
  await expect(page.locator('#open-restaurant')).toBeVisible()
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('food-empire.r01-shared.v1')!))).toMatchObject({
    production:'shared-v1',restaurantOpened:false,levels:[0,0,0],coins:5,
  })
  expect(await data(page)).toMatchObject(legacy)
})

test('a group upgrade from the second oven keeps the group card open',async({page})=>{
  await seed(page,key3,{
    ...base(100,[4,4,0]),journey:true,production:'shared-v1',restaurantOpened:true,tutorialSkipped:true,
    orders:5,sold:6,chefs:1,global:1,
  })
  await page.goto('/')
  await page.locator('#vanilla-crate').click()
  const buy=page.locator('[data-local-buy]')
  await expect(buy).toBeVisible()
  await expect(page.locator('.station-ring')).toHaveAttribute('aria-label','Уровень 4 из 25')
  await buy.click()
  await expect(buy).toBeVisible()
  await expect(page.locator('.station-ring')).toHaveAttribute('aria-label','Уровень 5 из 25')
  expect((await data(page)).levels).toEqual([5,5,0])
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-boot','ready')
  expect((await data(page)).levels).toEqual([5,5,0])
})

test('expanded counter and owner tray work independently and reload with their purchases',async({page})=>{
  await seed(page,key3,{
    ...base(200,[16,0,0]),production:'shared-v1',journey:true,restaurantOpened:true,tutorialSkipped:true,
    orders:4,sold:4,
  })
  await page.addInitScript(()=>{
    Math.random=()=>.3
    const observed = new Set<number>()
    new MutationObserver(records=>{
      for(const {target} of records) {
        const node=target as HTMLElement
        if(node.dataset.ownerLoad) observed.add(Number(node.dataset.ownerLoad))
      }
      document.documentElement.dataset.ownerLoads=Array.from(observed).join(',')
    }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-owner-load']})
  })
  await page.goto('/')
  await page.locator('#progress-tab').click()
  await page.locator('#buy-perk').click()
  await page.locator('#close').click()
  await expect(page.locator('.meter[data-station="3"]')).toBeAttached()
  await expect.poll(async()=>page.locator('.order[data-ticket]:visible').evaluateAll(nodes=>
    new Set(nodes.map(node=>(node as HTMLElement).dataset.ticket).filter(Boolean)).size),{timeout:75000}).toBeGreaterThanOrEqual(2)
  await expect(page.locator('html')).toHaveAttribute('data-owner-loads',/\b1\b/,{timeout:75000})
  await page.locator('#team-tab').click()
  await page.locator('#owner-carry').click()
  await expect(page.locator('#owner-carry').locator('..')).toContainText('Поднос: 2 из 3')
  await page.locator('#close').click()
  await expect(page.locator('html')).toHaveAttribute('data-owner-loads',/\b2\b/,{timeout:75000})
  await expect.poll(async()=> (await data(page)).extraPaid,{timeout:75000}).toBeGreaterThan(0)
  const before=await data(page)
  await page.reload()
  await expect(page.locator('.meter[data-station="3"]')).toBeAttached()
  const restored=await data(page)
  expect(restored).toMatchObject({global:1,owner:{carry:1},levels:[16,0,0]})
  expect(restored.extraPaid).toBeGreaterThanOrEqual(before.extraPaid)
  expect(restored.coins-before.coins).toBe(restored.lifetime-before.lifetime)
})
