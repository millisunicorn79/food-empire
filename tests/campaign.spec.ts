import {expect, test} from '@playwright/test'

const slot='food-empire.r01-shared.v1'
const campaign=slot+'.campaign.v1'
const bay=slot+'.r02.v1'
const saved={production:'shared-v1',restaurantOpened:true,tutorialSkipped:true,journey:true,
  levels:[25,25,25],global:4,orders:23,sold:26,lifetime:450,coins:95,rewardClaimed:true,finaleSeen:true,sound:false}

test('LEVEL UP checks unfinished goals and restores the new venue after immediate reload',async({page})=>{
  await page.addInitScript(({slot,saved})=>{
    if(!localStorage.getItem(slot)) localStorage.setItem(slot,JSON.stringify({...saved,levels:[15,15,15]}))
  },{slot,saved})
  await page.goto('/?kitchen=shared')
  await page.locator('#level-up').click()
  await expect(page.locator('#confirm-transition')).toBeDisabled()
  await page.evaluate(({slot,saved})=>localStorage.setItem(slot,JSON.stringify(saved)),{slot,saved})
  await page.reload()
  await page.locator('#level-up').click()
  await expect(page.locator('#confirm-transition')).toBeEnabled()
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
