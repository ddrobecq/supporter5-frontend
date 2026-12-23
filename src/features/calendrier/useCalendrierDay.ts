import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { isValidCalendarDate } from '../../components/dateUtils';
import { CALENDRIER_DATE_PARAM } from '../../lib/entityNavigation';
import { useDepsChanged } from '../../lib/useDepsChanged';
import { fetchCalendarByDate } from './calendrierApi';
import { CALENDRIER_DATE_STORAGE_KEY, getInitialCalendrierDate } from './calendrierUtils';
import { getParisDatesForUserDay, selectUserDayRows } from './calendrierUserDay';
import type { CalendrierRow } from './types';

/** Valid ISO `YYYY-MM-DD` date of the `?date=` query parameter, null when absent or invalid. */
function readDateParam(search: string): string | null {
  const value = new URLSearchParams(search).get(CALENDRIER_DATE_PARAM) ?? '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match || !isValidCalendarDate(Number(match[1]), Number(match[2]), Number(match[3]))) return null;
  return value;
}

/**
 * Matches of the selected day: date (persisted in sessionStorage), loading/error state,
 * and the selected row (kept on an existing row, first row by default).
 * A valid `?date=YYYY-MM-DD` in the URL overrides the remembered date, on mount and when the URL changes.
 */
export function useCalendrierDay() {
  const location = useLocation();
  const navigate = useNavigate();
  const urlDate = readDateParam(location.search);
  const [date, setDate] = useState<string>(() => urlDate ?? getInitialCalendrierDate());
  // URL date applied while rendering when the query string changes (page already mounted).
  const [syncedSearch, setSyncedSearch] = useState(location.search);
  if (syncedSearch !== location.search) {
    setSyncedSearch(location.search);
    if (urlDate && urlDate !== date) setDate(urlDate);
  }

  // Once applied, the parameter is removed from the URL: the date then follows the navigator, and
  // the URL remembered by the admin tab does not force this date back when the tab is reselected.
  useEffect(() => {
    if (!new URLSearchParams(location.search).has(CALENDRIER_DATE_PARAM)) return;
    const params = new URLSearchParams(location.search);
    params.delete(CALENDRIER_DATE_PARAM);
    const search = params.toString();
    navigate({ pathname: location.pathname, search: search ? `?${search}` : '' }, { replace: true });
  }, [location.pathname, location.search, navigate]);
  const [rows, setRows] = useState<CalendrierRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedRowId, setSelectedRowId] = useState<string | number | null>(null);
  // Current date, read by async refreshes to drop results of a day no longer displayed.
  const dateRef = useRef(date);

  // Loading flags are set while rendering, on the same dependency as the fetch effect below.
  const dateChanged = useDepsChanged([date]);
  if (dateChanged) {
    setLoading(true);
    setError(null);
  }

  useEffect(() => {
    const controller = new AbortController();

    // The selected date is a user-zone date: load the Paris days it may span (only `date` for a Paris user).
    void Promise.all(getParisDatesForUserDay(date).map((parisDate) => fetchCalendarByDate(parisDate, controller.signal)))
      .then((pages) => setRows(selectUserDayRows(pages, date)))
      .catch((err: unknown) => {
        if ((err as { code?: string })?.code === 'ERR_CANCELED') return;
        setError('Impossible de charger le calendrier.');
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [date]);

  useEffect(() => {
    dateRef.current = date;
  }, [date]);

  /**
   * Re-fetches the current day (without the loading state) and merges only the qualified flags
   * computed by the back into the existing rows, so an edit in progress on another row is kept.
   */
  const refreshQualifiedFlags = useCallback((): void => {
    const requestedDate = dateRef.current;
    void Promise.all(getParisDatesForUserDay(requestedDate).map((parisDate) => fetchCalendarByDate(parisDate)))
      .then((pages) => {
        if (dateRef.current !== requestedDate) return;
        const freshById = new Map(selectUserDayRows(pages, requestedDate).map((row) => [String(row.RECLEUNIK), row]));
        setRows((prev) => {
          let changed = false;
          const next = prev.map((row) => {
            const fresh = freshById.get(String(row.RECLEUNIK));
            if (!fresh || (fresh.DOM_QUALIFIE === row.DOM_QUALIFIE && fresh.EXT_QUALIFIE === row.EXT_QUALIFIE)) return row;
            changed = true;
            return { ...row, DOM_QUALIFIE: fresh.DOM_QUALIFIE, EXT_QUALIFIE: fresh.EXT_QUALIFIE };
          });
          return changed ? next : prev;
        });
      })
      .catch((err: unknown) => {
        if ((err as { code?: string })?.code === 'ERR_CANCELED') return;
        if (dateRef.current !== requestedDate) return;
        setError('Impossible de rafraîchir les clubs qualifiés.');
      });
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    window.sessionStorage.setItem(CALENDRIER_DATE_STORAGE_KEY, date);
  }, [date]);

  // Keep the selection on an existing row (first row by default), adjusted while rendering.
  const selectionDepsChanged = useDepsChanged([rows, selectedRowId]);
  if (selectionDepsChanged) {
    if (rows.length === 0) {
      if (selectedRowId !== null) setSelectedRowId(null);
    } else if (!rows.some((row) => String(row.RECLEUNIK) === String(selectedRowId ?? ''))
      && !Object.is(selectedRowId, rows[0].RECLEUNIK)) {
      setSelectedRowId(rows[0].RECLEUNIK);
    }
  }

  const selectedRow = useMemo(
    () => rows.find((row) => String(row.RECLEUNIK) === String(selectedRowId ?? '')) ?? null,
    [rows, selectedRowId],
  );

  return {
    date,
    setDate,
    rows,
    setRows,
    loading,
    error,
    setError,
    selectedRowId,
    setSelectedRowId,
    selectedRow,
    refreshQualifiedFlags,
  };
}
