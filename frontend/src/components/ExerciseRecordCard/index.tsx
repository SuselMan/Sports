import React from 'react';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import type { ExerciseRecordResponse } from '@shared/Exercise.model';
import durationPlugin from 'dayjs/plugin/duration';
import Button from '@uikit/components/Button/Button';
import TrashIcon from '@uikit/icons/trash.svg?react';
import RetryIcon from '@uikit/icons/arrow-path.svg?react';
import PlusIcon from '@uikit/icons/plus.svg?react';
import styles from './styles.module.css';
import { setLastRecordDefaults } from '../../utils/lastRecordDefaults';
import { archiveExerciseRecordLocal, upsertExerciseRecordLocal } from '../../offline/mutations';

dayjs.extend(durationPlugin);

function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0sec';
  const d = dayjs.duration(ms, 'milliseconds');
  const hours = Math.floor(d.asHours());
  const minutes = d.minutes();
  const seconds = d.seconds();
  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}sec`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}sec`;
  }
  return `${seconds}sec`;
}

export function ExerciseRecordCard({
  record,
  onDeleted,
  onRepeated,
  onOpen,
  onAddSet,
  showMuscles = true,
  showName = true,
  showReps = true,
}: {
  record: ExerciseRecordResponse;
  onDeleted?: (id: string) => void;
  onRepeated?: (rec: ExerciseRecordResponse) => void;
  onOpen?: (rec: ExerciseRecordResponse) => void;
  onAddSet?: (rec: ExerciseRecordResponse) => void;
  showMuscles?: boolean;
  showName?: boolean;
  showReps?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { weight } = record;
  const hasWeight = weight != null && Number.isFinite(weight) && weight !== 0;
  const onCardKeyDown: React.KeyboardEventHandler<HTMLDivElement> = (e) => {
    if (!onOpen) return;
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpen(record);
    }
  };
  const handleDelete = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await archiveExerciseRecordLocal(record._id);
    onDeleted?.(record._id);
  };

  const handleRepeat = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const created = await upsertExerciseRecordLocal({
      exerciseId: record.exerciseId,
      kind: record.kind,
      repsAmount: record.kind === 'REPS' ? record.repsAmount : undefined,
      durationMs: record.kind === 'TIME' ? record.durationMs : undefined,
      date: record.date,
      note: record.note,
      weight: record.weight,
      rpe: record.rpe,
      side: record.side,
      restSec: record.restSec,
    });
    const withExercise: ExerciseRecordResponse = { ...created, exercise: record.exercise ?? (created as any).exercise };
    setLastRecordDefaults(record.exerciseId, {
      repsAmount: record.kind === 'REPS' && record.repsAmount != null ? String(record.repsAmount) : undefined,
      durationMs: record.kind === 'TIME' && record.durationMs != null ? String(record.durationMs) : undefined,
      weight: record.weight != null ? String(record.weight) : undefined,
    });
    onRepeated?.(withExercise);
  };

  const inner = (
    <>
      <Button
        type="ghost"
        size="md"
        aria-label="delete"
        className={styles.iconDelete}
        onClick={handleDelete}
      >
        <TrashIcon />
      </Button>
      <Button
        type="ghost"
        size="md"
        aria-label="repeat"
        className={styles.iconRepeat}
        onClick={handleRepeat}
      >
        <RetryIcon />
      </Button>
      {showName && (
        <h3 className={styles.title}>
          {record.exercise?.name || t('records.fallbackExerciseName')}
            {!showReps && (
            <span className={styles.reps}>
              {record.kind === 'REPS'
                ? ` ${record.repsAmount ?? 0}`
                : ` ${formatDuration(record.durationMs ?? 0)}`}
            </span>
            )}
        </h3>
      )}
      {showReps && (
        <div className={styles.body}>
          {record.kind === 'REPS'
            ? `${t('records.repsLabel')}: ${record.repsAmount ?? 0}`
            : formatDuration(record.durationMs ?? 0)}
          {hasWeight && `, ${t('records.weightLabel')}: ${new Intl.NumberFormat(i18n.language, {
            style: 'unit', unit: 'kilogram', maximumSignificantDigits: 21,
          }).format(weight)}`}
        </div>
      )}
      {showMuscles && !!record.exercise?.muscles?.length && (
        <div className={styles.caption}>
          {t('records.musclesLabel')}
          :
          {record.exercise.muscles.join(', ')}
        </div>
      )}
      {record.side && <div className={styles.caption}>{record.side === 'left' ? 'Левая сторона' : 'Правая сторона'}</div>}
      {onAddSet && (
        <Button
          type="ghost"
          size="md"
          className={styles.iconAddSet}
          aria-label="Ещё подход"
          title="Ещё подход"
          onClick={(e) => { e.stopPropagation(); onAddSet(record); }}
        >
          <PlusIcon />
        </Button>
      )}
      <div className={styles.caption}>
        {dayjs(record.date).format('DD/MM/YYYY')}
      </div>
    </>
  );

  if (onOpen) {
    return (
      <div
        className={`${styles.root} ${styles.relative} ${styles.clickable}`}
        onClick={() => onOpen(record)}
        onKeyDown={onCardKeyDown}
        role="button"
        tabIndex={0}
      >
        {inner}
      </div>
    );
  }

  return (
    <div className={`${styles.root} ${styles.relative}`}>
      {inner}
    </div>
  );
}
