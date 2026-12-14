import React, { useMemo, useState } from 'react';
import Button from '@uikit/components/Button/Button';
import Modal from '@uikit/components/Modal/Modal';
import { Muscles } from '@shared/Shared.model';
import { Link as RouterLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Spinner from '@uikit/components/Spinner/Spinner';
import EmptyView from '@uikit/components/EmptyView/EmptyView';
import dayjs from 'dayjs';
import {
  Exercise,
  ExerciseRecordResponse,
} from '@shared/Exercise.model';
import type { Metric, MetricRecordResponse } from '@shared/Metrics.model';
import { setLastRecordDefaults } from '../../utils/lastRecordDefaults';
import { DateRange } from '../../components/DateRange';
import { PeriodChips } from '../../components/PeriodChips';
import { useDateRangeStore } from '../../store/filters';
import { ExerciseRecordCard } from '../../components/ExerciseRecordCard';
import { ExerciseGroupCard } from '../../components/ExerciseGroupCard';
import { ExerciseRecordForm, ExerciseRecordFormValue } from '../../components/ExerciseRecordForm';
import { MetricForm, MetricFormValue } from '../../components/MetricForm';
import { MetricRecordForm, MetricRecordFormValue } from '../../components/MetricRecordForm';
import { MetricRecordCard } from '../../components/MetricRecordCard';
import { MusclesMap } from '../../components/MusclesMap';
import { MusclesMapFemale } from '../../components/MusclesMapFemale';
import type { MapSex } from '../Settings';
import { AddFab } from '../../components/AddFab';
import { useModalBackClose } from '../../hooks/useModalBackClose';
import { useDbReload } from '../../offline/hooks';
import {
  getExerciseRecordsLocal,
  getExercisesLocal,
  getMetricRecordsLocal,
  getMetricsLocal,
} from '../../offline/repo';
import { upsertExerciseRecordLocal, upsertMetricLocal, upsertMetricRecordLocal } from '../../offline/mutations';
import styles from './styles.module.css';

const Home: React.FC<{ mapSex?: MapSex }> = ({ mapSex = 'male' }) => {
  const range = useDateRangeStore((s) => s.range);
  const setRange = useDateRangeStore((s) => s.setRange);
  const { t } = useTranslation();
  const exercisesLoader = React.useCallback(() => getExercisesLocal(), []);
  const { data: allExercises, loading: isLoadingExercises } = useDbReload<Exercise[]>(exercisesLoader, []);
  const metricsLoader = React.useCallback(() => getMetricsLocal(), []);
  const { data: allMetrics, loading: isLoadingMetrics } = useDbReload<Metric[]>(metricsLoader, []);
  const exerciseRecordsLoader = React.useCallback(() => getExerciseRecordsLocal(), []);
  const { data: allExerciseRecords, loading: isLoadingRecords } = useDbReload<ExerciseRecordResponse[]>(exerciseRecordsLoader, []);
  const metricRecordsLoader = React.useCallback(() => getMetricRecordsLocal(), []);
  const { data: allMetricRecords, loading: isLoadingMetricRecords } = useDbReload<MetricRecordResponse[]>(metricRecordsLoader, []);

  const exercises = useMemo(() => allExercises.filter((e) => !e.archived), [allExercises]);
  const metrics = useMemo(() => allMetrics.filter((m) => !m.archived), [allMetrics]);

  const exerciseById = useMemo(() => new Map(exercises.map((e) => [e._id, e])), [exercises]);
  const metricById = useMemo(() => new Map(metrics.map((m) => [m._id, m])), [metrics]);

  const inRange = React.useCallback((iso: string) => {
    const d = dayjs(iso);
    if (!d.isValid()) return false;
    const from = dayjs(range.from);
    const to = dayjs(range.to);
    return d.valueOf() >= from.valueOf() && d.valueOf() <= to.valueOf();
  }, [range.from, range.to]);

  const records = useMemo(
    () => (allExerciseRecords
      .filter((r) => !r.archived)
      .filter((r) => inRange(r.date))
      .sort((a, b) => (a.createdAt ?? a.date).localeCompare(b.createdAt ?? b.date))
      .map((r) => ({ ...r, exercise: exerciseById.get(r.exerciseId) ?? r.exercise })) as ExerciseRecordResponse[]),
    [allExerciseRecords, inRange, exerciseById],
  );

  const metricRecords = useMemo(
    () => (allMetricRecords
      .filter((r) => !r.archived)
      .filter((r) => inRange(r.date))
      .map((r) => ({ ...r, metric: r.metric ?? metricById.get(r.metricId) })) as MetricRecordResponse[]),
    [allMetricRecords, inRange, metricById],
  );
  type CurrentModal =
    | 'RecordType'
    | 'ExerciseCreate'
    | 'ExerciseEdit'
    | 'MetricDefinitionCreate'
    | 'MetricCreate'
    | 'MetricEdit'
    | null;
  const [currentModal, setCurrentModal] = useState<CurrentModal>(null);
  const [submitting, setSubmitting] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<ExerciseRecordFormValue>({
    exerciseId: '',
    kind: 'REPS',
    date: range.from,
  });
  const [muscleFilterForForm, setMuscleFilterForForm] = useState<Muscles[]>([]);
  const [metricDefinition, setMetricDefinition] = useState<MetricFormValue>({ name: '', unit: 'count', muscles: [] });
  const [metricEditId, setMetricEditId] = useState<string | null>(null);
  const [metricForm, setMetricForm] = useState<MetricRecordFormValue>({
    metricId: '',
    date: range.from,
  });

  const highlightedMuscles = useMemo(
    () => Array.from(
      new Set(
        records.flatMap((r) => (r.exercise?.muscles ? r.exercise.muscles : [])),
      ),
    ) as Muscles[],
    [records],
  );

  const highlightedSides = useMemo(() => {
    const result: Partial<Record<Muscles, Array<'left' | 'right'>>> = {};
    records.forEach((r) => r.exercise?.muscles?.forEach((m) => {
      const sides = r.side ? [r.side] : ['left', 'right'] as const;
      result[m] = Array.from(new Set([...(result[m] ?? []), ...sides]));
    }));
    return result;
  }, [records]);

  const groups = useMemo<{ exercise?: Exercise; records: ExerciseRecordResponse[] }[]>(() => {
    const order: string[] = [];
    const map = new Map<string, { exercise?: Exercise; records: ExerciseRecordResponse[] }>();
    records.forEach((r) => {
      const key = r.exerciseId;
      if (!map.has(key)) {
        order.push(key);
        map.set(key, { exercise: r.exercise, records: [r] });
      } else {
        map.get(key)!.records.push(r);
      }
    });
    return order.map((k) => map.get(k)!).filter(Boolean);
  }, [records]);

  const openAnotherSet = (record: ExerciseRecordResponse) => {
    const last = allExerciseRecords
      .filter((r) => !r.archived && r.exerciseId === record.exerciseId)
      .sort((a, b) => (b.createdAt ?? b.date).localeCompare(a.createdAt ?? a.date))[0] ?? record;
    setForm({
      exerciseId: last.exerciseId,
      kind: last.kind,
      date: range.from,
      weight: last.weight == null ? undefined : String(last.weight),
      repsAmount: last.repsAmount == null ? undefined : String(last.repsAmount),
      durationMs: last.durationMs == null ? undefined : String(last.durationMs),
      side: last.side ?? (exerciseById.get(last.exerciseId)?.unilateral ? 'left' : undefined),
    });
    setMuscleFilterForForm([]);
    setCurrentModal('ExerciseCreate');
  };

  const submit = async () => {
    if (!form.exerciseId || submitting || (exerciseById.get(form.exerciseId)?.unilateral && !form.side)) return;
    setSubmitting(true);
    try {
      await upsertExerciseRecordLocal({
        exerciseId: form.exerciseId,
        kind: form.kind,
        side: form.side,
        repsAmount: form.kind === 'REPS' ? Number(form.repsAmount) : undefined,
        durationMs: form.kind === 'TIME' ? Number(form.durationMs) : undefined,
        date: form.date,
        weight: form.weight ? Number(form.weight) : undefined,
        note: form.note || undefined,
      });
      setLastRecordDefaults(form.exerciseId, {
        repsAmount: form.repsAmount || undefined,
        durationMs: form.durationMs || undefined,
        weight: form.weight || undefined,
      });
      setCurrentModal(null);
      setForm({ exerciseId: '', kind: 'REPS', date: range.from });
    } finally {
      setSubmitting(false);
    }
  };

  const submitMetric = async () => {
    if (!metricForm.metricId || !metricForm.value || submitting) return;
    setSubmitting(true);
    try {
      await upsertMetricRecordLocal({
        metricId: metricForm.metricId,
        value: Number(metricForm.value),
        date: metricForm.date,
        note: metricForm.note || undefined,
      });
      setCurrentModal(null);
      setMetricForm({ metricId: '', date: range.from });
    } finally {
      setSubmitting(false);
    }
  };

  // Close dialogs on mobile back button
  useModalBackClose(currentModal != null, () => setCurrentModal(null));

  const isLoading = isLoadingExercises || isLoadingRecords || isLoadingMetrics || isLoadingMetricRecords;
  const openAddRecord = () => {
    setForm({ exerciseId: '', kind: 'REPS', date: range.from });
    setMuscleFilterForForm([]);
    setCurrentModal('ExerciseCreate');
  };

  const openAddMetricRecord = () => {
    setMetricForm({ metricId: '', date: range.from });
    if (metrics.length) {
      setCurrentModal('MetricCreate');
    } else {
      setMetricDefinition({ name: '', unit: 'count', muscles: [] });
      setCurrentModal('MetricDefinitionCreate');
    }
  };

  const createMetric = async () => {
    const name = metricDefinition.name.trim();
    if (!name || submitting) return;
    setSubmitting(true);
    try {
      const metric = await upsertMetricLocal({ ...metricDefinition, name });
      setMetricForm({ ...metricForm, metricId: metric._id });
      setCurrentModal((modal) => (modal === 'MetricDefinitionCreate' ? 'MetricCreate' : modal));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.root}>
      <DateRange value={range} onChange={setRange} />
      <PeriodChips range={range} onChange={setRange} records={allExerciseRecords} />

      {!!records.length && (
        <div className={styles.musclesBox}>
          {mapSex === 'female'
            ? <MusclesMapFemale muscles={highlightedMuscles} sides={highlightedSides} onMuscleClicked={(m: Muscles) => {
              setForm({ exerciseId: '', kind: 'REPS', date: range.from });
              setMuscleFilterForForm([m]);
              setCurrentModal('ExerciseCreate');
            }} />
            : <MusclesMap muscles={highlightedMuscles} sides={highlightedSides} onMuscleClicked={(m: Muscles) => {
              setForm({ exerciseId: '', kind: 'REPS', date: range.from });
              setMuscleFilterForForm([m]);
              setCurrentModal('ExerciseCreate');
            }} />}
        </div>
      )}

      <div className={styles.list}>
        {isLoading ? (
          <div className={styles.loading}>
            <Spinner size="lg" />
          </div>
        ) : (
          <>
            {groups.map((g) => (g.records.length === 1 ? (
              <ExerciseRecordCard
                key={g.records[0]._id}
                record={g.records[0]}
                showReps={false}
                showMuscles={false}
                onAddSet={openAnotherSet}
                onOpen={(r) => {
                  setEditId(r._id);
                  setForm({
                    exerciseId: r.exerciseId,
                    kind: r.kind,
                    side: r.side,
                    repsAmount: r.kind === 'REPS' ? String(r.repsAmount ?? '') : undefined,
                    durationMs: r.kind === 'TIME' ? String(r.durationMs ?? '') : undefined,
                    weight: r.weight != null ? String(r.weight) : undefined,
                    note: r.note,
                    date: r.date,
                  });
                  setCurrentModal('ExerciseEdit');
                }}
              />
            ) : (
              <ExerciseGroupCard
                key={g.exercise?._id || g.records[0]._id}
                exercise={g.exercise}
                records={g.records}
                onAddSet={openAnotherSet}
                onOpen={(r) => {
                  setEditId(r._id);
                  setForm({
                    exerciseId: r.exerciseId,
                    kind: r.kind,
                    side: r.side,
                    repsAmount: r.kind === 'REPS' ? String(r.repsAmount ?? '') : undefined,
                    durationMs: r.kind === 'TIME' ? String(r.durationMs ?? '') : undefined,
                    weight: r.weight != null ? String(r.weight) : undefined,
                    note: r.note,
                    date: r.date,
                  });
                  setCurrentModal('ExerciseEdit');
                }}
              />
            )))}

            {metricRecords.map((mr) => (
              <MetricRecordCard
                key={mr._id}
                record={mr}
                onOpen={(r) => {
                  setMetricEditId(r._id);
                  setMetricForm({
                    metricId: r.metricId,
                    value: String(r.value),
                    note: r.note,
                    date: r.date,
                  });
                  setCurrentModal('MetricEdit');
                }}
              />
            ))}

            {!records.length && !metricRecords.length && (
              exercises.length === 0 && metrics.length === 0 ? (
                <EmptyView title={t('home.noExercisesPrefix')}>
                  <div>
                    <RouterLink to="/exercises?createNew=true">{t('home.createFirstOne')}</RouterLink>
                    {' '}
                    {t('home.noExercisesSuffix')}
                  </div>
                </EmptyView>
              ) : (
                <EmptyView title={t('home.noRecordsForPeriod')}>
                  <div>{t('home.noRecordsForPeriodHint')}</div>
                  <div className={styles.emptyActions}>
                    <Button type="active" size="md" onClick={() => setCurrentModal('RecordType')}>{t('home.addRecordCta')}</Button>
                  </div>
                </EmptyView>
              )
            )}
          </>
        )}
      </div>

      <AddFab onClick={() => setCurrentModal('RecordType')} disabled={isLoading} />

      {currentModal && (
        <Modal
          title={
            currentModal === 'RecordType' ? t('home.logWhat')
              : currentModal === 'ExerciseCreate' ? t('records.addTitle')
                : currentModal === 'ExerciseEdit' ? t('records.editTitle')
                  : currentModal === 'MetricDefinitionCreate' ? t('metrics.addTitle')
                    : currentModal === 'MetricCreate' ? t('metricRecords.addTitle')
                      : t('metricRecords.editTitle')
          }
          close={() => setCurrentModal(null)}
        >
          <div className={styles.modalCol}>
            {currentModal === 'RecordType' && (
              <>
                <Button
                  type="active"
                  size="md"
                  onClick={() => {
                    setForm({ exerciseId: '', kind: 'REPS', date: range.from });
                    setMuscleFilterForForm([]);
                    setCurrentModal('ExerciseCreate');
                  }}
                  disabled={!exercises.length}
                >
                  {t('home.logExercise')}
                </Button>
                <Button
                  type="active"
                  size="md"
                  onClick={openAddMetricRecord}
                >
                  {t('home.logMetric')}
                </Button>
                {!exercises.length && (
                  <div className={styles.emptyText}>
                    <RouterLink to="/exercises?createNew=true">{t('home.createFirstOne')}</RouterLink>
                  </div>
                )}
              </>
            )}

            {currentModal === 'MetricDefinitionCreate' && (
              <>
                <MetricForm form={metricDefinition} onChange={setMetricDefinition} />
                <div className={styles.modalActions}>
                  <Button onClick={() => setCurrentModal(null)}>{t('actions.cancel')}</Button>
                  <Button onClick={createMetric} disabled={!metricDefinition.name.trim() || submitting}>
                    {t('actions.save')}
                  </Button>
                </div>
              </>
            )}

            {(currentModal === 'ExerciseCreate' || currentModal === 'ExerciseEdit') && (
              <>
                <ExerciseRecordForm
                  exercises={exercises}
                  records={allExerciseRecords}
                  form={form}
                  onChange={setForm}
                  initialMuscleFilter={muscleFilterForForm}
                  onClose={() => setCurrentModal(null)}
                />
                <div className={styles.modalActions}>
                  <Button onClick={() => setCurrentModal(null)}>{t('actions.cancel')}</Button>
                  <Button
                    disabled={submitting || !form.exerciseId || !!(exerciseById.get(form.exerciseId)?.unilateral && !form.side)}
                    onClick={async () => {
                      if (submitting) return;
                      if (currentModal === 'ExerciseCreate') {
                        await submit();
                        return;
                      }
                      if (!editId) return;
                      setSubmitting(true);
                      try {
                        await upsertExerciseRecordLocal({
                          _id: editId,
                          exerciseId: form.exerciseId,
                          kind: form.kind,
                          side: form.side,
                          repsAmount: form.kind === 'REPS' ? Number(form.repsAmount) : undefined,
                          durationMs: form.kind === 'TIME' ? Number(form.durationMs) : undefined,
                          date: form.date,
                          weight: form.weight ? Number(form.weight) : undefined,
                          note: form.note || undefined,
                        });
                        setCurrentModal(null);
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                  >
                    {t('actions.save')}
                  </Button>
                </div>
              </>
            )}

            {(currentModal === 'MetricCreate' || currentModal === 'MetricEdit') && (
              <>
                <MetricRecordForm metrics={metrics} form={metricForm} onChange={setMetricForm} />
                <div className={styles.modalActions}>
                  <Button onClick={() => setCurrentModal(null)}>{t('actions.cancel')}</Button>
                  <Button
                    onClick={async () => {
                      if (submitting) return;
                      if (currentModal === 'MetricCreate') {
                        await submitMetric();
                        return;
                      }
                      if (!metricEditId) return;
                      setSubmitting(true);
                      try {
                        await upsertMetricRecordLocal({
                          _id: metricEditId,
                          metricId: metricForm.metricId,
                          value: metricForm.value != null ? Number(metricForm.value) : 0,
                          date: metricForm.date,
                          note: metricForm.note || undefined,
                        });
                        setCurrentModal(null);
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    disabled={!metricForm.metricId || !metricForm.value || submitting}
                  >
                    {t('actions.save')}
                  </Button>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
};

export default Home;
