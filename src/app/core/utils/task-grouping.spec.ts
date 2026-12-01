import { PlannerTaskDto } from '../models/planner.models';
import { daysOverdue, endOfLocalDay, groupTasks, isEndOfLocalDay, taskGroupKey } from './task-grouping';

const task = (id: number, title: string, dueDate: Date | null, extra: Partial<PlannerTaskDto> = {}): PlannerTaskDto => ({
  id,
  calendarId: 1,
  title,
  note: null,
  priority: 0,
  dueDate: dueDate ? dueDate.toISOString() : null,
  reminder: null,
  isCompleted: false,
  ...extra,
});

describe('task-grouping', () => {
  // Wed Dec 2 2026, 10:00 local time.
  const now = new Date(2026, 11, 2, 10, 0, 0, 0);
  const at = (dayOffset: number, hours = 12, minutes = 0): Date =>
    new Date(2026, 11, 2 + dayOffset, hours, minutes, 0, 0);

  describe('taskGroupKey', () => {
    it('puts a task due just before now in Overdue', () => {
      expect(taskGroupKey(task(1, 'a', new Date(now.getTime() - 1)), now)).toBe('overdue');
    });

    it('puts a task due earlier today (already passed) in Overdue', () => {
      expect(taskGroupKey(task(1, 'a', at(0, 8)), now)).toBe('overdue');
    });

    it('puts a task due later today in Today', () => {
      expect(taskGroupKey(task(1, 'a', at(0, 17)), now)).toBe('today');
    });

    it('puts a task due at end of today in Today, not Overdue', () => {
      expect(taskGroupKey(task(1, 'a', endOfLocalDay(now)), now)).toBe('today');
    });

    it('puts tomorrow in Next 7 days', () => {
      expect(taskGroupKey(task(1, 'a', at(1, 0, 0)), now)).toBe('next7');
    });

    it('puts +7 days in Next 7 days', () => {
      expect(taskGroupKey(task(1, 'a', endOfLocalDay(at(7))), now)).toBe('next7');
    });

    it('puts +8 days in Later', () => {
      expect(taskGroupKey(task(1, 'a', at(8, 0, 0)), now)).toBe('later');
    });

    it('puts undated tasks in No due date', () => {
      expect(taskGroupKey(task(1, 'a', null), now)).toBe('none');
    });

    it('puts reminder-only tasks in No due date', () => {
      expect(taskGroupKey(task(1, 'a', null, { reminder: at(1).toISOString() }), now)).toBe('none');
    });
  });

  describe('groupTasks', () => {
    it('omits empty groups and keeps group order', () => {
      const groups = groupTasks(
        [task(1, 'none', null), task(2, 'later', at(30)), task(3, 'today', at(0, 18))],
        now,
      );

      expect(groups.map((g) => g.key)).toEqual(['today', 'later', 'none']);
      expect(groups.map((g) => g.label)).toEqual(['Today', 'Later', 'No due date']);
    });

    it('orders all five groups', () => {
      const groups = groupTasks(
        [
          task(1, 'n', null),
          task(2, 'l', at(20)),
          task(3, 'w', at(3)),
          task(4, 't', at(0, 20)),
          task(5, 'o', at(-3)),
        ],
        now,
      );

      expect(groups.map((g) => g.key)).toEqual(['overdue', 'today', 'next7', 'later', 'none']);
    });

    it('orders dated groups by due date ascending', () => {
      const [next7] = groupTasks([task(1, 'Dec 5', at(3)), task(2, 'Dec 3', at(1))], now);

      expect(next7.tasks.map((t) => t.title)).toEqual(['Dec 3', 'Dec 5']);
    });

    it('orders undated tasks by title', () => {
      const [none] = groupTasks([task(1, 'Banana', null), task(2, 'apple', null), task(3, 'Cherry', null)], now);

      expect(none.tasks.map((t) => t.title)).toEqual(['apple', 'Banana', 'Cherry']);
    });

    it('returns no groups for no tasks', () => {
      expect(groupTasks([], now)).toEqual([]);
    });
  });

  describe('endOfLocalDay', () => {
    it('returns local 23:59:59.999 on the same date', () => {
      const end = endOfLocalDay(new Date(2026, 11, 2, 9, 30));

      expect(end.getFullYear()).toBe(2026);
      expect(end.getMonth()).toBe(11);
      expect(end.getDate()).toBe(2);
      expect(end.getHours()).toBe(23);
      expect(end.getMinutes()).toBe(59);
      expect(end.getSeconds()).toBe(59);
      expect(end.getMilliseconds()).toBe(999);
    });
  });

  describe('isEndOfLocalDay', () => {
    it('is true for 23:59 local', () => {
      expect(isEndOfLocalDay(endOfLocalDay(now))).toBeTrue();
      expect(isEndOfLocalDay(at(0, 23, 59))).toBeTrue();
    });

    it('is false for other times', () => {
      expect(isEndOfLocalDay(at(0, 17))).toBeFalse();
    });
  });

  describe('daysOverdue', () => {
    it('counts local calendar days', () => {
      expect(daysOverdue(at(-3, 23, 0), now)).toBe(3);
      expect(daysOverdue(at(0, 8), now)).toBe(0);
    });
  });
});
