import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { HeureGridEditResult } from '../../components/HeureGridEditorCell';
import { addDaysIso, toIsoDate } from '../../components/dateUtils';
import { canEditScore, parseScoreInputValue, scoreToInputValue } from '../../lib/matchStatus';
import { useLatestHandlers } from '../../lib/useLatestHandlers';
import { getUserRowDateTime, resolveUserDateEdit } from '../../components/userRowDateTime';
import { updateCalendarDate, updateCalendarHeure, updateCalendarScore, updateCalendarStatus } from './calendrierApi';
import { getStatusAfterScoreEdit } from './calendrierUtils';
import type { ScoreDraft } from './ScoreCell';
import type { CalendrierRow } from './types';

export type RowSaveStatus = 'idle' | 'saving' | 'saved' | 'failed';

export interface CalendrierRowEditingOptions {
  /** Rows in display order, used to move the editor to the adjacent row. */
  orderedRows: CalendrierRow[];
  setRows: Dispatch<SetStateAction<CalendrierRow[]>>;
  /** Error sink: `message` is the user-facing fallback, `cause` the caught API error when there is one. */
  onError: (message: string, cause?: unknown) => void;
  setSelectedRowId: Dispatch<SetStateAction<string | number | null>>;
  /** Called after a saved status or score change (the tour ranking may have changed). */
  onResultSaved: (row: CalendrierRow) => void;
  /** Enables the inline date editor, inserted in the Tab cycle: status -> date -> heure -> score. */
  withDate?: boolean;
}

/**
 * Inline editing of status / (date) / time / score in a match grid: one editor at a time, drafts,
 * save to the API, keyboard moves (Tab between fields, up/down between rows) and per-row save status.
 * Returned `handlers` are stable (see useLatestHandlers).
 */
export function useCalendrierRowEditing({
  orderedRows,
  setRows,
  onError,
  setSelectedRowId,
  onResultSaved,
  withDate = false,
}: CalendrierRowEditingOptions) {
  const [rowSaveStatus, setRowSaveStatus] = useState<Record<string, RowSaveStatus>>({});
  const [editingScoreRowId, setEditingScoreRowId] = useState<string | number | null>(null);
  const [editingHeureRowId, setEditingHeureRowId] = useState<string | number | null>(null);
  const [editingStatusRowId, setEditingStatusRowId] = useState<string | number | null>(null);
  const [editingDateRowId, setEditingDateRowId] = useState<string | number | null>(null);
  const [scoreDraft, setScoreDraft] = useState<ScoreDraft>({ tabDom: '', butDom: '', butExt: '', tabExt: '' });
  const [dateDraft, setDateDraft] = useState<string>('');
  const [statusDraft, setStatusDraft] = useState<number>(5);
  const [rowModified, setRowModified] = useState<Record<string, boolean>>({});
  const rowModifiedRef = useRef<Record<string, boolean>>({});
  const savingScoreRowIdRef = useRef<string | number | null>(null);
  const savedIconTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const scoreInitialDraftRef = useRef<ScoreDraft | null>(null);
  const statusInitialValueRef = useRef<number | null>(null);

  const orderedRowsRef = useRef<CalendrierRow[]>(orderedRows);
  useEffect(() => {
    orderedRowsRef.current = orderedRows;
  }, [orderedRows]);

  useEffect(() => () => {
    Object.values(savedIconTimersRef.current).forEach((timer) => clearTimeout(timer));
    savedIconTimersRef.current = {};
  }, []);

  const setRowStatusWithAutoHide = (rowId: string | number, status: RowSaveStatus): void => {
    const key = String(rowId);
    const timer = savedIconTimersRef.current[key];
    if (timer) {
      clearTimeout(timer);
      delete savedIconTimersRef.current[key];
    }

    setRowSaveStatus((prev) => ({ ...prev, [key]: status }));

    if (status === 'saved') {
      savedIconTimersRef.current[key] = setTimeout(() => {
        setRowSaveStatus((prev) => {
          if ((prev[key] ?? 'idle') !== 'saved') {
            return prev;
          }
          return { ...prev, [key]: 'idle' };
        });
        delete savedIconTimersRef.current[key];
      }, 3500);
    }
  };

  const setRowModifiedFlag = (rowId: string | number, modified: boolean): void => {
    const key = String(rowId);
    rowModifiedRef.current[key] = modified;
    setRowModified((prev) => {
      if ((prev[key] ?? false) === modified) {
        return prev;
      }
      return { ...prev, [key]: modified };
    });
  };

  const startScoreEdit = (row: CalendrierRow): void => {
    if (!canEditScore(Number(row.ETAT))) {
      return;
    }

    setSelectedRowId(row.RECLEUNIK);
    setEditingStatusRowId(null);
    setEditingDateRowId(null);
    setEditingHeureRowId(null);
    setEditingScoreRowId(row.RECLEUNIK);
    const initialDraft = {
      tabDom: scoreToInputValue(row.TABDOM),
      butDom: scoreToInputValue(row.BUTDOM),
      butExt: scoreToInputValue(row.BUTEXT),
      tabExt: scoreToInputValue(row.TABEXT),
    };
    scoreInitialDraftRef.current = initialDraft;
    setScoreDraft(initialDraft);
    setRowModifiedFlag(row.RECLEUNIK, false);
  };

  const cancelScoreEdit = (row: CalendrierRow): void => {
    setScoreDraft({
      tabDom: scoreToInputValue(row.TABDOM),
      butDom: scoreToInputValue(row.BUTDOM),
      butExt: scoreToInputValue(row.BUTEXT),
      tabExt: scoreToInputValue(row.TABEXT),
    });
    scoreInitialDraftRef.current = null;
    setRowModifiedFlag(row.RECLEUNIK, false);
    setEditingScoreRowId((current) => (current === row.RECLEUNIK ? null : current));
  };

  const startHeureEdit = (row: CalendrierRow): void => {
    setSelectedRowId(row.RECLEUNIK);
    setEditingStatusRowId(null);
    setEditingDateRowId(null);
    setEditingScoreRowId(null);
    setEditingHeureRowId(row.RECLEUNIK);
    setRowModifiedFlag(row.RECLEUNIK, false);
  };

  const cancelHeureEdit = (row: CalendrierRow): void => {
    setRowModifiedFlag(row.RECLEUNIK, false);
    setEditingHeureRowId((current) => (current === row.RECLEUNIK ? null : current));
  };

  const updateScoreDraft = (rowId: string | number, patch: Partial<ScoreDraft>): void => {
    setScoreDraft((prev) => {
      const next = { ...prev, ...patch };
      // Any keystroke counts as a modification, even if the resulting value is unchanged.
      setRowModifiedFlag(rowId, true);
      return next;
    });
  };

  const startStatusEdit = (row: CalendrierRow): void => {
    setSelectedRowId(row.RECLEUNIK);
    setEditingDateRowId(null);
    setEditingScoreRowId(null);
    setEditingHeureRowId(null);
    setEditingStatusRowId(row.RECLEUNIK);
    const initialValue = Number(row.ETAT);
    statusInitialValueRef.current = initialValue;
    setStatusDraft(initialValue);
    setRowModifiedFlag(row.RECLEUNIK, false);
  };

  const updateStatusDraft = (rowId: string | number, nextValue: number): void => {
    setStatusDraft(nextValue);
    setRowModifiedFlag(rowId, nextValue !== statusInitialValueRef.current);
  };

  const cancelStatusEdit = (row: CalendrierRow): void => {
    setStatusDraft(Number(row.ETAT));
    statusInitialValueRef.current = null;
    setRowModifiedFlag(row.RECLEUNIK, false);
    setEditingStatusRowId((current) => (current === row.RECLEUNIK ? null : current));
  };

  const commitStatusEdit = async (row: CalendrierRow, nextValue?: number): Promise<boolean> => {
    const rowId = row.RECLEUNIK;
    if (editingStatusRowId !== rowId) return false;
    if (savingScoreRowIdRef.current === rowId) return false;

    const effectiveStatus = typeof nextValue === 'number' ? nextValue : statusDraft;
    const isModified = effectiveStatus !== Number(row.ETAT);

    if (!isModified) {
      statusInitialValueRef.current = null;
      setRowModifiedFlag(rowId, false);
      setEditingStatusRowId((current) => (current === rowId ? null : current));
      return true;
    }

    savingScoreRowIdRef.current = rowId;
    setRowStatusWithAutoHide(rowId, 'saving');

    try {
      await updateCalendarStatus(rowId, { ETAT: effectiveStatus });
      setRows((prev) => prev.map((item) => (
        item.RECLEUNIK === rowId
          ? { ...item, ETAT: effectiveStatus }
          : item
      )));
      onResultSaved(row);
      setRowStatusWithAutoHide(rowId, 'saved');
      return true;
    } catch (error) {
      onError('Impossible d\'enregistrer le statut.', error);
      setRowStatusWithAutoHide(rowId, 'failed');
      return false;
    } finally {
      savingScoreRowIdRef.current = null;
      statusInitialValueRef.current = null;
      setRowModifiedFlag(rowId, false);
      setEditingStatusRowId((current) => (current === rowId ? null : current));
    }
  };

  /**
   * Saves a validated hour edit (`edit`: Paris 'HH:MM', '' when cleared, + date shift from the editor; null = unchanged).
   * A non-zero shift moves the match date in the same update (hour typed in another zone across midnight).
   */
  const commitHeureEdit = async (row: CalendrierRow, edit: HeureGridEditResult): Promise<boolean> => {
    const rowId = row.RECLEUNIK;
    if (editingHeureRowId !== rowId) return false;
    if (savingScoreRowIdRef.current === rowId) return false;

    if (!edit) {
      setEditingHeureRowId((current) => (current === rowId ? null : current));
      return true;
    }

    const heureValue = edit.parisTime;
    const currentDate = String(row.DATE ?? '');
    const shiftedDate = edit.dayShift !== 0 ? addDaysIso(currentDate, edit.dayShift) : '';
    if (edit.dayShift !== 0 && !shiftedDate) {
      return false;
    }

    savingScoreRowIdRef.current = rowId;
    setRowStatusWithAutoHide(rowId, 'saving');

    try {
      await updateCalendarHeure(rowId, shiftedDate ? { HEURE: heureValue, DATE: shiftedDate } : { HEURE: heureValue });
      setRows((prev) => prev.map((item) => (
        item.RECLEUNIK === rowId
          ? { ...item, HEURE: heureValue, DATE: shiftedDate || item.DATE }
          : item
      )));
      setRowStatusWithAutoHide(rowId, 'saved');
      return true;
    } catch (error) {
      onError('Impossible d\'enregistrer l\'heure.', error);
      setRowStatusWithAutoHide(rowId, 'failed');
      return false;
    } finally {
      savingScoreRowIdRef.current = null;
      setRowModifiedFlag(rowId, false);
      setEditingHeureRowId((current) => (current === rowId ? null : current));
    }
  };

  const startDateEdit = (row: CalendrierRow): void => {
    setSelectedRowId(row.RECLEUNIK);
    setEditingStatusRowId(null);
    setEditingHeureRowId(null);
    setEditingScoreRowId(null);
    setEditingDateRowId(row.RECLEUNIK);
    // The editor shows the user-zone date (the one displayed in the grid).
    setDateDraft(getUserRowDateTime(row).date);
  };

  const updateDateDraft = (nextValue: string): void => {
    setDateDraft(nextValue);
  };

  const cancelDateEdit = (row: CalendrierRow): void => {
    setDateDraft('');
    setEditingDateRowId((current) => (current === row.RECLEUNIK ? null : current));
  };

  const commitDateEdit = async (row: CalendrierRow, nextIsoDate?: string): Promise<boolean> => {
    const rowId = row.RECLEUNIK;
    if (editingDateRowId !== rowId) return false;
    if (savingScoreRowIdRef.current === rowId) return false;

    const isoDate = toIsoDate(typeof nextIsoDate === 'string' ? nextIsoDate : dateDraft);
    if (!isoDate) {
      onError('Date invalide.');
      return false;
    }

    if (isoDate === getUserRowDateTime(row).date) {
      setDateDraft('');
      setEditingDateRowId((current) => (current === rowId ? null : current));
      return true;
    }

    // Typed user-zone date + displayed user-zone hour -> Paris date (and hour if the DST offset differs).
    const parisEdit = resolveUserDateEdit({ date: row.DATE, time: row.HEURE }, isoDate);
    const payload = parisEdit.timeChanged
      ? { DATE: parisEdit.date, HEURE: parisEdit.time }
      : { DATE: parisEdit.date };

    savingScoreRowIdRef.current = rowId;
    setRowStatusWithAutoHide(rowId, 'saving');

    try {
      await updateCalendarDate(rowId, payload);
      setRows((prev) => prev.map((item) => (
        item.RECLEUNIK === rowId
          ? { ...item, ...payload }
          : item
      )));
      setRowStatusWithAutoHide(rowId, 'saved');
      return true;
    } catch (error) {
      onError('Impossible d\'enregistrer la date.', error);
      setRowStatusWithAutoHide(rowId, 'failed');
      return false;
    } finally {
      savingScoreRowIdRef.current = null;
      setDateDraft('');
      setEditingDateRowId((current) => (current === rowId ? null : current));
    }
  };

  const moveHeureEditToAdjacentRow = async (
    row: CalendrierRow,
    direction: 'up' | 'down',
    edit: HeureGridEditResult,
  ): Promise<void> => {
    const currentIndex = orderedRows.findIndex((item) => item.RECLEUNIK === row.RECLEUNIK);
    if (currentIndex < 0) {
      return;
    }

    await commitHeureEdit(row, edit);

    const nextIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (nextIndex < 0 || nextIndex >= orderedRows.length) {
      return;
    }

    const nextRow = orderedRows[nextIndex];
    startHeureEdit(nextRow);
  };

  const commitScoreEdit = async (row: CalendrierRow): Promise<boolean> => {
    const rowId = row.RECLEUNIK;
    if (editingScoreRowId !== rowId) return false;
    if (savingScoreRowIdRef.current === rowId) return false;
    if (!canEditScore(Number(row.ETAT))) {
      scoreInitialDraftRef.current = null;
      setEditingScoreRowId((current) => (current === rowId ? null : current));
      return false;
    }

    if (!(rowModifiedRef.current[String(rowId)] ?? rowModified[String(rowId)] ?? false)) {
      scoreInitialDraftRef.current = null;
      setEditingScoreRowId((current) => (current === rowId ? null : current));
      return true;
    }

    savingScoreRowIdRef.current = rowId;
    const payload = {
      TABDOM: parseScoreInputValue(scoreDraft.tabDom),
      BUTDOM: parseScoreInputValue(scoreDraft.butDom),
      BUTEXT: parseScoreInputValue(scoreDraft.butExt),
      TABEXT: parseScoreInputValue(scoreDraft.tabExt),
    } as {
      TABDOM: number;
      BUTDOM: number;
      BUTEXT: number;
      TABEXT: number;
      ETAT?: number;
    };

    const nextStatus = getStatusAfterScoreEdit(row);
    if (nextStatus !== Number(row.ETAT)) {
      payload.ETAT = nextStatus;
    }

    setRowStatusWithAutoHide(rowId, 'saving');

    try {
      await updateCalendarScore(rowId, payload);
      setRows((prev) => prev.map((item) => (
        item.RECLEUNIK === rowId
          ? {
              ...item,
              TABDOM: payload.TABDOM,
              BUTDOM: payload.BUTDOM,
              BUTEXT: payload.BUTEXT,
              TABEXT: payload.TABEXT,
              ETAT: payload.ETAT ?? item.ETAT,
            }
          : item
      )));
      onResultSaved(row);
      setRowStatusWithAutoHide(rowId, 'saved');
      return true;
    } catch (error) {
      onError('Impossible d\'enregistrer le score.', error);
      setRowStatusWithAutoHide(rowId, 'failed');
      return false;
    } finally {
      savingScoreRowIdRef.current = null;
      scoreInitialDraftRef.current = null;
      setRowModifiedFlag(rowId, false);
      setEditingScoreRowId((current) => (current === rowId ? null : current));
    }
  };

  const moveScoreEditToAdjacentRow = async (row: CalendrierRow, direction: 'up' | 'down'): Promise<void> => {
    const currentIndex = orderedRows.findIndex((item) => item.RECLEUNIK === row.RECLEUNIK);
    if (currentIndex < 0) {
      return;
    }

    await commitScoreEdit(row);

    const step = direction === 'up' ? -1 : 1;
    for (let index = currentIndex + step; index >= 0 && index < orderedRows.length; index += step) {
      const nextRow = orderedRows[index];
      if (!canEditScore(Number(nextRow.ETAT))) {
        continue;
      }
      startScoreEdit(nextRow);
      return;
    }
  };

  const findLatestOrderedRowById = (rowId: string | number): CalendrierRow | undefined => {
    return orderedRowsRef.current.find((item) => String(item.RECLEUNIK) === String(rowId));
  };

  const openFieldForRowId = (rowId: string | number, field: 'status' | 'date' | 'heure' | 'score'): void => {
    window.requestAnimationFrame(() => {
      const latestRow = findLatestOrderedRowById(rowId);
      if (!latestRow) {
        return;
      }

      if (field === 'status') {
        startStatusEdit(latestRow);
        return;
      }

      if (field === 'date') {
        startDateEdit(latestRow);
        return;
      }

      if (field === 'heure') {
        startHeureEdit(latestRow);
        return;
      }

      if (!canEditScore(Number(latestRow.ETAT))) {
        startStatusEdit(latestRow);
        return;
      }
      startScoreEdit(latestRow);
    });
  };

  const handleStatusTabOut = async (row: CalendrierRow, direction: 'next' | 'prev') => {
    const rowId = row.RECLEUNIK;
    const committed = await commitStatusEdit(row);
    if (!committed) {
      return;
    }

    if (direction === 'next') {
      openFieldForRowId(rowId, withDate ? 'date' : 'heure');
      return;
    }

    openFieldForRowId(rowId, 'score');
  };

  const handleDateTabOut = async (row: CalendrierRow, direction: 'next' | 'prev') => {
    const rowId = row.RECLEUNIK;
    const committed = await commitDateEdit(row);
    if (!committed) {
      return;
    }

    if (direction === 'next') {
      openFieldForRowId(rowId, 'heure');
      return;
    }

    openFieldForRowId(rowId, 'status');
  };

  const handleHeureTabOut = async (row: CalendrierRow, direction: 'next' | 'prev', edit: HeureGridEditResult) => {
    const rowId = row.RECLEUNIK;
    const committed = await commitHeureEdit(row, edit);
    if (!committed) {
      return;
    }

    if (direction === 'next') {
      openFieldForRowId(rowId, 'score');
      return;
    }

    openFieldForRowId(rowId, withDate ? 'date' : 'status');
  };

  const handleScoreTabOut = async (row: CalendrierRow, direction: 'next' | 'prev') => {
    const rowId = row.RECLEUNIK;
    const committed = await commitScoreEdit(row);
    if (!committed) {
      return;
    }

    if (direction === 'next') {
      openFieldForRowId(rowId, 'status');
      return;
    }

    openFieldForRowId(rowId, 'heure');
  };

  const handlers = useLatestHandlers({
    startStatusEdit,
    updateStatusDraft,
    commitStatusEdit,
    cancelStatusEdit,
    handleStatusTabOut,
    startDateEdit,
    updateDateDraft,
    commitDateEdit,
    cancelDateEdit,
    handleDateTabOut,
    startHeureEdit,
    commitHeureEdit,
    cancelHeureEdit,
    moveHeureEditToAdjacentRow,
    handleHeureTabOut,
    startScoreEdit,
    updateScoreDraft,
    setRowModifiedFlag,
    commitScoreEdit,
    cancelScoreEdit,
    moveScoreEditToAdjacentRow,
    handleScoreTabOut,
  });

  return {
    rowSaveStatus,
    editingStatusRowId,
    statusDraft,
    editingDateRowId,
    dateDraft,
    editingHeureRowId,
    editingScoreRowId,
    scoreDraft,
    handlers,
  };
}

export type CalendrierRowEditing = ReturnType<typeof useCalendrierRowEditing>;
