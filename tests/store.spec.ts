import { test, expect } from '@playwright/test'

test('import stock, purchase with Alipay QR, confirm in admin, and auto-deliver card key', async ({
  page,
  request,
  baseURL,
}) => {
  const card = `plus_${Date.now()}@example.com-----Pass123456------JBSWY3DPEHPK3PXP`

  // 1. 后台导入 1 条真实账号
  const imp = await request.post('/admin/api/import', {
    headers: { Origin: baseURL! },
    data: { lines: card },
  })
  expect(imp.status()).toBe(200)

  // 2. 买家访问首页，看到有号与教程，点击立即购买
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto('/')
  await expect(page.getByText('发货格式:账号-----密码------2fa')).toBeVisible()
  await page.getByRole('button', { name: '立即购买', exact: true }).click()

  // 3. 看到支付宝收款码，填写备注并提交核验
  await expect(page.locator('img.alipay-qr')).toBeVisible()
  const orderId = (await page.locator('.receipt code').first().innerText()).trim()
  await page.getByPlaceholder('例如：支付宝尾号/昵称或付款时间').fill('测试付款备注')
  await page.getByRole('button', { name: '我已完成付款，提交核验' }).click()
  await expect(page.getByText('已提交付款，等待核验')).toBeVisible()

  // 4. 店主在后台接口确认收款并发货
  const confirm = await request.post('/admin/api/confirm-order', {
    headers: { Origin: baseURL! },
    data: { id: orderId },
  })
  expect(confirm.status()).toBe(200)

  // 5. 买家点击刷新（或等待 5 秒轮询）即可看到卡密与拆分字段
  await page.getByRole('button', { name: '立即刷新发货状态' }).click()
  await expect(page.locator('.raw-card')).toHaveText(card)
  await expect(page.getByText('2fa.fun')).toBeVisible()
})
