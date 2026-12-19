import AddCircleOutlineRoundedIcon from '@mui/icons-material/AddCircleOutlineRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import AutorenewRoundedIcon from '@mui/icons-material/AutorenewRounded';
import NavigateBeforeRoundedIcon from '@mui/icons-material/NavigateBeforeRounded';
import NavigateNextRoundedIcon from '@mui/icons-material/NavigateNextRounded';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { useGridApiRef, type GridColDef, type GridRenderEditCellParams, type GridRowId } from '@mui/x-data-grid';
import { type Dispatch, type KeyboardEvent, type SetStateAction, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClubCell } from '../../components/ClubCell';
import { DateGridEditor } from '../../components/DateGridEditor';
import { EntitySearchBar } from '../../components/EntitySearchBar';
import { foldForSearch } from '../../lib/text';
import { addDaysIso, formatDateShort, INVALID_DATE_MESSAGE, todayIso, toIsoDate } from '../../components/dateUtils';
import { HeureGridEditorCell } from '../../components/HeureGridEditorCell';
import { MatchDataGrid } from '../../components/MatchDataGrid';
import { toErrorMessage } from '../../components/useEntityPage';
import { parseStrictHeure } from '../../components/heureUtils';
import {
  fetchCircByTourType,
} from './competitionApi';
import { buildEffectiveGroupNames, getDistinctNonEmptyGroupNames } from './tourWizardGroups';
import {
  buildAvailableClubRows,
  buildFilteredCircOptions,
  buildFilteredRencontreRows,
  buildLockedParticipantKeys,
  buildParticipantMapByClubId,
  buildParticipantMapBySource,
  buildRencontreGridRows,
  PENDING_RENCONTRE_ROW_ID,
  type PendingRencontreModel,
  type RencontresGridModelRow,
} from './tourWizardRencontresModel';
import { wizardGridBoxSx, wizardGridFillSx } from './tourWizardLayout';
import { formatUserHeure } from '../../components/heureTimeZone';
import { getUserRowDateTime, resolveUserDateEdit } from '../../components/userRowDateTime';
import {
  compareDateHeure,
  getParticipantIdentityKey,
  normalizeCircId,
} from './tourWizardRencontresUtils';
import { buildAdjacentSelectionState, getAdjacentSelectionValue } from './tourWizardSelection';
import { useProgrammedParticipantResolver } from './useProgrammedParticipantLabels';
import { TourParticipantGrid } from './TourParticipantGrid';
import type { CircOptionRow, TourMatchRow, TourParticipantRow } from './types';
import { MatchEtat } from '../../lib/matchStatus';
import { useDepsChanged } from '../../lib/useDepsChanged';

interface TourWizardStep6RencontresProps {
  tourId: number;
  competitionId: number;
  tourType: 'ligue' | 'eliminatoire';
  isAllerRetour: boolean;
  competitionSeason: string;
  tourStartDate: string;
  tourEndDate: string;
  tourDefaultHeure: string;
  nbMatch: number;
  nbGroupe: number;
  groupNames: string[];
  participants: TourParticipantRow[];
  rencontres: TourMatchRow[];
  onRencontresChange: Dispatch<SetStateAction<TourMatchRow[]>>;
  onError?: (message: string) => void;
}

interface TourWizardHeureEditCellProps {
  params: GridRenderEditCellParams<RencontresGridModelRow, unknown>;
  /** Records the date shift to apply with this hour (consumed by processRowUpdate); 0 = none. */
  onDayShift: (rowId: GridRowId, dayShift: number) => void;
}

function TourWizardHeureEditCell({ params, onDayShift }: TourWizardHeureEditCellProps) {
  return (
    <HeureGridEditorCell
      value={params.value}
      date={params.row.DATE}
      onCommit={async (edit) => {
        onDayShift(params.id, edit?.dayShift ?? 0);
        if (edit) {
          await params.api.setEditCellValue({ id: params.id, field: params.field, value: edit.parisTime });
        }
        params.api.stopCellEditMode({ id: params.id, field: params.field });
      }}
      onCancel={() => {
        params.api.stopCellEditMode({ id: params.id, field: params.field, ignoreModifications: true });
      }}
      width={52}
    />
  );
}

function isEditableRencontreRow(row: RencontresGridModelRow): boolean {
  const id = Number(row.RECLEUNIK ?? 0);
  if (!Number.isInteger(id) || id === 0) {
    return false;
  }

  const isPendingRow = id === PENDING_RENCONTRE_ROW_ID
    && !String(row.EXTERIEUR ?? '').trim()
    && !String(row.PAEXTSource ?? '').trim();
  return !isPendingRow;
}

export function TourWizardStep6Rencontres({
  tourId,
  competitionId,
  tourType,
  isAllerRetour,
  competitionSeason,
  tourStartDate,
  tourEndDate,
  tourDefaultHeure,
  nbMatch,
  nbGroupe,
  groupNames,
  participants,
  rencontres,
  onRencontresChange,
  onError,
}: TourWizardStep6RencontresProps) {
  const [circOptions, setCircOptions] = useState<CircOptionRow[]>([]);
  const [selectedCircId, setSelectedCircId] = useState<string>('');
  const [selectedGroup, setSelectedGroup] = useState<string>('');
  const [participantSelection, setParticipantSelection] = useState<GridRowId[]>([]);
  const [selectedParticipantId, setSelectedParticipantId] = useState<string>('');
  const programmedSources = useMemo(
    () => rencontres.flatMap((row) => [row.PADOMSource, row.PAEXTSource]),
    [rencontres],
  );
  const resolveProgrammedParticipantName = useProgrammedParticipantResolver(
    participants,
    competitionId,
    competitionSeason,
    programmedSources,
    onError,
  );
  const [selectedRencontre, setSelectedRencontre] = useState<GridRowId[]>([]);
  const rencontresApiRef = useGridApiRef();
  const lastAddedRencontreIdRef = useRef<number | null>(null);
  // Date shift validated with an hour edit (typed in another zone across midnight), applied by persistRencontreRowUpdate.
  const pendingHeureDayShiftRef = useRef<Map<number, number>>(new Map());
  const [pending, setPending] = useState<PendingRencontreModel | null>(null);
  const [loading, setLoading] = useState(false);
  const [retourConfirmOpen, setRetourConfirmOpen] = useState(false);
  const [pendingAutoSelectIndex, setPendingAutoSelectIndex] = useState<number | null>(null);
  const [participantsFocusRequest, setParticipantsFocusRequest] = useState(0);
  const participantsGridRef = useRef<HTMLDivElement | null>(null);
  const [participantFilter, setParticipantFilter] = useState('');

  const typeId = tourType === 'eliminatoire' ? 2 : 1;
  const normalizedNbGroupe = Math.max(1, Number(nbGroupe) || 1);
  const hasMultipleGroups = normalizedNbGroupe > 1;
  const normalizedNbMatch = Math.max(0, Number(nbMatch) || 0);
  const existingGroupNames = useMemo(() => getDistinctNonEmptyGroupNames(participants), [participants]);

  const effectiveGroupNames = useMemo(() => {
    if (!hasMultipleGroups) {
      return [] as string[];
    }

    return buildEffectiveGroupNames(normalizedNbGroupe, groupNames, existingGroupNames);
  }, [groupNames, existingGroupNames, hasMultipleGroups, normalizedNbGroupe]);

  // The state adjustments below run while rendering, in the order the former effects ran.
  const circDepsChanged = useDepsChanged([typeId, tourType, normalizedNbMatch, onError]);
  if (circDepsChanged) {
    setLoading(true);
  }

  useEffect(() => {
    let cancelled = false;

    void fetchCircByTourType(typeId)
      .then((circRows) => {
        if (cancelled) {
          return;
        }
        setCircOptions(buildFilteredCircOptions(circRows, tourType, normalizedNbMatch));
      })
      .catch((error) => {
        if (!cancelled) {
          onError?.(toErrorMessage(error));
          setCircOptions([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [typeId, tourType, normalizedNbMatch, onError]);

  const tourIdChanged = useDepsChanged([tourId]);
  if (tourIdChanged) {
    setSelectedParticipantId('');
    setParticipantSelection([]);
    setPending(null);
    setSelectedGroup('');
  }

  // Drop a group that no longer exists (or any group once there is a single one).
  if (selectedGroup && (!hasMultipleGroups || !effectiveGroupNames.includes(selectedGroup))) {
    setSelectedGroup('');
  }

  const groupSelectionState = useMemo(
    () => buildAdjacentSelectionState(effectiveGroupNames, selectedGroup),
    [effectiveGroupNames, selectedGroup],
  );

  const canSelectPreviousGroup = useMemo(() => {
    return hasMultipleGroups && groupSelectionState.canSelectPrevious;
  }, [groupSelectionState.canSelectPrevious, hasMultipleGroups]);

  const canSelectNextGroup = useMemo(() => {
    return hasMultipleGroups && groupSelectionState.canSelectNext;
  }, [groupSelectionState.canSelectNext, hasMultipleGroups]);

  const selectAdjacentGroup = (direction: -1 | 1) => {
    if (!hasMultipleGroups) {
      return;
    }

    const nextGroup = getAdjacentSelectionValue(effectiveGroupNames, selectedGroup, direction);
    if (!nextGroup) {
      return;
    }

    setSelectedGroup(nextGroup);
  };

  // A pending draft is tied to one circumstance; clear it when the selected circumstance changes.
  const selectedCircChanged = useDepsChanged([selectedCircId]);
  if (selectedCircChanged) {
    setSelectedParticipantId('');
    setParticipantSelection([]);
    setPending(null);
    setSelectedRencontre([]);
  }

  const availableCircOptions = useMemo(() => {
    const knownIds = new Set(circOptions.map((circ) => normalizeCircId(circ.IDCIRC)));
    const missingExistingOptions = rencontres
      .map((row) => normalizeCircId(row.IDCIRC))
      .filter((circId) => circId.length > 0 && !knownIds.has(circId))
      .filter((circId, index, values) => values.indexOf(circId) === index)
      .map((circId) => ({ IDCIRC: circId, CIRC: circId, TYPE_TOUR: typeId }));

    return [...circOptions, ...missingExistingOptions];
  }, [circOptions, rencontres, typeId]);

  if (selectedCircId && !availableCircOptions.some((circ) => normalizeCircId(circ.IDCIRC) === selectedCircId)) {
    setSelectedCircId('');
  }

  const circOptionIds = useMemo(
    () => availableCircOptions.map((circ) => normalizeCircId(circ.IDCIRC)).filter((value) => value.length > 0),
    [availableCircOptions],
  );

  const circSelectionState = useMemo(
    () => buildAdjacentSelectionState(circOptionIds, selectedCircId),
    [circOptionIds, selectedCircId],
  );

  const canSelectPreviousCirc = useMemo(() => {
    return circSelectionState.canSelectPrevious;
  }, [circSelectionState.canSelectPrevious]);

  const canSelectNextCirc = useMemo(() => {
    return circSelectionState.canSelectNext;
  }, [circSelectionState.canSelectNext]);

  const selectAdjacentCirc = (direction: -1 | 1) => {
    const targetCircId = getAdjacentSelectionValue(circOptionIds, selectedCircId, direction);
    if (!targetCircId) {
      return;
    }

    setSelectedCircId(targetCircId);
  };

  const participantById = useMemo(() => {
    return buildParticipantMapByClubId(participants);
  }, [participants]);

  const participantBySource = useMemo(() => {
    return buildParticipantMapBySource(participants);
  }, [participants]);

  const lockedParticipantKeys = useMemo(() => {
    return buildLockedParticipantKeys(rencontres, selectedCircId, normalizeCircId);
  }, [rencontres, selectedCircId]);

  // Same labels as the Participants step: potential clubs (or the actual qualified club) for programmed participants.
  const getParticipantLabel = useCallback(
    (row: TourParticipantRow) => resolveProgrammedParticipantName({ participant: row, mode: 'dynamic' }),
    [resolveProgrammedParticipantName],
  );

  const availableClubRows = useMemo(() => {
    const rows = buildAvailableClubRows(
      participants,
      lockedParticipantKeys,
      hasMultipleGroups,
      selectedGroup,
      pending?.domicileParticipantId ?? null,
      getParticipantIdentityKey,
    );

    return [...rows].sort((left, right) => getParticipantLabel(left).localeCompare(
      getParticipantLabel(right),
      'fr',
      { sensitivity: 'base' },
    ));
  }, [participants, lockedParticipantKeys, pending, hasMultipleGroups, selectedGroup, getParticipantLabel]);

  const visibleClubRows = useMemo(() => {
    const needle = foldForSearch(participantFilter.trim());
    if (!needle) {
      return availableClubRows;
    }

    return availableClubRows.filter((row) => foldForSearch(getParticipantLabel(row)).includes(needle));
  }, [availableClubRows, getParticipantLabel, participantFilter]);

  const selectedGroupChanged = useDepsChanged([selectedGroup]);
  if (selectedGroupChanged) {
    setSelectedParticipantId('');
    setParticipantSelection([]);
    setPending(null);
  }

  if (selectedParticipantId && !availableClubRows.some((row) => String(row.PACLEUNIK) === selectedParticipantId)) {
    setSelectedParticipantId('');
    setParticipantSelection([]);
  }

  // While filtering, keep the highlighted participant if still visible, otherwise highlight the first visible one.
  if (
    participantFilter.trim()
    && pendingAutoSelectIndex === null
    && !visibleClubRows.some((row) => String(row.PACLEUNIK) === selectedParticipantId)
  ) {
    const firstVisibleId = visibleClubRows.length > 0 ? String(visibleClubRows[0].PACLEUNIK) : '';
    if (firstVisibleId !== selectedParticipantId) {
      setSelectedParticipantId(firstVisibleId);
      setParticipantSelection(firstVisibleId ? [firstVisibleId] : []);
    }
  }

  // After a Space commit, select the participant now at the same index; focus is moved in the effect below.
  if (pendingAutoSelectIndex !== null) {
    setPendingAutoSelectIndex(null);
    if (visibleClubRows.length === 0) {
      setSelectedParticipantId('');
      setParticipantSelection([]);
    } else {
      const maxIndex = visibleClubRows.length - 1;
      const nextIndex = Math.min(Math.max(0, pendingAutoSelectIndex), maxIndex);
      const nextRow = visibleClubRows[nextIndex];
      const nextId = String(nextRow.PACLEUNIK);

      setSelectedParticipantId(nextId);
      setParticipantSelection([nextId]);
      setParticipantsFocusRequest((current) => current + 1);
    }
  }

  useEffect(() => {
    if (participantsFocusRequest === 0) {
      return;
    }

    const focusTarget = participantsGridRef.current?.querySelector('[role="grid"]') as HTMLElement | null;
    focusTarget?.focus({ preventScroll: true });
  }, [participantsFocusRequest]);

  const rencontreRows = useMemo(
    () => [...rencontres].sort(compareDateHeure),
    [rencontres],
  );

  // Without a selected circumstance, default to the first one already used by a rencontre.
  if (!selectedCircId && rencontreRows.length > 0) {
    const firstExistingCircId = rencontreRows
      .map((row) => normalizeCircId(row.IDCIRC))
      .find((circId) => circId.length > 0 && circOptionIds.includes(circId));

    if (firstExistingCircId) {
      setSelectedCircId(firstExistingCircId);
    }
  }

  const filteredRencontreRows = useMemo(() => {
    return buildFilteredRencontreRows(rencontreRows, selectedCircId, normalizeCircId);
  }, [rencontreRows, selectedCircId]);

  const canGenerateRetour = tourType !== 'ligue' && isAllerRetour;

  const gridRows = useMemo<RencontresGridModelRow[]>(() => {
    return buildRencontreGridRows(
      filteredRencontreRows,
      pending,
      participantById,
      participantBySource,
      resolveProgrammedParticipantName,
    );
  }, [filteredRencontreRows, pending, participantById, participantBySource, resolveProgrammedParticipantName]);

  // Les rencontres sont triees par date/heure : la derniere ajoutee n'est pas forcement la
  // derniere ligne, on la ramene donc dans le viewport apres chaque ajout.
  useEffect(() => {
    const addedId = lastAddedRencontreIdRef.current;
    if (addedId === null) {
      return;
    }

    lastAddedRencontreIdRef.current = null;

    const api = rencontresApiRef.current;
    if (!api) {
      return;
    }

    const rowIndex = api.getSortedRowIds().findIndex((rowId) => Number(rowId) === addedId);
    if (rowIndex < 0) {
      return;
    }

    const pageSize = api.state.pagination.paginationModel.pageSize;
    if (pageSize > 0) {
      api.setPage(Math.floor(rowIndex / pageSize));
    }
    api.scrollToIndexes({ rowIndex });
  }, [gridRows, rencontresApiRef]);

  const columns = useMemo<GridColDef<RencontresGridModelRow>[]>(
    () => [
      {
        field: 'DATE',
        headerName: 'Date',
        width: 96,
        minWidth: 96,
        maxWidth: 96,
        editable: true,
        // Displayed, sorted and edited as the user-zone date; written back as the Paris DATE (+ HEURE on a DST offset change).
        valueGetter: (_value, row) => getUserRowDateTime(row).date,
        valueSetter: (value, row) => {
          const userDate = toIsoDate(value);
          if (!userDate) return { ...row, DATE: String(value ?? '') };
          const parisEdit = resolveUserDateEdit({ date: row.DATE, time: row.HEURE }, userDate);
          return parisEdit.timeChanged
            ? { ...row, DATE: parisEdit.date, HEURE: parisEdit.time }
            : { ...row, DATE: parisEdit.date };
        },
        valueFormatter: (value) => formatDateShort(value),
        renderEditCell: (params: GridRenderEditCellParams<RencontresGridModelRow, unknown>) => (
          <DateGridEditor
            value={String(params.value ?? '')}
            onChange={(nextValue) => {
              void params.api.setEditCellValue({ id: params.id, field: params.field, value: nextValue });
            }}
            onCommit={async (nextValue) => {
              await params.api.setEditCellValue({ id: params.id, field: params.field, value: nextValue });
              params.api.stopCellEditMode({ id: params.id, field: params.field });
            }}
            onCancel={() => {
              params.api.stopCellEditMode({ id: params.id, field: params.field, ignoreModifications: true });
            }}
          />
        ),
      },
      {
        field: 'HEURE',
        headerName: 'Heure',
        width: 74,
        minWidth: 74,
        maxWidth: 74,
        editable: true,
        valueFormatter: (value, row) => formatUserHeure({ date: row.DATE, time: value }).label,
        // Sorted as displayed (user-zone hour); the cell value stays the Paris hour for the editor.
        sortComparator: (_v1, _v2, cellParams1, cellParams2) => getUserRowDateTime(cellParams1.api.getRow(cellParams1.id))
          .time.localeCompare(getUserRowDateTime(cellParams2.api.getRow(cellParams2.id)).time),
        renderEditCell: (params: GridRenderEditCellParams<RencontresGridModelRow, unknown>) => (
          <TourWizardHeureEditCell
            params={params}
            onDayShift={(rowId, dayShift) => {
              pendingHeureDayShiftRef.current.set(Number(rowId), dayShift);
            }}
          />
        ),
      },
      {
        field: 'DOMICILE_NOM',
        headerName: 'Domicile',
        flex: 1,
        minWidth: 120,
        renderCell: (params) => {
          const source = String(params.row.PADOMSource ?? '').trim();
          const clubId = String(params.row.DOMICILE ?? '').trim();
          return (
            <ClubCell
              clubId={clubId}
              clubName={String(params.value ?? '')}
              alignRight
              italic={source.length > 0 && clubId.length === 0}
              bold={Number(params.row.DOM_QUALIFIE ?? 0) === 1}
            />
          );
        },
      },
      {
        field: 'EXTERIEUR_NOM',
        headerName: 'Extérieur',
        flex: 1,
        minWidth: 120,
        renderCell: (params) => {
          const source = String(params.row.PAEXTSource ?? '').trim();
          const clubId = String(params.row.EXTERIEUR ?? '').trim();
          return (
            <ClubCell
              clubId={clubId}
              clubName={String(params.value ?? '')}
              italic={source.length > 0 && clubId.length === 0}
              bold={Number(params.row.EXT_QUALIFIE ?? 0) === 1}
            />
          );
        },
      },
    ],
    [],
  );

  const getNextLocalRencontreId = (): number => Math.min(PENDING_RENCONTRE_ROW_ID, ...rencontres.map((row) => Number(row.RECLEUNIK) || 0)) - 1;

  const persistRencontreRowUpdate = (
    newRow: RencontresGridModelRow,
    oldRow: RencontresGridModelRow,
  ): RencontresGridModelRow => {
    const id = Number(newRow.RECLEUNIK ?? 0);
    const heureDayShift = pendingHeureDayShiftRef.current.get(id) ?? 0;
    pendingHeureDayShiftRef.current.delete(id);
    if (!Number.isInteger(id) || id === 0) {
      return oldRow;
    }

    const nextDate = heureDayShift !== 0 ? addDaysIso(toIsoDate(newRow.DATE), heureDayShift) : toIsoDate(newRow.DATE);
    const rawHeure = String(newRow.HEURE ?? '').trim();
    const nextHeure = rawHeure ? parseStrictHeure(rawHeure) : null;

    if (!nextDate) {
      throw new Error(`${INVALID_DATE_MESSAGE}.`);
    }
    if (rawHeure && !nextHeure) {
      throw new Error('Heure invalide. Format attendu: HHhMM.');
    }

    const prevDate = oldRow.DATE;
    const prevHeure = parseStrictHeure(oldRow.HEURE) || null;
    const updatedRow: RencontresGridModelRow = { ...newRow, DATE: nextDate, HEURE: nextHeure };

    if (nextDate === prevDate && nextHeure === prevHeure) {
      return updatedRow;
    }

    onRencontresChange((prev) =>
      prev.map((row) =>
        Number(row.RECLEUNIK) === id
          ? { ...row, DATE: nextDate, HEURE: nextHeure }
          : row,
      ),
    );
    return updatedRow;
  };

  const onRencontreRowUpdateError = (error: unknown) => {
    onError?.(toErrorMessage(error));
  };

  const commitSelectedClub = (explicitParticipantId?: string) => {
    if (hasMultipleGroups && !selectedGroup) {
      onError?.('Sélectionnez un groupe.');
      return;
    }

    const participantId = String(explicitParticipantId ?? selectedParticipantId ?? '').trim();
    if (!participantId) {
      onError?.('Sélectionnez un participant.');
      return;
    }

    const participant = availableClubRows.find((row) => String(row.PACLEUNIK) === participantId);
    if (!participant) {
      onError?.('Participant introuvable.');
      return;
    }

    const clubId = String(participant.IDCLUB ?? '').trim();
    const paSource = String(participant.PASource ?? '').trim();
    const participantLabel = resolveProgrammedParticipantName({ participant, mode: 'stable' });

    if (!pending) {
      const lastMatch = filteredRencontreRows.length > 0
        ? filteredRencontreRows[filteredRencontreRows.length - 1]
        : undefined;
      const startDate = lastMatch?.DATE || toIsoDate(tourStartDate) || todayIso();
      const startHeure = parseStrictHeure(lastMatch?.HEURE ?? '') || parseStrictHeure(tourDefaultHeure) || null;
      setPending({
        date: startDate,
        heure: startHeure,
        domicileParticipantId: participantId,
        domicile: clubId,
        domicileSource: paSource,
        domicileLabel: participantLabel,
      });
      setSelectedParticipantId('');
      setParticipantSelection([]);
      return;
    }

    const sameIdentity = participantId === pending.domicileParticipantId
      || (clubId && clubId === pending.domicile)
      || (paSource && paSource === pending.domicileSource);
    if (sameIdentity) {
      onError?.('Le participant extérieur doit être différent du domicile.');
      return;
    }

    if (!pending.domicile && !pending.domicileSource) {
      onError?.('Participant domicile invalide.');
      return;
    }

    if (!clubId && !paSource) {
      onError?.('Participant extérieur invalide.');
      return;
    }

    const hasResolvedSides = Boolean(pending.domicile) && Boolean(clubId);

    const nextMatch: TourMatchRow = {
      RECLEUNIK: getNextLocalRencontreId(),
      DATE: pending.date,
      HEURE: pending.heure,
      DOMICILE: pending.domicile,
      EXTERIEUR: clubId,
      BUTDOM: 0,
      BUTEXT: 0,
      TABDOM: 0,
      TABEXT: 0,
      ETAT: hasResolvedSides ? 1 : 5,
      TUCLEUNIK: tourId,
      SAISON: String(competitionSeason ?? '').trim(),
      READMIN: 0,
      COMMENT: '',
      IDCIRC: selectedCircId || null,
      PADOMSource: pending.domicileSource,
      PAEXTSource: paSource,
    };

    onRencontresChange((prev) => [...prev, nextMatch]);
    setPending(null);
    setSelectedParticipantId('');
    setParticipantSelection([]);
    lastAddedRencontreIdRef.current = nextMatch.RECLEUNIK;
    setSelectedRencontre([nextMatch.RECLEUNIK]);
  };

  const removeSelectedRencontre = () => {
    const selectedIds = selectedRencontre
      .map((value) => Number(value))
      .filter((id) => Number.isInteger(id) && id !== 0);

    // Les rencontres ajoutees dans l'assistant ont un RECLEUNIK local negatif : on ne peut pas
    // filtrer sur id > 0, seule la presence dans les rencontres permet de distinguer une vraie
    // ligne de la ligne brouillon (PENDING_RENCONTRE_ROW_ID) affichee pendant la saisie.
    const existingIds = new Set(rencontres.map((row) => Number(row.RECLEUNIK)));
    const removedIds = new Set(selectedIds.filter((id) => existingIds.has(id)));
    const hasPendingRow = Boolean(pending) && selectedIds.some((id) => !existingIds.has(id));

    if (removedIds.size === 0 && !hasPendingRow) {
      onError?.('Sélectionnez au moins une rencontre à supprimer.');
      return;
    }

    if (removedIds.size > 0) {
      // Immediate local update so both clubs become selectable again without waiting.
      onRencontresChange((prev) => prev.filter((row) => !removedIds.has(Number(row.RECLEUNIK))));
    }

    setPending(null);
    setSelectedParticipantId('');
    setParticipantSelection([]);
    setSelectedRencontre([]);
  };

  const generateRetourMatches = () => {
    if (!canGenerateRetour) {
      return;
    }

    const endDate = toIsoDate(tourEndDate);
    if (!endDate) {
      onError?.('La date de fin du tour est requise pour créer les matches retour.');
      return;
    }

    const allerRows = rencontreRows.filter((row) => {
      const id = Number(row.RECLEUNIK ?? 0);
      return Number.isInteger(id) && id > 0 && normalizeCircId(row.IDCIRC) !== 'E02';
    });

    if (allerRows.length === 0) {
      onError?.('Aucun match aller saisi a dupliquer.');
      return;
    }

    const buildIdentityKey = (
      domicile: string,
      exterieur: string,
      domSource: string,
      extSource: string,
    ): string => [domicile, exterieur, domSource, extSource].map((part) => part.trim()).join('|');

    const existingRetourKeys = new Set(
      rencontreRows
        .filter((row) => normalizeCircId(row.IDCIRC) === 'E02')
        .map((row) => buildIdentityKey(
          String(row.DOMICILE ?? ''),
          String(row.EXTERIEUR ?? ''),
          String(row.PADOMSource ?? ''),
          String(row.PAEXTSource ?? ''),
        )),
    );

    const createdKeys = new Set<string>();
    const payloads: TourMatchRow[] = [];

    allerRows.forEach((aller) => {
      const nextDomicile = String(aller.EXTERIEUR ?? '').trim();
      const nextExterieur = String(aller.DOMICILE ?? '').trim();
      const nextDomSource = String(aller.PAEXTSource ?? '').trim();
      const nextExtSource = String(aller.PADOMSource ?? '').trim();

      if (!nextDomicile && !nextDomSource) {
        return;
      }
      if (!nextExterieur && !nextExtSource) {
        return;
      }

      const key = buildIdentityKey(nextDomicile, nextExterieur, nextDomSource, nextExtSource);
      if (existingRetourKeys.has(key) || createdKeys.has(key)) {
        return;
      }

      createdKeys.add(key);
      payloads.push({
        RECLEUNIK: getNextLocalRencontreId() - payloads.length,
        DATE: endDate,
        HEURE: null,
        DOMICILE: nextDomicile,
        EXTERIEUR: nextExterieur,
        BUTDOM: 0,
        BUTEXT: 0,
        TABDOM: 0,
        TABEXT: 0,
        ETAT: Number(aller.ETAT) === MatchEtat.EnAttente ? MatchEtat.EnAttente : MatchEtat.Programmee,
        TUCLEUNIK: tourId,
        SAISON: String(competitionSeason ?? '').trim(),
        READMIN: 0,
        COMMENT: '',
        IDCIRC: 'E02',
        PADOMSource: nextDomSource,
        PAEXTSource: nextExtSource,
      });
    });

    if (payloads.length === 0) {
      onError?.('Aucun match retour à créer (déjà présents ou données invalides).');
      return;
    }

    const lastCreated = payloads[payloads.length - 1];
    // Les matches retour portent la circonstance E02 : ils ne sont mis en vue que si la grille
    // affiche deja cette circonstance.
    const isLastCreatedVisible = normalizeCircId(lastCreated.IDCIRC) === normalizeCircId(selectedCircId);

    onRencontresChange((prev) => [...prev, ...payloads]);
    setPending(null);
    setSelectedParticipantId('');
    setParticipantSelection([]);

    if (isLastCreatedVisible) {
      lastAddedRencontreIdRef.current = lastCreated.RECLEUNIK;
      setSelectedRencontre([lastCreated.RECLEUNIK]);
      return;
    }

    setSelectedRencontre([]);
  };

  const onClubGridKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.code !== 'Space' && event.key !== ' ') {
      return;
    }

    event.preventDefault();
    if (loading || (hasMultipleGroups && !selectedGroup)) {
      return;
    }

    if (selectedParticipantId) {
      const currentIndex = visibleClubRows.findIndex((row) => String(row.PACLEUNIK) === selectedParticipantId);
      if (currentIndex >= 0) {
        setPendingAutoSelectIndex(currentIndex);
      }
    }

    commitSelectedClub();
  };

  const highlightParticipant = (participantId: string) => {
    setSelectedParticipantId(participantId);
    setParticipantSelection(participantId ? [participantId] : []);
    // Best effort: the grid is virtualized and paginated, so only a rendered row can be scrolled to.
    window.requestAnimationFrame(() => {
      participantsGridRef.current
        ?.querySelector(`.MuiDataGrid-row[data-id="${CSS.escape(participantId)}"]`)
        ?.scrollIntoView({ block: 'nearest' });
    });
  };

  // Space keeps typing a space here (club names contain spaces); Enter validates the highlighted participant.
  const onParticipantFilterKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (visibleClubRows.length === 0) {
        return;
      }

      const currentIndex = visibleClubRows.findIndex((row) => String(row.PACLEUNIK) === selectedParticipantId);
      const nextIndex = currentIndex < 0
        ? 0
        : Math.min(Math.max(0, currentIndex + (event.key === 'ArrowDown' ? 1 : -1)), visibleClubRows.length - 1);
      highlightParticipant(String(visibleClubRows[nextIndex].PACLEUNIK));
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      if (loading || (hasMultipleGroups && !selectedGroup) || !selectedParticipantId) {
        return;
      }

      commitSelectedClub();
      setParticipantFilter('');
      return;
    }

    if (event.key === 'Escape' && participantFilter) {
      event.preventDefault();
      event.stopPropagation();
      setParticipantFilter('');
    }
  };

  return (
    <Stack spacing={1.5} sx={wizardGridFillSx}>
      <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>Rencontres</Typography>

      <Stack direction={{ xs: 'column', lg: 'row' }} spacing={1.25}>
        {hasMultipleGroups ? (
          <Stack direction="row" spacing={1} sx={{ width: { xs: '100%', lg: 320 }, alignItems: 'center' }}>
            <FormControl size="small" sx={{ flex: 1, minWidth: 0 }}>
              <InputLabel id="groupe-select-label">Nom du Groupe</InputLabel>
              <Select
                labelId="groupe-select-label"
                label="Nom du Groupe"
                value={selectedGroup}
                onChange={(event) => setSelectedGroup(String(event.target.value ?? ''))}
              >
                <MenuItem value="">(Aucun)</MenuItem>
                {effectiveGroupNames.map((groupName) => (
                  <MenuItem key={groupName} value={groupName}>{groupName}</MenuItem>
                ))}
              </Select>
            </FormControl>

            <Tooltip title="Groupe précédent">
              <span>
                <IconButton
                  size="small"
                  sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, flexShrink: 0 }}
                  onClick={() => selectAdjacentGroup(-1)}
                  disabled={loading || !canSelectPreviousGroup}
                  aria-label="Sélectionner le groupe précédent"
                >
                  <NavigateBeforeRoundedIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>

            <Tooltip title="Groupe suivant">
              <span>
                <IconButton
                  size="small"
                  sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, flexShrink: 0 }}
                  onClick={() => selectAdjacentGroup(1)}
                  disabled={loading || !canSelectNextGroup}
                  aria-label="Sélectionner le groupe suivant"
                >
                  <NavigateNextRoundedIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          </Stack>
        ) : null}

        <Stack direction="row" spacing={1} sx={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
          <FormControl size="small" sx={{ flex: 1, minWidth: 0 }}>
            <InputLabel id="circ-select-label">Nom de la Manche</InputLabel>
            <Select
              labelId="circ-select-label"
              label="Nom de la Manche"
              value={selectedCircId}
              onChange={(event) => setSelectedCircId(String(event.target.value ?? ''))}
            >
              <MenuItem value="">(Aucune)</MenuItem>
              {availableCircOptions.map((circ) => (
                <MenuItem key={circ.IDCIRC} value={circ.IDCIRC}>{circ.CIRC}</MenuItem>
              ))}
            </Select>
          </FormControl>

          <Tooltip title="Manche précédente">
            <span>
              <IconButton
                size="small"
                sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, flexShrink: 0 }}
                onClick={() => selectAdjacentCirc(-1)}
                disabled={loading || !canSelectPreviousCirc}
                aria-label="Sélectionner la manche précédente"
              >
                <NavigateBeforeRoundedIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>

          <Tooltip title="Manche suivante">
            <span>
              <IconButton
                size="small"
                sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, flexShrink: 0 }}
                onClick={() => selectAdjacentCirc(1)}
                disabled={loading || !canSelectNextCirc}
                aria-label="Sélectionner la manche suivante"
              >
                <NavigateNextRoundedIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>

          {canGenerateRetour ? (
            <Tooltip title="Créer les matches retour depuis les matches aller">
              <span>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<AutorenewRoundedIcon />}
                  sx={{ minWidth: 0, px: 1.1, whiteSpace: 'nowrap', flexShrink: 0 }}
                  onClick={() => setRetourConfirmOpen(true)}
                  disabled={loading}
                >
                  Retours
                </Button>
              </span>
            </Tooltip>
          ) : null}
        </Stack>
      </Stack>

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.25} sx={{ flex: 1, minHeight: 0 }}>
        <Box sx={{ width: { xs: '100%', md: 300 }, minWidth: 0, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <Typography variant="body2" sx={{ mb: 0.75, fontWeight: 600 }}>
            Participants
          </Typography>
          <EntitySearchBar
            label="Filtrer les participants"
            value={participantFilter}
            onChange={setParticipantFilter}
            onKeyDown={onParticipantFilterKeyDown}
            sx={{ minWidth: 0, mb: 0.75 }}
          />
          <Box
            ref={participantsGridRef}
            sx={wizardGridBoxSx}
            onKeyDownCapture={onClubGridKeyDown}
          >
            <TourParticipantGrid
              rows={visibleClubRows}
              loading={loading}
              selection={participantSelection}
              onSelectionChange={(sel) => {
                const id = sel.length > 0 ? String(sel[0]) : '';
                setParticipantSelection(id ? [id] : []);
                setSelectedParticipantId(id);
              }}
              getLabel={getParticipantLabel}
              onRowDoubleClick={(rowId) => {
                const id = String(rowId ?? '').trim();
                if (!id || loading || (hasMultipleGroups && !selectedGroup)) return;
                setSelectedParticipantId(id);
                setParticipantSelection([id]);
                commitSelectedClub(id);
              }}
            />
          </Box>
        </Box>

        <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <Stack direction="row" spacing={0.75} sx={{ mb: 0.75 }}>
            <Tooltip title="Ajouter">
              <Button
                size="small"
                variant="outlined"
                startIcon={<AddCircleOutlineRoundedIcon />}
                sx={{ minWidth: 0, px: 1.1 }}
                onClick={() => commitSelectedClub()}
                disabled={loading || (hasMultipleGroups && !selectedGroup)}
              >
                Ajouter
              </Button>
            </Tooltip>
            <Tooltip title="Supprimer">
              <Button
                size="small"
                color="error"
                variant="outlined"
                startIcon={<DeleteOutlineRoundedIcon />}
                sx={{ minWidth: 0, px: 1.1 }}
                onClick={removeSelectedRencontre}
                disabled={loading}
              >
                Supprimer
              </Button>
            </Tooltip>
          </Stack>

          <Box sx={wizardGridBoxSx}>
            <MatchDataGrid<RencontresGridModelRow>
              rows={gridRows}
              columns={columns}
              loading={loading}
              getRowId={(row) => row.RECLEUNIK}
              rowSelectionModel={{ type: 'include', ids: new Set(selectedRencontre) }}
              onRowSelectionModelChange={(model) => {
                setSelectedRencontre(Array.from(model.ids));
              }}
              onCellClick={(params) => {
                const field = String(params.field ?? '');
                if (field !== 'DATE' && field !== 'HEURE') {
                  return;
                }

                if (!isEditableRencontreRow(params.row)) {
                  return;
                }

                if (params.cellMode === 'edit') {
                  return;
                }

                params.api.startCellEditMode({ id: params.id, field: params.field });
              }}
              apiRef={rencontresApiRef}
              checkboxSelection
              disableRowSelectionExcludeModel
              sx={{
                '& .MuiDataGrid-columnHeaderCheckbox': { display: 'none' },
                '& .MuiDataGrid-cellCheckbox': { display: 'none' },
              }}
              density="compact"
              editMode="cell"
              processRowUpdate={persistRencontreRowUpdate}
              onProcessRowUpdateError={onRencontreRowUpdateError}
              isCellEditable={(params) => isEditableRencontreRow(params.row)
                && (params.field === 'DATE' || params.field === 'HEURE')}
            />
          </Box>
        </Box>
      </Stack>

      <Dialog
        open={retourConfirmOpen}
        onClose={() => {
          setRetourConfirmOpen(false);
        }}
      >
        <DialogTitle>Générer les matches retour</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Confirmez-vous la création automatique des matches retour à partir des matches aller déjà saisis ?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRetourConfirmOpen(false)} color="inherit">Annuler</Button>
          <Button
            variant="contained"
            onClick={() => {
              setRetourConfirmOpen(false);
              generateRetourMatches();
            }}
            disabled={loading}
          >
            Confirmer
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
