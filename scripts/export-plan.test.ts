// Chạy tay: npx vitest run scripts/export-plan.test.ts → ghi private/nngize-lich-cua-ban.json (chỉ có lịch: Khôi phục sẽ thay lịch, giữ các buổi đã ghi)
import { writeFileSync } from 'node:fs'
import { test } from 'vitest'

test('xuất kế hoạch riêng', async () => {
  const mods = import.meta.glob<{ myPlan?: (s: string) => unknown }>('../src/data/private/plan.ts', { eager: true })
  const mod = Object.values(mods)[0]
  if (!mod?.myPlan) return
  const plan = mod.myPlan('2026-11-30')
  writeFileSync('private/nngize-lich-cua-ban.json', JSON.stringify({ app: 'nngize', v: 1, kind: 'plan', plan }, null, 1))
})
