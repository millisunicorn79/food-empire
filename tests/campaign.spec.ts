import {expect, test} from '@playwright/test'

const slot='food-empire.r01-shared.v1'
const campaign=slot+'.campaign.v1'
const bay=slot+'.r02.v1'
const saved={production:'shared-v1',restaurantOpened:true,tutorialSkipped:true,journey:true,
  levels:[25,25,25],global:4,orders:23,sold:26,lifetime:450,coins:95,rewardClaimed:true,finaleSeen:true,sound:false}

test('LEVEL UP checks unfinished goals and restores the new venue after immediate reload',async({page},testInfo)=>{
  await page.addInitScript(({slot,saved})=>{
    if(!localStorage.getItem(slot)) localStorage.setItem(slot,JSON.stringify({...saved,levels:[15,15,15]}))
  },{slot,saved})
  await page.goto('/?kitchen=shared')
  const levelUp=page.locator('#level-up')
  await expect(levelUp).toBeVisible()
  expect(await levelUp.evaluate(button=>{
    const a=button.getBoundingClientRect()
    const b=document.getElementById('progress-hud')!.getBoundingClientRect()
    return a.bottom<=b.top || b.bottom<=a.top || a.right<=b.left || b.right<=a.left
  })).toBe(true)
  if(testInfo.project.name.includes('Chromium')) await page.screenshot({path:testInfo.outputPath('level-up.png')})
  await levelUp.click()
  await expect(page.locator('#confirm-transition')).toBeDisabled()
  await page.evaluate(({slot,saved})=>localStorage.setItem(slot,JSON.stringify(saved)),{slot,saved})
  await page.reload()
  await page.locator('#level-up').click()
  await expect(page.locator('#confirm-transition')).toBeEnabled()
  if(testInfo.project.name.includes('Chromium')) await page.screenshot({path:testInfo.outputPath('transition.png')})
  await page.locator('#confirm-transition').click()
  await page.reload().catch(()=>{})
  await expect(page.locator('.brand h1')).toHaveText('Мятная бухта')
  await expect(page.locator('#open-restaurant')).toBeVisible()
  const profile=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),campaign)
  expect(profile).toMatchObject({current:'R02',crystals:10,completed:[{restaurant:'R01',fee:35}]})
  const archive=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),slot)
  expect(archive.coins).toBe(60)
  await page.locator('#open-restaurant').click()
  await page.locator('#first-crate').click()
  await expect.poll(()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).orders,bay),{timeout:80000}).toBeGreaterThan(0)
  await page.reload()
  await expect(page.locator('.brand h1')).toHaveText('Мятная бухта')
  await expect(page.locator('#open-restaurant')).toHaveCount(0)
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).levels,bay)).toEqual([1,0,0])
})

test('Mint Bay safeguards group levels, creates mixed orders, and archives completion once',async({page})=>{
  await page.addInitScript(({bay,campaign})=>{
    if(localStorage.getItem(campaign)) return
    localStorage.setItem(campaign,JSON.stringify({version:1,current:'R02',world:1,unlocked:['R01','R02'],
      completed:[{restaurant:'R01'}],rewards:[],crystals:10,settings:{sound:false}}))
    localStorage.setItem(bay,JSON.stringify({production:'shared-v1',restaurantOpened:true,tutorialSkipped:true,journey:true,
      levels:[12,10,12],global:2,chefs:1,orders:40,sold:40,coins:900,traffic:3,sound:false}))
  },{bay,campaign})
  await page.goto('/?kitchen=shared')
  await page.locator('#stations-tab').click()
  await page.locator('#buy-1').click()
  await expect(page.locator('#level-1')).toHaveText('11')
  await expect(page.locator('#level-0')).toHaveText('12')
  await expect(page.locator('#level-2')).toHaveText('12')
  await page.locator('#close').click()
  await expect(page.locator('.order[data-mixed="true"]:visible .order-side').first()).toBeVisible({timeout:80000})
  await page.evaluate(key=>{
    const current=JSON.parse(localStorage.getItem(key)!)
    localStorage.setItem(key,JSON.stringify({...current,levels:[50,50,50],global:10,orders:130,sold:170,lifetime:9500,
      coins:300,rewardClaimed:false,finaleSeen:false}))
  },bay)
  await page.reload()
  await expect(page.locator('#panel-title')).toHaveText('Мятная бухта завершена')
  const complete=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),campaign)
  expect((await complete()).completed.map((record:{restaurant:string})=>record.restaurant)).toEqual(['R01','R02'])
  await page.reload()
  const profile=await complete()
  expect(profile.rewards).toHaveLength(1)
  expect(profile.rewards[0]).toMatchObject({restaurant:'R02',coins:380})
  expect(profile.crystals).toBe(10)
})

test('retry after a failed R02 asset load preserves the committed transition',async({page})=>{
  await page.addInitScript(({slot,saved})=>{
    if(!localStorage.getItem(slot)) localStorage.setItem(slot,JSON.stringify(saved))
  },{slot,saved})
  await page.goto('/?kitchen=shared')
  await page.locator('#level-up').click()
  // Put the next import at a new URL so WebKit cannot satisfy it from its module cache.
  const navigation=await page.evaluate(()=>location.href)
  const bootstrap=/(?:\/assets\/index-[^"?]+\.js|\/src\/bootstrap\.ts)$/
  const fault=/[?&]qa-r02-fault=1$/
  await page.route(navigation,async route=>{
    const response=await route.fetch()
    const html=(await response.text()).replace(/src="([^"]+)"/g,(match,src:string)=>
      bootstrap.test(src)?`src="${src}?qa-bootstrap=1"`:match)
    await route.fulfill({response,body:html})
  })
  const bootstrapRequest=/[?&]qa-bootstrap=1$/
  await page.route(bootstrapRequest,async route=>{
    const response=await route.fetch()
    const body=(await response.text()).replace(/(import\(["']\.\/main(?:-[\w-]+\.js|\.ts))(["'])/, '$1?qa-r02-fault=1$2')
    await route.fulfill({response,body})
  })
  await page.route(fault,route=>route.abort())
  await page.locator('#confirm-transition').click()
  await expect(page.locator('#startup-retry')).toBeVisible({timeout:30000})
  const archive=await page.evaluate(({slot,campaign})=>({
    shift:JSON.parse(localStorage.getItem(slot)!),
    profile:JSON.parse(localStorage.getItem(campaign)!),
  }),{slot,campaign})
  expect(archive).toMatchObject({shift:{levels:[25,25,25],coins:60,rewardClaimed:true},
    profile:{current:'R02',crystals:10,completed:[{restaurant:'R01'}]}})
  await page.unroute(navigation)
  await page.unroute(bootstrapRequest)
  await page.unroute(fault)
  await page.locator('#startup-retry').click()
  await expect(page.locator('.brand h1')).toHaveText('Мятная бухта')
  await expect(page.locator('#open-restaurant')).toBeVisible()
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),campaign)).toEqual(archive.profile)
})
