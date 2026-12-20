import AddCircleOutlineRoundedIcon from '@mui/icons-material/AddCircleOutlineRounded';
import ArrowDownwardRoundedIcon from '@mui/icons-material/ArrowDownwardRounded';
import ArrowUpwardRoundedIcon from '@mui/icons-material/ArrowUpwardRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  Stack,
  Tab,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import type { GridColDef, GridRowId } from '@mui/x-data-grid';
import { useMediaQuery, useTheme } from '@mui/material';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppFeedbackSnackbar } from '../../components/AppFeedbackSnackbar';
import type { FeedbackMessage } from '../../components/AppFeedbackSnackbar';
import { DateGridEditor } from '../../components/DateGridEditor';
import { EntityDataGrid } from '../../components/EntityDataGrid';
import { MatchDataGrid } from '../../components/MatchDataGrid';
import { FillHeightBox } from '../../components/FillHeightBox';
import { buildMatchGridColumns } from '../../components/matchGridColumns';
import { formatDateShort } from '../../components/dateUtils';
import { compareUserRowDateTime, getUserRowDateTime } from '../../components/userRowDateTime';
import { useDepsChanged } from '../../lib/useDepsChanged';
import { emitTabOpen } from '../../lib/useTabMetaEvents';
import { TabSaveSettleContext, useTabFormPaneBridge } from '../../lib/useTabFormPaneBridge';
import { toErrorMessage } from '../../components/useEntityPage';
import { CompetitionFormDialog } from './CompetitionFormDialog';
import { TourWizardDialog } from './TourWizardDialog';
import {
  canDeleteCompetitionTour,
  deleteCompetitionTour,
  fetchCircByTourType,
  fetchCompetitionById,
  fetchTourParticipants,
  fetchTourRencontres,
  fetchCompetitionTours,
  fetchCompetitionWizardData,
  moveCompetitionTour,
  updateCompetition,
} from './competitionApi';
import type { CompetitionRow, CompetitionTourRow, EpreuveOption, SaisonOption } from './types';
import type { CalendrierRow } from '../calendrier/types';
import { useCalendrierRowEditing } from '../calendrier/useCalendrierRowEditing';
import { TourClassementCard, type TourClassementCardHandle } from '../calendrier/TourClassementCard';
import { TourQualifiesCard } from '../calendrier/TourQualifiesCard';
import type { ClassementGroupMatch } from '../calendrier/tourClassementUtils';
import { EpreuvePalmaresGrid } from '../epreuve/EpreuvePalmaresGrid';
import { CompetitionTableauView } from './tableau/CompetitionTableauView';
import { useProgrammedParticipantResolver } from './useProgrammedParticipantLabels';
import { normalizeCircId } from './tourWizardRencontresUtils';
import { canEditScore, rowStatusClass } from '../../lib/matchStatus';

interface CompetitionTabFormPaneProps {
  tabPath: string;
  competitionId: string;
  active: boolean;
}

type CompetitionTabKey = 'info' | 'deroules' | 'tableau' | 'palmares';
function resolveCompetitionLabel(row: CompetitionRow, fallback: string): string {
  const nom = String(row.NOM ?? '').trim();
  const saison = String(row.SAISON_LABEL ?? '').trim() || String(row.SAISON ?? '').trim();
  return [nom, saison].filter((part) => part.length > 0).join(' ') || fallback;
}

export function CompetitionTabFormPane({ tabPath, competitionId, active }: CompetitionTabFormPaneProps) {
  const { setDirty, setLabel, saveRequestCount, notifySaveDone, settleSave } = useTabFormPaneBridge({ tabPath });
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const [loading, setLoading] = useState(true);
  const [toursLoading, setToursLoading] = useState(true);
  const [row, setRow] = useState<CompetitionRow | undefined>(undefined);
  const [tourRows, setTourRows] = useState<CompetitionTourRow[]>([]);
  const [tourSelection, setTourSelection] = useState<GridRowId[]>([]);
  const [tourDeleteConfirmOpen, setTourDeleteConfirmOpen] = useState(false);
  const [tourDeleteSaving, setTourDeleteSaving] = useState(false);
  const [tourMoveSaving, setTourMoveSaving] = useState(false);
  const [tableauReloadKey, setTableauReloadKey] = useState(0);
  const [tourModalOpen, setTourModalOpen] = useState(false);
  const [tourModalMode, setTourModalMode] = useState<'create' | 'edit'>('create');
  const [tourModalEditingId, setTourModalEditingId] = useState<number | undefined>(undefined);
  const [epreuveOptions, setEpreuveOptions] = useState<EpreuveOption[]>([]);
  const [saisonOptions, setSaisonOptions] = useState<SaisonOption[]>([]);
  const [activeTab, setActiveTab] = useState<CompetitionTabKey>('info');
  const [hasOpenedPalmaresTab, setHasOpenedPalmaresTab] = useState(false);
  const [hasOpenedTableauTab, setHasOpenedTableauTab] = useState(false);
  const [tourMatchRows, setTourMatchRows] = useState<CalendrierRow[]>([]);
  const [tourMatchesLoading, setTourMatchesLoading] = useState(false);
  const [selectedMatchId, setSelectedMatchId] = useState<string | number | null>(null);
  const [tourParticipants, setTourParticipants] = useState<import('./types').TourParticipantRow[]>([]);
  const [infoDirty, setInfoDirty] = useState(false);
  const [snackbar, setSnackbar] = useState<FeedbackMessage | null>(null);
  const handleProgrammedResolveError = useCallback((message: string) => {
    setSnackbar({ severity: 'error', message });
  }, []);
  const programmedSources = useMemo(
    () => tourMatchRows.flatMap((rowItem) => [rowItem.PADOMSource, rowItem.PAEXTSource]),
    [tourMatchRows],
  );
  const resolveProgrammedParticipantName = useProgrammedParticipantResolver(
    tourParticipants,
    Number(row?.COCLEUNIK ?? competitionId ?? 0),
    String(row?.SAISON ?? ''),
    programmedSources,
    handleProgrammedResolveError,
  );

  const tourColumns: GridColDef<CompetitionTourRow>[] = [
    {
      field: 'TOUR',
      headerName: 'Tour',
      minWidth: 220,
      flex: 1,
    },
    {
      field: 'TYPE',
      headerName: 'Type',
      width: 110,
      minWidth: 110,
      maxWidth: 110,
    },
  ];

  const reloadRow = useCallback(async () => {
    setLoading(true);
    try {
      const [data, wizardData] = await Promise.all([
        fetchCompetitionById(competitionId),
        fetchCompetitionWizardData(),
      ]);
      setRow(data);
      setEpreuveOptions(wizardData.epreuves);
      setSaisonOptions(wizardData.saisons);
      const label = resolveCompetitionLabel(data, String(competitionId));
      setLabel(label);
      setDirty(false);
      return true;
    } catch (error) {
      setSnackbar({ severity: 'error', message: toErrorMessage(error) });
      return false;
    } finally {
      setLoading(false);
    }
  }, [competitionId, setDirty, setLabel]);

  const reloadTours = useCallback(async () => {
    setToursLoading(true);
    try {
      const rows = await fetchCompetitionTours(competitionId);
      setTourRows(rows);
      setTourSelection((current) => {
        const selected = String(current[0] ?? '');
        if (selected && rows.some((tour) => String(tour.TUCLEUNIK) === selected)) {
          return [current[0]];
        }
        if (rows.length > 0) {
          return [rows[0].TUCLEUNIK];
        }
        return [];
      });
      return true;
    } catch (error) {
      setSnackbar({ severity: 'error', message: toErrorMessage(error) });
      return false;
    } finally {
      setToursLoading(false);
    }
  }, [competitionId]);

  useEffect(() => {
    let disposed = false;

    const loadData = async () => {
      if (disposed) return;
      await Promise.all([reloadRow(), reloadTours()]);
    };

    void loadData();

    return () => {
      disposed = true;
      setDirty(false);
    };
  }, [reloadRow, reloadTours, setDirty]);

  const selectedTourId = Number(tourSelection[0] ?? 0);
  const selectedTourRow = tourRows.find((tour) => Number(tour.TUCLEUNIK) === selectedTourId);
  const selectedTourIndex = selectedTourRow
    ? tourRows.findIndex((tour) => Number(tour.TUCLEUNIK) === Number(selectedTourRow.TUCLEUNIK))
    : -1;
  const canMoveUp = selectedTourIndex > 0 && !tourMoveSaving && !toursLoading;
  const canMoveDown = selectedTourIndex >= 0 && selectedTourIndex < tourRows.length - 1 && !tourMoveSaving && !toursLoading;

  const TOUR_ROW_HEIGHT = 45;
  const TOUR_GRID_HEADER_HEIGHT = 36;
  const TOUR_GRID_FOOTER_HEIGHT = 52;
  const TOUR_GRID_MIN_HEIGHT = TOUR_GRID_HEADER_HEIGHT + TOUR_ROW_HEIGHT + TOUR_GRID_FOOTER_HEIGHT;
  const TOUR_GRID_MAX_HEIGHT = 280;
  const tourGridHeight = Math.min(
    TOUR_GRID_MAX_HEIGHT,
    Math.max(
      TOUR_GRID_MIN_HEIGHT,
      TOUR_GRID_HEADER_HEIGHT + Math.max(tourRows.length, 1) * TOUR_ROW_HEIGHT + TOUR_GRID_FOOTER_HEIGHT,
    ),
  );

  const orderedMatchRows = useMemo(() => {
    const participantById = new Map<string, import('./types').TourParticipantRow>();
    const participantBySource = new Map<string, import('./types').TourParticipantRow>();
    tourParticipants.forEach((participant) => {
      const clubId = String(participant.IDCLUB ?? '').trim();
      const source = String(participant.PASource ?? '').trim();
      if (clubId) {
        participantById.set(clubId, participant);
      }
      if (source) {
        participantBySource.set(source, participant);
      }
    });

    const resolvedRows = tourMatchRows.map((rowItem) => {
      const domId = String(rowItem.DOMICILE ?? '').trim();
      const extId = String(rowItem.EXTERIEUR ?? '').trim();
      const domSource = String(rowItem.PADOMSource ?? '').trim();
      const extSource = String(rowItem.PAEXTSource ?? '').trim();
      return {
        ...rowItem,
        DOMICILE_NOM: resolveProgrammedParticipantName({
          participant: domId ? participantById.get(domId) : (domSource ? participantBySource.get(domSource) : undefined),
          source: domSource,
          fallbackClubName: rowItem.DOMICILE_NOM,
          mode: 'dynamic',
        }),
        EXTERIEUR_NOM: resolveProgrammedParticipantName({
          participant: extId ? participantById.get(extId) : (extSource ? participantBySource.get(extSource) : undefined),
          source: extSource,
          fallbackClubName: rowItem.EXTERIEUR_NOM,
          mode: 'dynamic',
        }),
      };
    });

    // Sorted as displayed: user-zone date then hour.
    return resolvedRows.sort((a, b) => {
      const dateTimeCmp = compareUserRowDateTime(a, b);
      if (dateTimeCmp !== 0) return dateTimeCmp;
      return Number(a.RECLEUNIK) - Number(b.RECLEUNIK);
    });
  }, [resolveProgrammedParticipantName, tourMatchRows, tourParticipants]);

  // Synchronous part of the tour matches reload (reset or loading flag), applied while rendering
  // on the same dependencies as the reload effect below, which only runs the requests.
  const selectedTourMatchesChanged = useDepsChanged([selectedTourRow, row]);
  if (selectedTourMatchesChanged) {
    if (!selectedTourRow) {
      setTourMatchRows([]);
      setTourParticipants([]);
      setSelectedMatchId(null);
    } else {
      setTourMatchesLoading(true);
    }
  }

  const reloadSelectedTourMatches = useCallback(() => {
    if (!selectedTourRow) return;

    void Promise.all([
      fetchTourRencontres(selectedTourRow.TUCLEUNIK),
      fetchTourParticipants(selectedTourRow.TUCLEUNIK),
      fetchCircByTourType(Number(selectedTourRow.TYPE_ID) || 1),
    ]).then(([rencontres, participants, circOptions]) => {
      setTourParticipants(participants);

      const circById = new Map<string, string>();
      circOptions.forEach((entry) => {
        const id = normalizeCircId(entry.IDCIRC);
        if (id) {
          circById.set(id, String(entry.CIRC ?? '').trim() || id);
        }
      });

      const mappedRows: CalendrierRow[] = rencontres.map((entry) => {
        const domId = String(entry.DOMICILE ?? '').trim();
        const extId = String(entry.EXTERIEUR ?? '').trim();
        const domSource = String(entry.PADOMSource ?? '').trim();
        const extSource = String(entry.PAEXTSource ?? '').trim();
        const circId = normalizeCircId(entry.IDCIRC);

        return {
          RECLEUNIK: entry.RECLEUNIK,
          TUCLEUNIK: Number(entry.TUCLEUNIK ?? selectedTourRow.TUCLEUNIK),
          DATE: String(entry.DATE ?? ''),
          HEURE: String(entry.HEURE ?? ''),
          ETAT: Number(entry.ETAT ?? 1) || 1,
          IDCIRC: circId || null,
          CIRC: circById.get(circId) ?? (circId || null),
          TOUR_NOM: String(selectedTourRow.TOUR ?? ''),
          COMPET_NOM: String(row?.NOM ?? ''),
          SAISON: String(row?.SAISON ?? ''),
          // Season label is computed by GET /api/rencontres/calendar only; not displayed in this grid.
          SAISON_LABEL: '',
          CO_ANNEE: Number(row?.CO_ANNEE ?? 0) || 0,
          DOMICILE: domId,
          EXTERIEUR: extId,
          BUTDOM: Number(entry.BUTDOM ?? 0) || 0,
          BUTEXT: Number(entry.BUTEXT ?? 0) || 0,
          TABDOM: Number(entry.TABDOM ?? 0) || 0,
          TABEXT: Number(entry.TABEXT ?? 0) || 0,
          DOM_QUALIFIE: Number(entry.DOM_QUALIFIE ?? 0) || 0,
          EXT_QUALIFIE: Number(entry.EXT_QUALIFIE ?? 0) || 0,
          PADOMSource: domSource || null,
          PAEXTSource: extSource || null,
          DOMICILE_NOM: domId,
          EXTERIEUR_NOM: extId,
        };
      });

      setTourMatchRows(mappedRows);
      setSelectedMatchId((current) => {
        if (current != null && mappedRows.some((match) => String(match.RECLEUNIK) === String(current))) {
          return current;
        }
        return mappedRows[0]?.RECLEUNIK ?? null;
      });
    }).catch((error: unknown) => {
      setTourMatchRows([]);
      setTourParticipants([]);
      setSelectedMatchId(null);
      setSnackbar({ severity: 'error', message: toErrorMessage(error) });
    }).finally(() => {
      setTourMatchesLoading(false);
    });
  }, [selectedTourRow, row]);

  useEffect(() => {
    reloadSelectedTourMatches();
  }, [reloadSelectedTourMatches]);

  const selectedTourIdRef = useRef(selectedTourId);
  useEffect(() => {
    selectedTourIdRef.current = selectedTourId;
  }, [selectedTourId]);

  const classementCardRef = useRef<TourClassementCardHandle | null>(null);

  const selectedMatchRow = selectedMatchId != null
    ? orderedMatchRows.find((match) => String(match.RECLEUNIK) === String(selectedMatchId))
    : undefined;
  const selectedMatchDomicile = String(selectedMatchRow?.DOMICILE ?? '');
  const selectedMatchExterieur = String(selectedMatchRow?.EXTERIEUR ?? '');
  const hasSelectedMatch = selectedMatchRow !== undefined;
  const classementMatchForGroup = useMemo<ClassementGroupMatch | null>(
    () => (hasSelectedMatch ? { DOMICILE: selectedMatchDomicile, EXTERIEUR: selectedMatchExterieur } : null),
    [hasSelectedMatch, selectedMatchDomicile, selectedMatchExterieur],
  );

  const handleOpenClub = useCallback((clubId: string, clubName: string) => {
    emitTabOpen(`/admin/clubs/${encodeURIComponent(clubId)}`, clubName.trim() || clubId);
  }, []);

  // A saved status/score may change the tour participants (ranking, resolved programmed participants).
  const refreshTourParticipants = (savedRow: CalendrierRow): void => {
    const tourId = Number(savedRow.TUCLEUNIK);
    if (selectedTourIdRef.current === tourId) {
      classementCardRef.current?.refresh();
    }
    void fetchTourParticipants(tourId).then((participants) => {
      if (selectedTourIdRef.current === tourId) {
        setTourParticipants(participants);
      }
    }).catch((error: unknown) => {
      setSnackbar({ severity: 'error', message: toErrorMessage(error) });
    });
  };

  const {
    rowSaveStatus,
    editingStatusRowId,
    statusDraft,
    editingDateRowId,
    dateDraft,
    editingHeureRowId,
    editingScoreRowId,
    scoreDraft,
    handlers: matchGridHandlers,
  } = useCalendrierRowEditing({
    orderedRows: orderedMatchRows,
    setRows: setTourMatchRows,
    onError: (message, cause) => {
      setSnackbar({ severity: 'error', message: cause === undefined ? message : toErrorMessage(cause) });
    },
    setSelectedRowId: setSelectedMatchId,
    onResultSaved: refreshTourParticipants,
    withDate: true,
  });

  const matchColumns = useMemo<GridColDef<CalendrierRow>[]>(() => buildMatchGridColumns({
    status: {
      editingRowId: editingStatusRowId,
      draftValue: statusDraft,
      onStartEdit: matchGridHandlers.startStatusEdit,
      onDraftChange: (item, nextValue) => matchGridHandlers.updateStatusDraft(item.RECLEUNIK, nextValue),
      onCommit: matchGridHandlers.commitStatusEdit,
      onCancel: matchGridHandlers.cancelStatusEdit,
      onTabOut: matchGridHandlers.handleStatusTabOut,
      sortable: false,
    },
    date: {
      enabled: true,
      width: 110,
      sortable: false,
      renderCell: (item) => {
        const isEditing = String(editingDateRowId) === String(item.RECLEUNIK);
        if (isEditing) {
          return (
            <DateGridEditor
              value={dateDraft}
              onChange={matchGridHandlers.updateDateDraft}
              onCommit={(nextIsoDate) => matchGridHandlers.commitDateEdit(item, nextIsoDate)}
              onCancel={() => matchGridHandlers.cancelDateEdit(item)}
              onTabOut={(direction) => {
                void matchGridHandlers.handleDateTabOut(item, direction);
              }}
            />
          );
        }

        return (
          <Box
            sx={{ width: '100%', textAlign: 'center', cursor: 'text' }}
            onClick={(event) => {
              event.stopPropagation();
              matchGridHandlers.startDateEdit(item);
            }}
          >
            {formatDateShort(getUserRowDateTime(item).date)}
          </Box>
        );
      },
    },
    heure: {
      editingRowId: editingHeureRowId,
      onStartEdit: matchGridHandlers.startHeureEdit,
      onCommit: matchGridHandlers.commitHeureEdit,
      onCancel: matchGridHandlers.cancelHeureEdit,
      onMoveVertical: matchGridHandlers.moveHeureEditToAdjacentRow,
      onTabOut: matchGridHandlers.handleHeureTabOut,
      sortable: false,
    },
    circ: {
      enabled: true,
      width: 118,
      sortable: false,
    },
    score: {
      editingRowId: editingScoreRowId,
      draft: scoreDraft,
      canEdit: (item) => canEditScore(Number(item.ETAT)),
      onStartEdit: matchGridHandlers.startScoreEdit,
      onDraftChange: (item, patch) => matchGridHandlers.updateScoreDraft(item.RECLEUNIK, patch),
      onUserInput: (item) => matchGridHandlers.setRowModifiedFlag(item.RECLEUNIK, true),
      onCommit: matchGridHandlers.commitScoreEdit,
      onCancel: matchGridHandlers.cancelScoreEdit,
      onMoveVertical: matchGridHandlers.moveScoreEditToAdjacentRow,
      onTabOut: matchGridHandlers.handleScoreTabOut,
    },
    onClubClick: handleOpenClub,
  }), [
    dateDraft,
    editingDateRowId,
    editingHeureRowId,
    editingScoreRowId,
    editingStatusRowId,
    handleOpenClub,
    matchGridHandlers,
    scoreDraft,
    statusDraft,
  ]);

  const openTourCreateModal = () => {
    setTourModalMode('create');
    setTourModalEditingId(undefined);
    setTourModalOpen(true);
  };

  const openTourEditModal = (tour?: CompetitionTourRow) => {
    const rowToEdit = tour ?? selectedTourRow;
    if (!rowToEdit) {
      setSnackbar({ severity: 'error', message: 'Sélectionnez un tour à modifier.' });
      return;
    }
    setTourSelection([rowToEdit.TUCLEUNIK]);
    setTourModalMode('edit');
    setTourModalEditingId(Number(rowToEdit.TUCLEUNIK));
    setTourModalOpen(true);
  };

  const openTourDeleteConfirm = () => {
    if (!selectedTourRow) {
      setSnackbar({ severity: 'error', message: 'Sélectionnez un tour à supprimer.' });
      return;
    }
    setTourDeleteConfirmOpen(true);
  };

  const handleTourDeleteConfirm = async () => {
    if (!selectedTourRow) {
      setTourDeleteConfirmOpen(false);
      return;
    }

    setTourDeleteSaving(true);
    try {
      const canDeleteResult = await canDeleteCompetitionTour(selectedTourRow.TUCLEUNIK);
      if (!canDeleteResult.canDelete) {
        const details = canDeleteResult.constraints.map((constraint) => constraint.description).join(' ; ');
        setSnackbar({ severity: 'error', message: details || 'Suppression impossible: contraintes detectees.' });
        setTourDeleteConfirmOpen(false);
        return;
      }

      await deleteCompetitionTour(selectedTourRow.TUCLEUNIK);
      await reloadTours();
      setTourDeleteConfirmOpen(false);
      setSnackbar({ severity: 'success', message: 'Tour supprimé.' });
    } catch (error) {
      setSnackbar({ severity: 'error', message: toErrorMessage(error) });
    } finally {
      setTourDeleteSaving(false);
    }
  };

  const handleMoveTour = async (direction: 'up' | 'down') => {
    if (!selectedTourRow || tourMoveSaving) {
      return;
    }

    setTourMoveSaving(true);
    try {
      const updatedRows = await moveCompetitionTour(selectedTourRow.TUCLEUNIK, direction);
      setTourRows(updatedRows);
      setTourSelection([selectedTourRow.TUCLEUNIK]);
    } catch (error) {
      setSnackbar({ severity: 'error', message: toErrorMessage(error) });
    } finally {
      setTourMoveSaving(false);
    }
  };

  const tourActions = (
    <Stack direction="row" spacing={0.5}>
      <Tooltip title="Ajouter">
        {isMobile ? (
          <IconButton size="small" color="primary" aria-label="Ajouter" onClick={openTourCreateModal}>
            <AddCircleOutlineRoundedIcon fontSize="small" />
          </IconButton>
        ) : (
          <Button size="small" variant="outlined" startIcon={<AddCircleOutlineRoundedIcon />} sx={{ minWidth: 0, px: 1.1 }} onClick={openTourCreateModal}>
            Ajouter
          </Button>
        )}
      </Tooltip>

      <Tooltip title="Modifier">
        {isMobile ? (
          <IconButton size="small" color="primary" aria-label="Modifier" onClick={() => openTourEditModal()} disabled={!selectedTourRow}>
            <EditOutlinedIcon fontSize="small" />
          </IconButton>
        ) : (
          <Button size="small" variant="outlined" startIcon={<EditOutlinedIcon />} sx={{ minWidth: 0, px: 1.1 }} onClick={() => openTourEditModal()} disabled={!selectedTourRow}>
            Modifier
          </Button>
        )}
      </Tooltip>

      <Tooltip title="Supprimer">
        {isMobile ? (
          <IconButton size="small" color="error" aria-label="Supprimer" onClick={openTourDeleteConfirm} disabled={!selectedTourRow || tourDeleteSaving}>
            <DeleteOutlineRoundedIcon fontSize="small" />
          </IconButton>
        ) : (
          <Button size="small" color="error" variant="outlined" startIcon={<DeleteOutlineRoundedIcon />} sx={{ minWidth: 0, px: 1.1 }} onClick={openTourDeleteConfirm} disabled={!selectedTourRow || tourDeleteSaving}>
            Supprimer
          </Button>
        )}
      </Tooltip>

      <Tooltip title="Monter">
        {isMobile ? (
          <IconButton size="small" color="primary" aria-label="Monter" onClick={() => void handleMoveTour('up')} disabled={!canMoveUp}>
            <ArrowUpwardRoundedIcon fontSize="small" />
          </IconButton>
        ) : (
          <Button size="small" variant="outlined" startIcon={<ArrowUpwardRoundedIcon />} sx={{ minWidth: 0, px: 1.1 }} onClick={() => void handleMoveTour('up')} disabled={!canMoveUp}>
            Haut
          </Button>
        )}
      </Tooltip>

      <Tooltip title="Descendre">
        {isMobile ? (
          <IconButton size="small" color="primary" aria-label="Descendre" onClick={() => void handleMoveTour('down')} disabled={!canMoveDown}>
            <ArrowDownwardRoundedIcon fontSize="small" />
          </IconButton>
        ) : (
          <Button size="small" variant="outlined" startIcon={<ArrowDownwardRoundedIcon />} sx={{ minWidth: 0, px: 1.1 }} onClick={() => void handleMoveTour('down')} disabled={!canMoveDown}>
            Bas
          </Button>
        )}
      </Tooltip>
    </Stack>
  );

  const handleTourRowDoubleClick = (rowId: GridRowId) => {
    const clicked = tourRows.find((tour) => Number(tour.TUCLEUNIK) === Number(rowId));
    if (!clicked) return;
    setTourSelection([clicked.TUCLEUNIK]);
    openTourEditModal(clicked);
  };

  const handleGlobalSave = () => {
    window.dispatchEvent(new CustomEvent('supporter:tab-save-request', {
      detail: { path: tabPath },
    }));
  };

  const handleGlobalCancel = () => {
    setInfoDirty(false);
    setDirty(false);
    void reloadRow();
  };

  return (
    <Box sx={{ display: active ? 'block' : 'none' }}>
      {loading ? (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 1 }}>
          <CircularProgress size={16} />
          <Typography variant="body2" color="text.secondary">Chargement de la compétition...</Typography>
        </Box>
      ) : row ? (
        <Stack spacing={2}>
          <Tabs
            value={activeTab}
            onChange={(_event, value: CompetitionTabKey) => {
              setActiveTab(value);
              if (value === 'palmares') setHasOpenedPalmaresTab(true);
              if (value === 'tableau') setHasOpenedTableauTab(true);
            }}
            sx={{ minHeight: 36, '& .MuiTab-root': { minHeight: 36 } }}
          >
            <Tab value="info" label="Informations" />
            <Tab value="deroules" label="Deroules" />
            <Tab value="tableau" label="Tableau" />
            <Tab value="palmares" label="Palmarès" />
          </Tabs>

          {/* Toujours monte (masque hors sous-onglet Infos) pour garder le brouillon et traiter les demandes de sauvegarde. */}
          <Box sx={{ display: activeTab === 'info' ? 'block' : 'none' }}>
            <TabSaveSettleContext.Provider value={settleSave}>
              <CompetitionFormDialog
                open
                mode="edit"
                embedded
                primaryKey="COCLEUNIK"
                initialData={row}
                epreuveOptions={epreuveOptions}
                saisonOptions={saisonOptions}
                onClose={() => { void reloadRow(); }}
                onSubmit={async (payload) => {
                  try {
                    await updateCompetition(competitionId, payload);
                    const refreshed = await fetchCompetitionById(competitionId);
                    setRow(refreshed);
                    const label = resolveCompetitionLabel(refreshed, String(competitionId));
                    setLabel(label);
                    setDirty(false);
                    setInfoDirty(false);
                    setSnackbar({ severity: 'success', message: 'Compétition mise à jour.' });
                    notifySaveDone();
                  } catch (error) {
                    setSnackbar({ severity: 'error', message: toErrorMessage(error) });
                  }
                }}
                onDirtyChange={(dirty) => {
                  setDirty(dirty);
                  setInfoDirty(dirty);
                }}
                saveCount={saveRequestCount}
              />
            </TabSaveSettleContext.Provider>
          </Box>

          {activeTab === 'deroules' ? (
            <Stack spacing={2}>
              <Box sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 2 }}>
                <Stack spacing={0.75}>
                  <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Tours de la compétition</Typography>
                    {tourActions}
                  </Stack>

                  <Box sx={{ height: tourGridHeight }}>
                    <EntityDataGrid
                      rows={tourRows}
                      columns={tourColumns}
                      loading={toursLoading}
                      getRowId={(tour) => tour.TUCLEUNIK}
                      selection={tourSelection}
                      onSelectionChange={setTourSelection}
                      onRowDoubleClick={handleTourRowDoubleClick}
                      pageSizeOptions={[10, 25, 50]}
                    />
                  </Box>
                </Stack>
              </Box>

              <Box sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 2 }}>
                <Stack spacing={0.75}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                    Rencontres du tour sélectionné
                  </Typography>

                  <FillHeightBox minHeight={380}>
                    <MatchDataGrid
                      rows={orderedMatchRows}
                      columns={matchColumns}
                      loading={tourMatchesLoading}
                      rowSaveStatusMap={rowSaveStatus}
                      getRowId={(rowItem) => rowItem.RECLEUNIK}
                      openMatchOnDoubleClick
                      rowSelectionModel={{
                        type: 'include',
                        ids: new Set(selectedMatchId != null ? [selectedMatchId] : []),
                      }}
                      onRowSelectionModelChange={(model) => {
                        const first = model.ids.values().next().value;
                        setSelectedMatchId(first != null ? first : null);
                      }}
                      getRowClassName={(params) => rowStatusClass(Number(params.row.ETAT ?? 0))}
                      disableColumnMenu
                      density="compact"
                      pageSizeOptions={[10, 25, 50]}
                    />
                  </FillHeightBox>
                </Stack>
              </Box>

              {selectedTourRow && Number(selectedTourRow.TYPE_ID) === 1 ? (
                <TourClassementCard
                  ref={classementCardRef}
                  tourId={Number(selectedTourRow.TUCLEUNIK)}
                  groupSelectable
                  matchForGroup={classementMatchForGroup}
                  title={`Classement - ${selectedTourRow.TOUR}`}
                  onOpenClub={handleOpenClub}
                />
              ) : null}
              {selectedTourRow && Number(selectedTourRow.TYPE_ID) === 2 ? (
                <TourQualifiesCard
                  ref={classementCardRef}
                  tourId={Number(selectedTourRow.TUCLEUNIK)}
                  title={`Qualifiés à date - ${selectedTourRow.TOUR}`}
                  onOpenClub={handleOpenClub}
                />
              ) : null}
            </Stack>
          ) : null}

          {/* Monte au premier affichage du sous-onglet puis conserve (masque) pour ne pas recharger. */}
          {hasOpenedPalmaresTab && row.IDEPREUVE != null && String(row.IDEPREUVE) !== '' ? (
            <Box sx={{ display: activeTab === 'palmares' ? 'block' : 'none' }}>
              <EpreuvePalmaresGrid epreuveId={row.IDEPREUVE} highlightCompetitionId={row.COCLEUNIK ?? competitionId} />
            </Box>
          ) : null}

          {hasOpenedTableauTab ? (
            <Box sx={{ display: activeTab === 'tableau' ? 'block' : 'none' }}>
              <CompetitionTableauView
                competitionId={competitionId}
                showIssues
                reloadKey={tableauReloadKey}
                onOpenTour={(tourId) => {
                  const tour = tourRows.find((row) => Number(row.TUCLEUNIK) === tourId);
                  if (tour) openTourEditModal(tour);
                }}
              />
            </Box>
          ) : null}

          {infoDirty ? (
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
              <Button color="inherit" onClick={handleGlobalCancel}>Annuler</Button>
              <Button variant="contained" onClick={handleGlobalSave}>Enregistrer</Button>
            </Stack>
          ) : null}
        </Stack>
      ) : null}

      <TourWizardDialog
        open={tourModalOpen}
        mode={tourModalMode}
        competitionId={competitionId}
        competitionLabel={resolveCompetitionLabel(row ?? {}, String(competitionId))}
        competitionSeason={String(row?.SAISON ?? '').trim()}
        initialTourId={tourModalEditingId}
        proposedOrder={tourRows.length + 1}
        onClose={() => setTourModalOpen(false)}
        onSaved={async () => {
          await reloadTours();
          setTableauReloadKey((key) => key + 1);
        }}
        onError={(message) => setSnackbar({ severity: 'error', message })}
      />

      <Dialog
        open={tourDeleteConfirmOpen}
        onClose={() => { if (!tourDeleteSaving) setTourDeleteConfirmOpen(false); }}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>Supprimer un tour</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Voulez-vous vraiment supprimer le tour sélectionné ?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTourDeleteConfirmOpen(false)} color="inherit" disabled={tourDeleteSaving}>Annuler</Button>
          <Button color="error" variant="contained" onClick={() => void handleTourDeleteConfirm()} disabled={tourDeleteSaving}>Supprimer</Button>
        </DialogActions>
      </Dialog>

      <AppFeedbackSnackbar value={snackbar} onClose={() => setSnackbar(null)} />
    </Box>
  );
}
