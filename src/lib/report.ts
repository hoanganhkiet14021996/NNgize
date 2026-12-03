// Báo cáo markdown để dán vào AI bên ngoài (Claude / Gemini / pt-coach).
import { MUSCLE_LABEL } from '../data/exercises'
import type { Exercise, Muscle, Plan, Session } from '../types'
import { addDays, formatDay, formatPace, mondayOf, WEEKDAY_LONG, weekdayOf } from './date'
import { cycleWeek, exerciseHistory, hasCycle, isDeload, records, weekDays, weekSummary, workingSets } from './training'

export function buildReport(plan: Plan, sessions: Session[], find: (id: string) => Exercise | undefined, today: string, weeks = 4): string {
  const L: string[] = []
  const from = addDays(mondayOf(today), -7 * (weeks - 1))
  L.push(`# Báo cáo tập luyện NNgize (${weeks} tuần, tới ${today})`)
  L.push('')
  L.push('## Kế hoạch hiện tại')
  L.push(`- ${plan.name}.${hasCycle(plan) ? ` Chu kỳ ${plan.cycleWeeks} tuần, deload tuần ${plan.deloadWeek} (giảm ${plan.deloadPct}% set). Hôm nay đang ở tuần ${cycleWeek(plan, today)}.` : ' Không tập theo chu kỳ (lặp lại mỗi tuần, không có tuần deload).'}`)
  for (const d of [...plan.days].sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7))) {
    const items = d.items.map((i) => `${find(i.exerciseId)?.name ?? i.exerciseId} ${i.sets}×${i.repMax ? (i.repMin === i.repMax ? i.repMin : `${i.repMin}-${i.repMax}`) : 'max'}`).join(', ')
    L.push(`- ${WEEKDAY_LONG[d.weekday]}: ${d.title}${d.run ? ` — ${d.run.target}` : ''}${items ? ` — ${items}` : ''}`)
  }
  for (const n of plan.notes ?? []) L.push(`- Lưu ý: ${n}`)
  L.push('')

  L.push('## Tổng theo tuần')
  for (let w = 0; w < weeks; w++) {
    const mon = addDays(from, 7 * w)
    const days = weekDays(plan, sessions, mon, today)
    const s = weekSummary(days, find)
    const top = (Object.entries(s.muscleSets) as [Muscle, number][]).sort((a, b) => b[1] - a[1]).map(([m, n]) => `${MUSCLE_LABEL[m]} ${Math.round(n * 10) / 10}`).join(', ')
    const pains = days.flatMap((d) => d.sessions).map((x) => x.pain).filter((x): x is number => x !== undefined)
    L.push(`- Tuần ${mon} ${hasCycle(plan) ? ` (chu kỳ tuần ${cycleWeek(plan, mon)}${isDeload(plan, mon) ? ', DELOAD' : ''})` : ''}: tạ ${s.strengthDone}/${s.strengthPlanned}, chạy ${s.runDone}/${s.runPlanned} (${s.runMinutes}'${s.runKm ? `, ${s.runKm}km` : ''}), ${s.totalSets} set, ${Math.round(s.tonnage)}kg tổng${pains.length ? `, đau háng TB ${(pains.reduce((a, b) => a + b, 0) / pains.length).toFixed(1)}/10 (max ${Math.max(...pains)})` : ''}`)
    if (top) L.push(`  - Set theo nhóm cơ: ${top}`)
    const missed = days.filter((d) => d.state === 'missed' || d.state === 'skipped').map((d) => `${WEEKDAY_LONG[weekdayOf(d.date)]} ${d.plan?.title ?? ''}`.trim())
    if (missed.length) missed.forEach((m) => L.push(`  - Bỏ/chưa ghi: ${m}`))
  }
  L.push('')

  L.push('## Chi tiết từng buổi')
  const inRange = sessions.filter((s) => s.date >= from && s.date <= today && s.status !== 'active').sort((a, b) => a.date.localeCompare(b.date))
  if (!inRange.length) L.push('- (chưa có buổi nào)')
  for (const s of inRange) {
    const st = s.status === 'skipped' ? 'BỎ' : s.status === 'partial' ? 'rút ngắn' : 'xong'
    const extra = [s.feel && `cảm giác ${s.feel}/5`, s.pain !== undefined && `đau ${s.pain}/10`].filter(Boolean).join(', ')
    L.push(`### ${formatDay(s.date)} — ${s.title} (${st}${extra ? `, ${extra}` : ''})`)
    if (s.run && (s.run.minutes || s.run.km)) L.push(`- Chạy: ${s.run.minutes ?? '?'}'${s.run.km ? `, ${s.run.km}km` : ''}${s.run.paceSec ? `, pace ${formatPace(s.run.paceSec)}` : ''}`)
    for (const e of s.entries) {
      const ex = find(e.exerciseId)
      const ws = workingSets(e.sets)
      if (!ws.length) continue
      const sets = ws.map((x) => (ex?.mode === 'weight' ? `${x.weight ?? 0}×${x.reps}` : ex?.mode === 'time' ? `${x.reps}s` : `${x.reps}${x.weight ? `(+${x.weight}kg)` : ''}`)).join(', ')
      L.push(`- ${ex?.name ?? e.exerciseId}: ${sets}`)
    }
    if (s.checklistDone?.length) L.push(`- Đã làm: ${s.checklistDone.join('; ')}`)
    if (s.note) L.push(`- Ghi chú: ${s.note}`)
  }
  L.push('')

  L.push('## Kỷ lục từng bài (toàn bộ lịch sử)')
  const ids = [...new Set(sessions.flatMap((s) => s.entries.map((e) => e.exerciseId)))]
  for (const id of ids) {
    const ex = find(id)
    if (ex?.mode !== 'weight') continue
    const r = records(exerciseHistory(sessions, id))
    if (r.topWeight) L.push(`- ${ex.name}: nặng nhất ${r.topWeight.value}kg×${r.topWeight.reps} (${r.topWeight.date}), 1RM ước tính ${r.bestE1rm?.value}kg`)
  }
  L.push('')
  L.push('---')
  L.push('Yêu cầu cho AI: đánh giá tiến bộ và độ đều đặn, bài nào nên tăng tạ / giữ / giảm tuần tới, có cần deload sớm không, khối lượng chạy có hợp lý với tập tạ không, lưu ý chấn thương háng.')
  return L.join('\n')
}
