import { PlannerTaskDto } from '../models/planner.models';
import { localDaysBetween } from './local-date';

export type TaskGroupKey = 'overdue' | 'today' | 'next7' | 'later' | 'none';

export type TaskGroup = {
  key: TaskGroupKey;
  label: string;
  tasks: PlannerTaskDto[];
};

export const TASK_GROUP_ORDER: readonly TaskGroupKey[] = ['overdue', 'today', 'next7', 'later', 'none'];

export const TASK_GROUP_LABELS: Record<TaskGroupKey, string> = {
  overdue: 'Overdue',
  today: 'Today',
  next7: 'Next 7 days',
  later: 'Later',
  none: 'No due date',
};

/** Returns the group a task belongs to, using the viewer's local time. */
export function taskGroupKey(task: Pick<PlannerTaskDto, 'dueDate'>, now: Date): TaskGroupKey {
  if (!task.dueDate) {
    return 'none';
  }

  const due = new Date(task.dueDate);
  if (due.getTime() < now.getTime()) {
    return 'overdue';
  }

  const daysAway = localDaysBetween(now, due);
  if (daysAway <= 0) {
    return 'today';
  }
  if (daysAway <= 7) {
    return 'next7';
  }
  return 'later';
}

/**
 * Splits tasks into ordered, non-empty groups. Dated groups are ordered by due date ascending and the
 * No due date group by title.
 */
export function groupTasks(tasks: readonly PlannerTaskDto[], now: Date): TaskGroup[] {
  const buckets = new Map<TaskGroupKey, PlannerTaskDto[]>();
  for (const task of tasks) {
    const key = taskGroupKey(task, now);
    const bucket = buckets.get(key) ?? [];
    bucket.push(task);
    buckets.set(key, bucket);
  }

  return TASK_GROUP_ORDER.filter((key) => buckets.has(key)).map((key) => ({
    key,
    label: TASK_GROUP_LABELS[key],
    tasks: [...buckets.get(key)!].sort(key === 'none' ? compareByTitle : compareByDueDate),
  }));
}

/** Returns the last moment (23:59:59.999) of the given date's local calendar day. */
export function endOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

/**
 * True when the due date falls in the final minute of a local day (23:59), which is how date-only
 * tasks are stored, so their time can be hidden.
 */
export function isEndOfLocalDay(due: Date): boolean {
  return due.getHours() === 23 && due.getMinutes() === 59;
}

/** Number of local calendar days a task is overdue (0 when due earlier today). */
export function daysOverdue(due: Date, now: Date): number {
  return Math.max(0, localDaysBetween(due, now));
}

function compareByDueDate(a: PlannerTaskDto, b: PlannerTaskDto): number {
  return new Date(a.dueDate!).getTime() - new Date(b.dueDate!).getTime() || a.id - b.id;
}

function compareByTitle(a: PlannerTaskDto, b: PlannerTaskDto): number {
  return a.title.localeCompare(b.title) || a.id - b.id;
}
