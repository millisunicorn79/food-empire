import { expect,test } from '@playwright/test'
const slot='food-empire.r01-shared.v1'
const campaign=slot+'.campaign.v1'
const inventory=slot+'.inventory.v2'
test('market uses earned crystals, protects active boosts and restores purchases after reload',async({page},info)=>{
  await page.addInitScript(({slot,campaign})=>{
    if(localStorage.getItem(campaign)) return
    localStorage.setItem(campaign,JSON.stringify({version:1,current:'R02',world:1,unlocked:['R01','R02'],
      completed:[{restaurant:'R01',orders:23}],rewards:[],crystals:10,settings:{sound:false}}))
    localStorage.setItem(slot+'.r02.v1',JSON.stringify({levels:[1,0,0],production:'shared-v1',
      journey:true,restaurantOpened:true,tutorialSkipped:true,sound:false}))
  },{slot,campaign})
  await page.goto('/?kitchen=shared')
  const open=async()=>{
    await page.locator('#progress-tab').click()
    await page.locator('#open-market').click()
    await expect(page.locator('#panel-title')).toHaveText('Магазин')
  }
  await open()
  await expect(page.locator('#panel-description')).toHaveText('Кристаллы · 10')
  const profit=page.locator('[data-market="profit"]')
  await profit.click()
  await expect(page.locator('#panel-description')).toHaveText('Кристаллы · 7')
  await profit.click()
  await expect(page.locator('#message')).toContainText('Усилитель уже действует')
  await expect(page.locator('#panel-description')).toHaveText('Кристаллы · 7')
  await page.locator('[data-market="rare"]').click()
  await expect(page.locator('#panel-description')).toHaveText('Кристаллы · 3')
  await page.locator('[data-market="cooking"]').click()
  await expect(page.locator('#panel-description')).toHaveText('Кристаллы · 0')
  await expect(page.locator('[data-market="cap"]')).toBeDisabled()
  const state=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),inventory)
  const saved=await state()
  expect(saved).toMatchObject({version:4,market:{spent:10,purchased:3,expires:{profit:expect.any(Number),cooking:expect.any(Number)}}})
  expect(saved.rewards.last.id).toBe('market:2')
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).crystals,campaign)).toBe(10)
  await page.reload()
  await open()
  await expect(page.locator('#panel-description')).toHaveText('Кристаллы · 0')
  await expect(profit.locator('..')).toContainText('действует до')
  expect(await state()).toEqual(saved)
  if(info.project.name.includes('Chromium')) await page.screenshot({path:info.outputPath('market.png')})
})
