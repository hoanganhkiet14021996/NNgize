import type { DayType, Plan, PlanDay, PlanItem, WorkoutTemplate } from '../types'
import { uid } from '../lib/ids'
import { weekdayOf } from '../lib/date'
import { pickableDays } from '../lib/training'
import { delts, pull, pushA, pushALight, pushBLegs } from './racePlan'

/** Kho buổi tập ban đầu = các buổi tạ trong lịch half marathon. */
export function defaultTemplates(): WorkoutTemplate[] {
  return [
    { id: 'tpl_push_a', title: 'Push A', items: pushA() },
    { id: 'tpl_push_a_light', title: 'Push A (nhẹ)', items: pushALight() },
    { id: 'tpl_pull', title: 'Pull', items: pull() },
    { id: 'tpl_push_b_legs', title: 'Push B + Chân', items: pushBLegs() },
    { id: 'tpl_delts_tri', title: 'Vai giữa + tay sau', items: delts() },
  ]
}

/** Chép bài với id mới (để buổi chép ra không dính id với buổi gốc). */
export const copyItems = (items: PlanItem[]): PlanItem[] => items.map((it) => ({ ...it, id: uid('pi') }))

/** Buổi tạ của 1 ngày từ 1 buổi trong kho. */
export function templateDay(t: WorkoutTemplate, weekday: number): PlanDay {
  return { weekday, type: 'strength', title: t.title, items: copyItems(t.items), note: t.note }
}

/** Buổi chọn được cho ngày `date`: kho buổi tập trước (buổi tạ), rồi buổi theo lịch quanh ngày đó (trùng tên với kho thì bỏ). */
export function dayChoices(plan: Plan, templates: WorkoutTemplate[], date: string, type?: DayType): { day: PlanDay; label: string; key: string }[] {
  const wd = weekdayOf(date)
  const fromKho = type && type !== 'strength' ? [] : templates.filter((t) => t.items.length).map((t) => ({ day: templateDay(t, wd), label: 'Kho', key: t.id }))
  const titles = new Set(fromKho.map((x) => x.day.title))
  return [...fromKho, ...pickableDays(plan, date, type).filter((x) => !titles.has(x.day.title))]
}
