import { expect, test } from '@playwright/test'

const slot='food-empire.r01-shared.v1'
const equipment=slot+'.equipment.v1'

test('v0.5 wardrobe preserves a legacy shift and persists equipped items across R01 → R02',async({page},info)=>{
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(({slot})=>{
    if(!localStorage.getItem(slot)) localStorage.setItem(slot,JSON.stringify({
      production:'shared-v1',restaurantOpened:true,tutorialSkipped:true,journey:true,
      levels:[25,25,25],global:4,orders:23,sold:26,lifetime:450,coins:95,rewardClaimed:true,finaleSeen:true,sound:false,
    }))
  },{slot})
  await page.goto('/?kitchen=shared')
  const openWardrobe=async()=>{
    await page.locator('#team-tab').click()
    await page.locator('#open-equipment').click()
    await expect(page.locator('.equipment-slot')).toHaveCount(5)
  }
  await openWardrobe()
  await expect(page.locator('#equip-sun-badge')).toBeDisabled()
  await page.locator('#equip-linen-cap').click()
  await expect(page.locator('#equip-linen-cap')).toHaveText('Снять')
  await page.locator('#equip-plum-beret').click()
  await expect(page.locator('#equip-linen-cap')).toHaveText('Надеть')
  await page.locator('#equip-harbor-jacket').click()
  await page.locator('#equip-bay-shoes').click()
  await page.locator('#equip-copper-badge').click()
  await page.locator('#equip-cream-tray').click()
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),equipment)).toEqual({version:1,equipped:{
    head:'plum-beret',clothes:'harbor-jacket',shoes:'bay-shoes',accessory:'copper-badge',tool:'cream-tray',
  }})
  if(info.project.name.includes('Chromium')) {
    await page.locator('#equip-plum-beret').scrollIntoViewIfNeeded()
    await page.screenshot({path:info.outputPath('wardrobe.png')})
  }
  await page.locator('#close').click()
  await page.locator('#level-up').click()
  await page.locator('#confirm-transition').click()
  await expect(page.locator('.brand h1')).toHaveText('Мятная бухта')
  await page.locator('#open-restaurant').click()
  await openWardrobe()
  await expect(page.locator('#equip-plum-beret')).toHaveText('Снять')
  await expect(page.locator('#equip-cream-tray')).toHaveText('Снять')
  await page.locator('#equip-cream-tray').click()
  await page.reload()
  await openWardrobe()
  await expect(page.locator('#equip-cream-tray')).toHaveText('Надеть')
  await expect(page.locator('#equip-copper-badge')).toHaveText('Снять')
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).crystals,slot+'.campaign.v1')).toBe(10)
  expect(errors).toEqual([])
})
