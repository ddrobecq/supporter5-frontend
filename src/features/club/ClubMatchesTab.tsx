import type { GridColDef } from '@mui/x-data-grid';
import { Box, Stack } from '@mui/material';
import { useMemo } from 'react';
import { formatDateShort } from '../../components/dateUtils';
import { MatchDataGrid } from '../../components/MatchDataGrid';
import { buildMatchGridColumns, type MatchGridBaseRow } from '../../components/matchGridColumns';
import { ClubSelectField } from '../../components/ClubSelectField';
import { compareUserRowDateTime, getUserRowDateTime } from '../../components/userRowDateTime';
import { ClubMatchStatsPanel } from './ClubMatchStats';
import type { ClubMatchRow } from './types';
import { MatchEtat } from '../../lib/matchStatus';

interface ClubMatchesTabProps {
  clubId: string;
  matches: ClubMatchRow[];
  matchesLoading?: boolean;
  filterClubId: string;
  filterClubName: string;
  onFilterChange: (next: { clubId: string; clubName: string }) => void;
  /** Rend les libellés grand public (colonnes plus explicites). */
  publicMode?: boolean;
}

function formatMatchScore(row: MatchGridBaseRow): string {
  const etat = Number(row.ETAT ?? 0);
  if (etat === MatchEtat.EnAttente || etat === MatchEtat.Programmee) return '-vs-';
  if (etat === MatchEtat.NonJoueeAnnulee) return '';
  const hasPenalties = Number(row.TABDOM ?? 0) > 0 || Number(row.TABEXT ?? 0) > 0;
  if (hasPenalties) {
    return `${Number(row.TABDOM ?? 0)} ${Number(row.BUTDOM ?? 0)}-${Number(row.BUTEXT ?? 0)} ${Number(row.TABEXT ?? 0)}`;
  }
  return `${Number(row.BUTDOM ?? 0)}-${Number(row.BUTEXT ?? 0)}`;
}

/** Onglet Matches d'une fiche club : filtre par adversaire + statistiques + grille. Partage entre les fiches Admin et Public. */
export function ClubMatchesTab({
  clubId,
  matches,
  matchesLoading,
  filterClubId,
  filterClubName,
  onFilterChange,
  publicMode = false,
}: ClubMatchesTabProps) {
  const filteredMatches = useMemo(() => (
    !filterClubId ? matches : matches.filter((row) => row.DOMICILE === filterClubId || row.EXTERIEUR === filterClubId)
  ), [matches, filterClubId]);

  const matchColumns = useMemo<GridColDef<ClubMatchRow>[]>(() => buildMatchGridColumns<ClubMatchRow>({
    date: {
      enabled: true,
      width: 110,
      sortable: true,
      renderCell: (row) => formatDateShort(getUserRowDateTime(row).date),
      sortComparator: compareUserRowDateTime,
    },
    circ: {
      enabled: true,
      width: 260,
      sortable: true,
      field: 'CIRC_COMPLET',
      headerName: publicMode ? 'Compétition' : 'Circonstance complete',
    },
    score: { mode: 'readonly', sortable: false, valueGetter: formatMatchScore },
    domicileHeaderName: publicMode ? 'Domicile' : 'Dom',
    exterieurHeaderName: publicMode ? 'Extérieur' : 'Ext',
  }), [publicMode]);

  return (
    <Stack spacing={1.5}>
      <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 1.5 }}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <Box
            sx={{
              flex: '1 1 240px',
              maxWidth: 320,
              '& .MuiInputAdornment-positionStart .MuiTypography-root': { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
            }}
          >
            <ClubSelectField
              label={publicMode ? 'Filtre' : 'Filtrer par adversaire'}
              clubId={filterClubId}
              clubName={filterClubName}
              onChange={onFilterChange}
              clearLabel="Effacer"
            />
          </Box>
        </Stack>
      </Box>

      <ClubMatchStatsPanel matches={filteredMatches} clubId={clubId} />

      <Box sx={{ height: publicMode ? 560 : 400 }}>
        <MatchDataGrid
          rows={filteredMatches}
          columns={matchColumns}
          loading={matchesLoading}
          getRowId={(row) => row.RECLEUNIK}
          openMatchOnDoubleClick={!publicMode}
          disableRowSelectionOnClick
          disableColumnMenu
          density="compact"
          pageSizeOptions={[25, 50, 100]}
        />
      </Box>
    </Stack>
  );
}
