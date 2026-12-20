import { Alert, Box, CircularProgress, Stack, Typography } from '@mui/material';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CompetLogoCell } from '../../components/CompetLogoCell';
import { formatDateShort } from '../../components/dateUtils';
import { MatchDataGrid } from '../../components/MatchDataGrid';
import { FillHeightBox } from '../../components/FillHeightBox';
import { buildMatchGridColumns } from '../../components/matchGridColumns';
import { compareUserRowDateTime, getUserRowDateTime } from '../../components/userRowDateTime';
import { toErrorMessage } from '../../components/useEntityPage';
import { fetchArbitreMatches } from './arbitreApi';
import type { ArbitreMatchRow } from './types';

interface ArbitreMatchesTabProps {
  arbitreId: string;
  active: boolean;
}

export function ArbitreMatchesTab({ arbitreId, active }: ArbitreMatchesTabProps) {
  const [matches, setMatches] = useState<ArbitreMatchRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Referee whose matches are loaded (or loading): the tab loads once per referee, on first activation.
  const loadedIdRef = useRef<string | null>(null);

  const columns = useMemo(() => [
    ...buildMatchGridColumns<ArbitreMatchRow>({
      date: {
        enabled: true,
        renderCell: (row) => formatDateShort(getUserRowDateTime(row).date),
      },
      score: { mode: 'readonly' },
    }),
    {
      field: 'COCLEUNIK',
      headerName: '',
      width: 56,
      minWidth: 56,
      maxWidth: 56,
      align: 'center' as const,
      headerAlign: 'center' as const,
      sortable: false,
      renderCell: (params: { row: ArbitreMatchRow }) => (
        <CompetLogoCell cocleunik={params.row.COCLEUNIK} competNom={params.row.COMPET_NOM} />
      ),
    },
  ], []);

  // Chronological order in the user zone (oldest first); empty dates go last.
  const sortedMatches = useMemo(() => [...matches].sort((a, b) => {
    if (!a.DATE || !b.DATE) return (a.DATE ? 0 : 1) - (b.DATE ? 0 : 1);
    return compareUserRowDateTime(a, b);
  }), [matches]);

  useEffect(() => {
    if (!active || !arbitreId || loadedIdRef.current === arbitreId) return;
    loadedIdRef.current = arbitreId;
    let cancelled = false;
    let done = false;
    const loadMatches = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchArbitreMatches(arbitreId);
        if (!cancelled) setMatches(data);
      } catch (loadError) {
        if (!cancelled) {
          setError(`Impossible de charger les matchs. ${toErrorMessage(loadError)}`);
          setMatches([]);
        }
      } finally {
        done = true;
        if (!cancelled) setLoading(false);
      }
    };
    void loadMatches();
    return () => {
      cancelled = true;
      // An interrupted load must be retried on the next activation.
      if (!done) {
        setLoading(false);
        if (loadedIdRef.current === arbitreId) loadedIdRef.current = null;
      }
    };
  }, [arbitreId, active]);

  return (
    <Box sx={{ display: active ? 'block' : 'none' }}>
      <Stack spacing={2}>
        {loading ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 2 }}>
            <CircularProgress size={20} />
            <Typography variant="body2" color="text.secondary">Chargement des matches...</Typography>
          </Box>
        ) : error ? (
          <Alert severity="error">{error}</Alert>
        ) : matches.length === 0 ? (
          <Box sx={{ py: 2, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">Aucun match arbitré.</Typography>
          </Box>
        ) : (
          <FillHeightBox>
            <MatchDataGrid
              rows={sortedMatches}
              columns={columns}
              getRowId={(row) => row.RECLEUNIK}
              loading={loading}
              openMatchOnDoubleClick
              disableRowSelectionOnClick
              density="compact"
              pageSizeOptions={[25, 50]}
            />
          </FillHeightBox>
        )}
      </Stack>
    </Box>
  );
}
