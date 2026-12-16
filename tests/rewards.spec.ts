import { expect,test } from '@playwright/test'
const slot='food-empire.r01-shared.v1'
const key=slot+'.inventory.v2'
test('daily and tutorial chests display odds and award once across reload',async({page},info)=>{
  await page.addInitScript(slot=>{
    if(!localStorage.getItem(slot)) localStorage.setItem(slot,JSON.stringify({
      production:'shared-v1',restaurantOpened:true,tutorialSkipped:true,journey:true,
      levels:[16,0,0],orders:1,sold:1,lifetime:10,coins:20,sound:false,
    }))
  },slot)
  await page.goto('/?kitchen=shared')
  const open=async()=>{
    await page.locator('#progress-tab').click()
    await page.locator('#open-rewards').click()
    await expect(page.locator('#panel-title')).toHaveText('Награды')
  }
  await open()
  const daily=page.locator('[data-reward^="daily:"]')
  await daily.locator('..').locator('summary').click()
  await expect(daily.locator('..')).toContainText('35%')
  await daily.click()
  await expect(daily).toHaveCount(0)
  const tutorial=page.locator('[data-reward="tutorial:first-order"]')
  await tutorial.click()
  await expect(page.locator('#reward-receipt')).toContainText('Льняной колпак')
  const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key)
  const saved=await read()
  expect(saved.rewards.claimed).toEqual(['tutorial:first-order'])
  await page.reload()
  await open()
  await expect(daily).toHaveCount(0)
  await expect(tutorial).toHaveCount(0)
  expect(await read()).toEqual(saved)
  await expect(page.locator('#reward-receipt')).toContainText('Льняной колпак')
  if(info.project.name.includes('Chromium')) await page.screenshot({path:info.outputPath('rewards.png')})
})
