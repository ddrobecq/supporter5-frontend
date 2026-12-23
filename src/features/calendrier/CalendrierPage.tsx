import { useMemo, useRef, useState } from 'react';
import EmojiEventsRoundedIcon from '@mui/icons-material/EmojiEventsRounded';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import {
  Alert,
  Box,
  Card,
  CardContent,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { MatchDataGrid } from '../../components/MatchDataGrid';
import { CalendarDateNavigator } from './CalendarDateNavigator';
import { useEntityOpener } from '../../lib/useEntityOpener';
import { isHttpUrl } from '../../lib/safeUrl';
import { TitleCompetLogo, TourClassementCard, type TourClassementCardHandle } from './TourClassementCard';
import { CompetitionTableauView } from '../competition/tableau/CompetitionTableauView';
import type { CalendrierRow } from './types';
import { rowStatusClass } from '../../lib/matchStatus';
import {
  buildClassementBlockLabel,
  DEFAULT_SORT_MODEL,
  getSortedRows,
  isDefaultHeureSortModel,
  isProgrammedEncounter,
  resolveRowTourId,
} from './calendrierUtils';
import { useCalendrierDay } from './useCalendrierDay';
import { useCalendrierRowEditing } from './useCalendrierRowEditing';
import { useCalendrierColumns } from './useCalendrierColumns';

export function CalendrierPage({ readOnly = false }: { readOnly?: boolean }) {
  const { openEntity } = useEntityOpener();
  const {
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
  } = useCalendrierDay();
  const [sortModel, setSortModel] = useState(DEFAULT_SORT_MODEL);
  const classementCardRef = useRef<TourClassementCardHandle | null>(null);
  const [tableauReloadKey, setTableauReloadKey] = useState(0);

  const isDefaultHeureSort = isDefaultHeureSortModel(sortModel);
  const orderedRows = useMemo(() => getSortedRows(rows, sortModel), [rows, sortModel]);
  const isSelectedProgrammedEncounter = useMemo(() => isProgrammedEncounter(selectedRow), [selectedRow]);
  const activeTourId = useMemo(() => resolveRowTourId(selectedRow), [selectedRow]);
  const classementBlockLabel = useMemo(
    () => buildClassementBlockLabel(selectedRow),
    [selectedRow],
  );
  const displayedActiveTourId = isSelectedProgrammedEncounter ? null : activeTourId;

  const competitionId = Number(selectedRow?.COCLEUNIK ?? 0);
  const competitionWebUrl = String(selectedRow?.CO_WEB ?? '').trim();
  const canOpenCompetitionWeb = useMemo(() => isHttpUrl(competitionWebUrl), [competitionWebUrl]);
  const hasCompetition = Number.isInteger(competitionId) && competitionId > 0;
  // Elimination tour (TYPE_TOUR 2): the match is shown in the competition's Tableau instead of a ranking.
  const showTableau = Number(selectedRow?.TYPE_TOUR ?? 1) === 2 && hasCompetition;
  const tableauFocusTourId = activeTourId ?? 0;
  const tableauFocusHome = String(selectedRow?.DOMICILE ?? '');
  const tableauFocusAway = String(selectedRow?.EXTERIEUR ?? '');
  const tableauFocus = useMemo(
    () => ({ tourId: tableauFocusTourId, clubIds: [tableauFocusHome, tableauFocusAway] as [string, string] }),
    [tableauFocusTourId, tableauFocusHome, tableauFocusAway],
  );

  const openCompetitionTab = () => {
    if (!Number.isInteger(competitionId) || competitionId <= 0) {
      return;
    }
    openEntity('competition', competitionId, `${String(selectedRow?.COMPET_NOM ?? '').trim()} ${String(selectedRow?.SAISON_LABEL ?? '').trim()}`.trim() || 'Compétition');
  };

  const openCompetitionWeb = () => {
    if (!canOpenCompetitionWeb) {
      return;
    }
    window.open(competitionWebUrl, '_blank', 'noopener,noreferrer');
  };

  // A saved status/score may change the ranking of the tour currently displayed.
  const refreshClassementIfActive = (row: CalendrierRow): void => {
    // Elimination tour: the qualified club (bold in the grid) is computed by the back.
    if (Number(row.TYPE_TOUR ?? 1) === 2) {
      refreshQualifiedFlags();
    }
    if (showTableau) {
      if (Number(row.COCLEUNIK ?? 0) === competitionId) {
        setTableauReloadKey((key) => key + 1);
      }
      return;
    }
    if (activeTourId != null && Number(row.TUCLEUNIK) === activeTourId) {
      classementCardRef.current?.refresh();
    }
  };

  const editing = useCalendrierRowEditing({
    orderedRows,
    setRows,
    onError: (message) => setError(message),
    setSelectedRowId,
    onResultSaved: refreshClassementIfActive,
  });

  const competitionActions = (
    <>
      <Tooltip title="Ouvrir la fiche de la compétition">
        <span>
          <IconButton
            size="small"
            color="primary"
            onClick={openCompetitionTab}
            disabled={competitionId <= 0}
            aria-label="Ouvrir la fiche de la compétition"
          >
            <EmojiEventsRoundedIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
      <Tooltip title="Ouvrir le site de la compétition">
        <span>
          <IconButton
            size="small"
            color="primary"
            onClick={openCompetitionWeb}
            disabled={!canOpenCompetitionWeb}
            aria-label="Ouvrir le site de la compétition"
          >
            <OpenInNewRoundedIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
    </>
  );

  const columns = useCalendrierColumns({
    readOnly,
    editing,
  });

  return (
    <Stack spacing={2}>
      <Card>
        <CardContent>
        <Box
          sx={{
            ml: 'auto',
            flex: 1,
            minWidth: 0,
            display: 'flex',
            justifyContent: 'flex-end',
            alignItems: 'center',
          }}
        >
          <CalendarDateNavigator date={date} onDateChange={setDate} />
        </Box>

          {error ? <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert> : null}

          <Box sx={{ mt: 2 }}>
            <MatchDataGrid
              rows={rows}
              columns={columns}
              loading={loading}
              autoHeight
              rowSaveStatusMap={editing.rowSaveStatus}
              sortModel={sortModel}
              onSortModelChange={(model) => setSortModel(model)}
              getRowId={(row) => row.RECLEUNIK}
              getRowClassName={(params) => {
                const statusClass = rowStatusClass(Number(params.row.ETAT));
                const isSelected = String(params.row.RECLEUNIK) === String(selectedRowId ?? '');
                return isSelected ? `${statusClass} selected-calendar-row` : statusClass;
              }}
              disableRowSelectionOnClick
              onRowClick={(params) => {
                setSelectedRowId(params.row.RECLEUNIK);
              }}
              openMatchOnDoubleClick={!readOnly}
              disableColumnMenu
              density="compact"
              pageSizeOptions={[25, 50, 100]}
              isDefaultHeureSort={isDefaultHeureSort}
              initialScrollRight={readOnly}
            />
          </Box>
        </CardContent>
      </Card>

      {showTableau ? (
        <Card>
          <CardContent>
            <Stack spacing={1.25}>
              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
                  <TitleCompetLogo competitionId={competitionId} />
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {classementBlockLabel || 'Tableau de la compétition'}
                  </Typography>
                </Stack>
                <Stack direction="row" spacing={0.25}>
                  {competitionActions}
                </Stack>
              </Stack>
              <Box sx={{ maxHeight: '70vh', overflowY: 'auto' }}>
                <CompetitionTableauView
                  competitionId={competitionId}
                  showIssues={false}
                  focus={tableauFocus}
                  reloadKey={tableauReloadKey}
                />
              </Box>
            </Stack>
          </CardContent>
        </Card>
      ) : displayedActiveTourId !== null ? (
        <TourClassementCard
          ref={classementCardRef}
          tourId={displayedActiveTourId}
          publicMode={readOnly}
          matchForGroup={selectedRow}
          title={classementBlockLabel || 'Classement du tour'}
          competitionId={competitionId > 0 ? competitionId : undefined}
          actions={competitionActions}
        />
      ) : null}
    </Stack>
  );
}