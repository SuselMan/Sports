import React, { useMemo, useRef, useLayoutEffect, useState } from 'react';
import dayjs from 'dayjs';
import isoWeek from 'dayjs/plugin/isoWeek';
import type { ExerciseRecordResponse } from '@shared/Exercise.model';
import type { DateRangeValue } from '../../store/filters';
import styles from './styles.module.css';

dayjs.extend(isoWeek);

type Granularity = 'day' | 'week' | 'month' | 'year';

const PAGE_SIZE = 24;
const MAX_CHIPS = PAGE_SIZE * 5;

function initialWindow(range: DateRangeValue) {
  return { range, anchor: range, start: -PAGE_SIZE, end: PAGE_SIZE };
}

function getGranularity(range: DateRangeValue): Granularity {
  const days = dayjs(range.to).startOf('day').diff(dayjs(range.from).startOf('day'), 'day') + 1;
  if (days <= 1) return 'day';
  if (days <= 14) return 'week';
  if (days <= 90) return 'month';
  return 'year';
}

type ChipData = {
  key: string;
  label: string;
  title?: string;
  from: string;
  to: string;
  selected: boolean;
  active: boolean;
};

function indexRecords(records: ExerciseRecordResponse[]) {
  const daySet = new Set<string>();
  const monthSet = new Set<string>();
  const yearSet = new Set<string>();
  for (const r of records) {
    if (r.archived) continue;
    const d = dayjs(r.calendarDate || r.date);
    daySet.add(d.format('YYYY-MM-DD'));
    monthSet.add(d.format('YYYY-MM'));
    yearSet.add(d.format('YYYY'));
  }

  return { daySet, monthSet, yearSet };
}

function buildChips(
  granularity: Granularity,
  { anchor, start, end }: ReturnType<typeof initialWindow>,
  selectedFrom: string,
  { daySet, monthSet, yearSet }: ReturnType<typeof indexRecords>,
): ChipData[] {
  const anchorDay = dayjs(anchor.from);
  const sel = dayjs(selectedFrom);
  const chips: ChipData[] = [];

  switch (granularity) {
    case 'day': {
      const center = anchorDay.startOf('day');
      for (let i = start; i < end; i++) {
        const d = center.add(i, 'day');
        chips.push({
          key: d.format('YYYY-MM-DD'),
          label: d.format('dd D'),
          title: d.format('DD.MM.YYYY'),
          from: d.startOf('day').toISOString(),
          to: d.endOf('day').toISOString(),
          selected: d.isSame(sel, 'day'),
          active: daySet.has(d.format('YYYY-MM-DD')),
        });
      }
      break;
    }
    case 'week': {
      const center = anchorDay.startOf('isoWeek');
      const selWeekStart = sel.startOf('isoWeek');
      for (let i = start; i < end; i++) {
        const ws = center.add(i, 'week');
        let active = false;
        for (let d = 0; d < 7; d++) {
          if (daySet.has(ws.add(d, 'day').format('YYYY-MM-DD'))) {
            active = true;
            break;
          }
        }
        chips.push({
          key: ws.format('YYYY-MM-DD'),
          label: `W${ws.isoWeek()}`,
          title: `${ws.format('DD.MM.YYYY')} – ${ws.endOf('isoWeek').format('DD.MM.YYYY')}`,
          from: ws.toISOString(),
          to: ws.endOf('isoWeek').toISOString(),
          selected: ws.isSame(selWeekStart, 'day'),
          active,
        });
      }
      break;
    }
    case 'month': {
      const center = anchorDay.startOf('month');
      for (let i = start; i < end; i++) {
        const ms = center.add(i, 'month');
        chips.push({
          key: ms.format('YYYY-MM'),
          label: ms.format('MMM'),
          title: ms.format('MM.YYYY'),
          from: ms.toISOString(),
          to: ms.endOf('month').toISOString(),
          selected: sel.isSame(ms, 'month'),
          active: monthSet.has(ms.format('YYYY-MM')),
        });
      }
      break;
    }
    case 'year': {
      const center = anchorDay.startOf('year');
      for (let i = start; i < end; i++) {
        const ys = center.add(i, 'year');
        chips.push({
          key: ys.format('YYYY'),
          label: ys.format('YYYY'),
          from: ys.toISOString(),
          to: ys.endOf('year').toISOString(),
          selected: sel.isSame(ys, 'year'),
          active: yearSet.has(ys.format('YYYY')),
        });
      }
      break;
    }
  }

  return chips;
}

export function PeriodChips({
  range,
  onChange,
  records,
}: {
  range: DateRangeValue;
  onChange: (v: DateRangeValue) => void;
  records: ExerciseRecordResponse[];
}) {
  const [chipWindow, setChipWindow] = useState(() => initialWindow(range));
  const scroller = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);
  const scrollAnchor = useRef<{ chip: HTMLElement; contentLeft: number; viewportLeft: number } | null>(null);
  const granularity = getGranularity(range);
  const recordIndex = useMemo(() => indexRecords(records), [records]);

  // Changes from the calendar, quick filters or arrows start a fresh window.
  if (range !== chipWindow.range) {
    setChipWindow(initialWindow(range));
  }

  const chips = useMemo(
    () => buildChips(granularity, chipWindow, range.from, recordIndex),
    [granularity, chipWindow, range.from, recordIndex],
  );

  useLayoutEffect(() => {
    const viewport = scroller.current;
    const pending = scrollAnchor.current;
    scrollAnchor.current = null;
    if (viewport && pending && viewport.contains(pending.chip)) {
      // Keep the first visible chip in place when dates are inserted or removed before it.
      const contentLeft = pending.chip.getBoundingClientRect().left + viewport.scrollLeft;
      viewport.scrollLeft = pending.viewportLeft + contentLeft - pending.contentLeft;
    }
  }, [chipWindow]);

  useLayoutEffect(() => {
    const viewport = scroller.current;
    const selected = selectedRef.current;
    if (viewport && selected) {
      viewport.scrollLeft = selected.offsetLeft - (viewport.clientWidth - selected.offsetWidth) / 2;
    }
  }, [chipWindow.anchor, granularity]);

  const handleScroll: React.UIEventHandler<HTMLDivElement> = (event) => {
    if (scrollAnchor.current) return;
    const viewport = event.currentTarget;
    const { scrollLeft, scrollWidth, clientWidth } = viewport;
    const threshold = clientWidth / 2;
    const nearStart = scrollLeft < threshold;
    const nearEnd = scrollWidth - scrollLeft - clientWidth < threshold;
    if (!nearStart && !nearEnd) return;

    const firstVisible = Array.from(viewport.children).find((child): child is HTMLElement => (
      child instanceof HTMLElement && child.offsetLeft + child.offsetWidth > scrollLeft
    ));
    if (!firstVisible) return;
    scrollAnchor.current = {
      chip: firstVisible,
      contentLeft: firstVisible.getBoundingClientRect().left + scrollLeft,
      viewportLeft: scrollLeft,
    };

    const { start, end } = chipWindow;
    if (nearStart) {
      const nextStart = start - PAGE_SIZE;
      setChipWindow({ ...chipWindow, start: nextStart, end: Math.min(end, nextStart + MAX_CHIPS) });
    } else {
      const nextEnd = end + PAGE_SIZE;
      setChipWindow({ ...chipWindow, start: Math.max(start, nextEnd - MAX_CHIPS), end: nextEnd });
    }
  };

  const handleChipClick = (chip: ChipData) => {
    const next = { from: chip.from, to: chip.to };
    setChipWindow({ ...chipWindow, range: next });
    onChange(next);
  };

  return (
    <div ref={scroller} className={styles.root} onScroll={handleScroll}>
      {chips.map((chip) => (
        <button
          key={chip.key}
          ref={chip.selected ? selectedRef : undefined}
          className={[
            styles.chip,
            chip.active && styles.active,
            chip.selected && styles.selected,
          ].filter(Boolean).join(' ')}
          title={chip.title}
          aria-label={chip.title ? `${chip.label}, ${chip.title}` : chip.label}
          aria-pressed={chip.selected}
          onClick={() => handleChipClick(chip)}
        >
          {chip.label}
        </button>
      ))}
    </div>
  );
}
