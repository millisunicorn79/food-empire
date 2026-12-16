import { expect,test } from '@playwright/test'

const slot='food-empire.r01-shared.v1'
const equipment=slot+'.equipment.v1'
const inventory=slot+'.inventory.v2'
const legacy={version:1,equipped:{head:'plum-beret',shoes:'bay-shoes',accessory:'copper-badge',tool:'cream-tray'}}

test('inventory migrates gear, previews and upgrades it, and persists the collection through R01 → R02',async({page},info)=>{
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(({slot,equipment,legacy})=>{
    if(!localStorage.getItem(slot)) localStorage.setItem(slot,JSON.stringify({
      production:'shared-v1',restaurantOpened:true,tutorialSkipped:true,journey:true,
      levels:[25,25,25],global:4,orders:29,sold:32,lifetime:500,coins:95,rewardClaimed:true,finaleSeen:true,sound:false,
    }))
    if(!localStorage.getItem(equipment)) localStorage.setItem(equipment,JSON.stringify(legacy))
  },{slot,equipment,legacy})
  await page.goto('/?kitchen=shared')
  const openInventory=async()=>{
    await page.locator('#team-tab').click()
    await page.locator('#open-equipment').click()
    await expect(page.locator('#panel-title')).toHaveText('Инвентарь')
    await expect(page.locator('#inventory-preview canvas')).toBeVisible()
  }
  const state=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),inventory)
  const choose=async(id:string)=>page.locator('#item-'+id).click()
  await openInventory()
  await expect(page.locator('.inventory-equipped')).toContainText('Сливовый берет')
  await page.locator('#rotate-owner-right').click()
  await page.locator('#inventory-slot').selectOption('clothes')
  await expect(page.locator('.inventory-item')).toHaveCount(2)
  await page.locator('#inventory-rarity').selectOption('epic')
  await expect(page.locator('.inventory-item')).toHaveCount(1)
  await page.locator('#inventory-sort').selectOption('level')
  await choose('harbor-jacket')
  await page.locator('#inventory-try').click()
  await expect(page.locator('#inventory-try')).toHaveAttribute('aria-pressed','true')
  await page.locator('#inventory-equip').click()
  await expect.poll(state).toMatchObject({version:2,equipped:{clothes:'harbor-jacket',head:'plum-beret'}})
  await page.locator('#inventory-rarity').selectOption('')
  await page.locator('#inventory-slot').selectOption('head')
  await choose('linen-cap')
  await expect(page.locator('.inventory-detail')).toContainText('Уровень 1 → 2')
  await page.locator('#inventory-upgrade').click()
  await expect.poll(state).toMatchObject({items:{'linen-cap':{level:2,spent:1}}})
  await page.locator('#inventory-slot').selectOption('accessory')
  await choose('copper-badge')
  await page.locator('#inventory-merge').click()
  await expect.poll(state).toMatchObject({equipped:{accessory:'copper-badge'},items:{'sun-badge':{merged:1}}})
  await expect(page.locator('.inventory-equipped')).toContainText('Медный значок')
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),equipment)).toEqual(legacy)
  if(info.project.name.includes('Chromium')) {
    await page.locator('#inventory-preview').scrollIntoViewIfNeeded()
    await page.screenshot({path:info.outputPath('inventory.png')})
  }
  await page.locator('#close').click()
  await page.locator('#level-up').click()
  await page.locator('#confirm-transition').click()
  await expect(page.locator('.brand h1')).toHaveText('Мятная бухта')
  await page.locator('#open-restaurant').click()
  await openInventory()
  await expect(page.locator('.inventory-equipped')).toContainText('Куртка мастера')
  await expect(page.locator('#item-linen-cap')).toContainText('Ур. 2')
  await choose('cream-tray')
  await page.locator('#inventory-equip').click()
  await expect.poll(state).not.toMatchObject({equipped:{tool:'cream-tray'}})
  await page.reload()
  await openInventory()
  await choose('cream-tray')
  await expect(page.locator('#inventory-equip')).toHaveText('Надеть')
  await expect(page.locator('.inventory-equipped')).toContainText('Медный значок')
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).crystals,slot+'.campaign.v1')).toBe(10)
  expect(errors).toEqual([])
})
