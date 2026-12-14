import React from 'react';
import dayjs from 'dayjs';
import { isMobile } from 'react-device-detect';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { Exercise, ExerciseRecordResponse } from '@shared/Exercise.model';
import type { Muscles } from '@shared/Shared.model';
import Input from '@uikit/components/Input/Input';
import Button from '@uikit/components/Button/Button';
import Chip from '@uikit/components/Chip/Chip';
import Toggle from '@uikit/components/Toggle/Toggle';
import DatePicker from '@uikit/components/DatePicker/DatePicker';
import styles from './styles.module.css';
import { getLastRecordDefaults } from '../../utils/lastRecordDefaults';
import { MusclesMap } from '../MusclesMap';
import { MusclesMapFemale } from '../MusclesMapFemale';
import { storage } from '../../utils/storage';

export type ExerciseRecordFormValue = {
  exerciseId: string;
  kind: 'REPS' | 'TIME';
  repsAmount?: string;
  durationMs?: string;
  date: string;
  side?: 'left' | 'right';
  weight?: string;
  note?: string;
};

export function ExerciseRecordForm({
  exercises,
  records,
  form,
  onChange,
  initialMuscleFilter,
  onClose,
}: {
  exercises: Exercise[];
  records: ExerciseRecordResponse[];
  form: ExerciseRecordFormValue;
  onChange: (next: ExerciseRecordFormValue) => void;
  initialMuscleFilter?: Muscles[];
  onClose?: () => void;
}) {
  const today = dayjs();
  const dateValue = dayjs(form.date);
  const { t } = useTranslation();
  const isEditing = Boolean(form.exerciseId);
  const [step, setStep] = React.useState<'pickExercise' | 'details'>(isEditing ? 'details' : 'pickExercise');
  const [query, setQuery] = React.useState('');
  const [muscleFilter, setMuscleFilter] = React.useState<Muscles[]>(initialMuscleFilter ?? []);
  const navigate = useNavigate();
  const isFemaleMap = storage.get<string>('mapSex', 'male') === 'female';

  const toggleMuscleFilter = (m: Muscles) => {
    setMuscleFilter((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));
  };

  React.useEffect(() => {
    if (form.exerciseId) {
      setStep('details');
      return;
    }
    if (!isEditing) {
      setStep('pickExercise');
    }
  }, [form.exerciseId, isEditing]);

  const selectedExercise = React.useMemo(
    () => exercises.find((x) => x._id === form.exerciseId) ?? null,
    [exercises, form.exerciseId],
  );

  React.useEffect(() => {
    if (selectedExercise?.unilateral && !form.side) onChange({ ...form, side: 'left' });
  }, [selectedExercise, form, onChange]);

  const filteredExercises = React.useMemo(() => {
    let result = exercises;
    const q = query.trim().toLowerCase();
    if (q) result = result.filter((e) => e.name.toLowerCase().includes(q));
    if (muscleFilter.length) {
      result = result.filter((e) => e.muscles?.some((m) => muscleFilter.includes(m as Muscles)));
    }
    return result;
  }, [exercises, query, muscleFilter]);

  const suggestedWeights = React.useMemo(() => {
    if (!form.exerciseId) return [];
    const weights = new Map<number, { count: number; lastDate: string }>();
    for (const { exerciseId, archived, weight, date } of records) {
      if (exerciseId !== form.exerciseId || archived || !weight || !Number.isFinite(weight)) continue;
      const previous = weights.get(weight);
      weights.set(weight, {
        count: (previous?.count ?? 0) + 1,
        lastDate: previous && previous.lastDate > date ? previous.lastDate : date,
      });
    }
    return [...weights.entries()]
      .sort(([weightA, a], [weightB, b]) => (
        b.count - a.count || b.lastDate.localeCompare(a.lastDate) || weightA - weightB
      ))
      .slice(0, 5)
      .map(([weight]) => weight);
  }, [records, form.exerciseId]);

  const pickExercise = (e: Exercise) => {
    const defaults = getLastRecordDefaults(e._id);
    onChange({
      ...form,
      exerciseId: e._id,
      kind: e.type,
      side: e.unilateral ? 'left' : undefined,
      repsAmount: defaults?.repsAmount ?? form.repsAmount,
      durationMs: defaults?.durationMs ?? form.durationMs,
      weight: defaults?.weight ?? '0',
    });
    setStep('details');
  };

  return (
    <div className={styles.root}>
      {step === 'pickExercise' ? (
        <div className={styles.step}>
          <div className={styles.muscleFilterMap}>
            {isFemaleMap
              ? <MusclesMapFemale muscles={muscleFilter} onMuscleClicked={toggleMuscleFilter} />
              : <MusclesMap muscles={muscleFilter} onMuscleClicked={toggleMuscleFilter} />}
          </div>
          <Input
            value={query}
            onChange={(evt) => setQuery((evt.target as HTMLInputElement).value)}
            placeholder={t('records.exercise')}
            aria-label={t('records.exercise')}
          />
          <div className={styles.exerciseList} role="list">
            {filteredExercises.length ? (
              filteredExercises.map((e) => (
            <Button
              key={e._id}
                  type="ghost"
                  size="md"
                  className={styles.exerciseItem}
                  onClick={() => pickExercise(e)}
            >
              {e.name}
            </Button>
              ))
            ) : (
              <div className={styles.emptyListText}>
                {muscleFilter.length
                  ? t('records.noExercisesForMuscles')
                  : t('records.noExercisesFound')}
                {' '}
                <button
                  type="button"
                  className={styles.createLink}
                  onClick={() => {
                    onClose?.();
                    setTimeout(() => navigate('/exercises?createNew=true'), 50);
                  }}
                >
                  {t('records.createExercise')}
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className={styles.selectedRow}>
            <div className={styles.selectedName}>
              {selectedExercise?.name ?? t('records.exercise')}
            </div>
            {!isEditing && (
              <Button
                type="ghost"
                size="sm"
                onClick={() => {
                  onChange({ ...form, exerciseId: '' });
                  setQuery('');
                  setStep('pickExercise');
                }}
              >
                Change
              </Button>
            )}
          </div>
          {selectedExercise?.unilateral && (
            <div role="group" aria-label="Сторона тела" className={styles.sideSelector}>
              <div className={styles.sideControl}>
                <span className={form.side === 'left' ? styles.activeSide : styles.inactiveSide}>Левая</span>
                <Toggle
                  className={styles.sideSwitch}
                  checked={form.side === 'right'}
                  callback={() => onChange({ ...form, side: form.side === 'right' ? 'left' : 'right' })}
                  aria-label="Правая сторона"
                />
                <span className={form.side === 'right' ? styles.activeSide : styles.inactiveSide}>Правая</span>
              </div>
            </div>
          )}
          {selectedExercise && (
            <div className={styles.selectedMap}>
              {isFemaleMap
                ? <MusclesMapFemale muscles={selectedExercise.muscles} side={form.side} />
                : <MusclesMap muscles={selectedExercise.muscles} side={form.side} />}
            </div>
          )}
      {isMobile ? (
        <Input
          label={t('records.date')}
          type="date"
          value={dateValue.format('YYYY-MM-DD')}
          onChange={(e) => {
            const d = dayjs((e.target as HTMLInputElement).value);
            if (d.isValid()) onChange({ ...form, date: d.startOf('day').toISOString() });
          }}
          max={today.format('YYYY-MM-DD')}
        />
      ) : (
        <DatePicker
          label={t('records.date')}
          value={dateValue.toISOString()}
          onChange={(iso) => {
            if (iso) onChange({ ...form, date: dayjs(iso).startOf('day').toISOString() });
          }}
          maxDate={today}
        />
      )}
      {form.kind === 'REPS' ? (
        <Input
          label={t('records.reps')}
          type="number"
          value={form.repsAmount || ''}
          onChange={(e) => onChange({ ...form, repsAmount: (e.target as HTMLInputElement).value })}
        />
      ) : (
        <Input
          label={t('records.durationMin')}
          type="number"
          value={form.durationMs ? String(Math.round(Number(form.durationMs) / 60000)) : ''}
          onChange={(e) => {
            const minutesStr = (e.target as HTMLInputElement).value;
            if (minutesStr === '') {
              onChange({ ...form, durationMs: undefined });
              return;
            }
            const minutes = Number(minutesStr);
            if (Number.isFinite(minutes) && minutes >= 0) {
              onChange({ ...form, durationMs: String(Math.round(minutes * 60000)) });
            }
          }}
        />
      )}
      <Input
        label={t('records.weightKg')}
        type="number"
        value={form.weight || ''}
        onChange={(e) => onChange({ ...form, weight: (e.target as HTMLInputElement).value })}
      />
      {suggestedWeights.length > 0 && (
        <div className={styles.weightChips} role="group" aria-label={t('records.weightKg')}>
          {suggestedWeights.map((weight) => (
            <Chip
              key={weight}
              selected={Number(form.weight) === weight}
              onClick={() => onChange({ ...form, weight: String(weight) })}
            >
              {weight}
            </Chip>
          ))}
        </div>
      )}
      {/* <Input */}
      {/*  label={t('records.note')} */}
      {/*  value={form.note || ''} */}
      {/*  onChange={(e) => onChange({ ...form, note: (e.target as HTMLInputElement).value })} */}
      {/* /> */}
        </>
      )}
    </div>
  );
}
