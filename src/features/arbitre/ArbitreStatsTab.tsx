import { Alert, Box, CircularProgress, Paper, Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { JoueurIdentityDisplay } from '../../components/JoueurIdentityDisplay';
import { toErrorMessage } from '../../components/useEntityPage';
import { getMatchEventVisual, MatchEventType } from '../rencontre/matchEventTypes';
import { fetchArbitreStats } from './arbitreApi';
import type { ArbitreStatJoueur, ArbitreStats } from './types';

interface ArbitreStatsTabProps {
  arbitreId: string;
  active: boolean;
}

function StatCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Paper
      elevation={0}
      sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, p: 2, bgcolor: 'background.paper' }}
    >
      <Stack spacing={1.5}>
        <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>{title}</Typography>
        {children}
      </Stack>
    </Paper>
  );
}

function CartonCount({ typeEvent, label, count }: { typeEvent: number; label: string; count: number }) {
  const { Icon, color } = getMatchEventVisual(typeEvent);
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <Icon sx={{ fontSize: 24, color }} aria-hidden />
      <Typography variant="h6" component="span" sx={{ fontWeight: 700 }}>{count}</Typography>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
    </Box>
  );
}

function formatCartons(count: number, color: 'jaune' | 'rouge'): string {
  return count === 1 ? `1 carton ${color}` : `${count} cartons ${color}s`;
}

function formatSanctions(joueur: ArbitreStatJoueur): string {
  if (joueur.JAUNES === 0) return ` avec ${formatCartons(joueur.ROUGES, 'rouge')}`;
  const rouges = joueur.ROUGES > 0 ? ` et ${formatCartons(joueur.ROUGES, 'rouge')}` : '';
  return ` avec ${formatCartons(joueur.JAUNES, 'jaune')}${rouges}`;
}

function JoueurSanctionList({ joueurs }: { joueurs: ArbitreStatJoueur[] }) {
  return (
    <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
      {joueurs.map((joueur) => (
        <Box component="li" key={joueur.IDJOUEUR} sx={{ display: 'flex', alignItems: 'center', minHeight: 32, minWidth: 0 }}>
          <JoueurIdentityDisplay joueur={joueur} size={24} />
          <Typography variant="body2" component="span" sx={{ flexShrink: 0, whiteSpace: 'pre', fontSize: 12, color: 'text.secondary' }}>
            {formatSanctions(joueur)}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

const RESULT_SEGMENTS = [
  { key: 'victoires', label: 'Victoires', color: 'success.main' },
  { key: 'nuls', label: 'Nuls', color: 'warning.main' },
  { key: 'defaites', label: 'Défaites', color: 'error.main' },
] as const;

function ResultatsBlock({ resultats }: { resultats: ArbitreStats['resultats'] }) {
  const total = resultats.victoires + resultats.nuls + resultats.defaites;
  if (total === 0) {
    return <Typography variant="body2" color="text.secondary">Aucun match du club arbitré.</Typography>;
  }
  const percent = (count: number) => Math.round((count * 100) / total);
  return (
    <Stack spacing={1.5}>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 3 }}>
        {RESULT_SEGMENTS.map((segment) => (
          <Box key={segment.key} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: segment.color }} aria-hidden />
            <Typography variant="h6" component="span" sx={{ fontWeight: 700 }}>{resultats[segment.key]}</Typography>
            <Typography variant="body2" color="text.secondary">
              {segment.label} ({percent(resultats[segment.key])} %)
            </Typography>
          </Box>
        ))}
      </Stack>
      <Box
        role="img"
        aria-label={RESULT_SEGMENTS.map((segment) => `${segment.label} : ${resultats[segment.key]}`).join(', ')}
        sx={{ display: 'flex', height: 12, borderRadius: 1, overflow: 'hidden', bgcolor: 'action.hover' }}
      >
        {RESULT_SEGMENTS.map((segment) => (
          resultats[segment.key] > 0 ? (
            <Box key={segment.key} sx={{ width: `${(resultats[segment.key] * 100) / total}%`, bgcolor: segment.color }} />
          ) : null
        ))}
      </Box>
    </Stack>
  );
}

export function ArbitreStatsTab({ arbitreId, active }: ArbitreStatsTabProps) {
  const [stats, setStats] = useState<ArbitreStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Referee whose stats are loaded (or loading): the tab loads once per referee, on first activation.
  const loadedIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!active || !arbitreId || loadedIdRef.current === arbitreId) return;
    loadedIdRef.current = arbitreId;
    let cancelled = false;
    let done = false;
    const loadStats = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchArbitreStats(arbitreId);
        if (!cancelled) setStats(data);
      } catch (loadError) {
        if (!cancelled) {
          setError(`Impossible de charger les statistiques. ${toErrorMessage(loadError)}`);
          setStats(null);
        }
      } finally {
        done = true;
        if (!cancelled) setLoading(false);
      }
    };
    void loadStats();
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
      {loading ? (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 2 }}>
          <CircularProgress size={20} />
          <Typography variant="body2" color="text.secondary">Chargement des statistiques...</Typography>
        </Box>
      ) : error ? (
        <Alert severity="error">{error}</Alert>
      ) : stats ? (
        <Stack spacing={2}>
          <StatCard title="Cartons">
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 3 }}>
              <CartonCount typeEvent={MatchEventType.CartonJaune} label="Cartons jaunes" count={stats.cartons.jaunes} />
              <CartonCount typeEvent={MatchEventType.CartonRouge} label="Cartons rouges" count={stats.cartons.rouges} />
            </Stack>
          </StatCard>
          {stats.joueursSanctionnes.length > 0 ? (
            <StatCard title="Joueurs les plus sanctionnés">
              <JoueurSanctionList joueurs={stats.joueursSanctionnes} />
            </StatCard>
          ) : null}
          <StatCard title="Résultats du club">
            <ResultatsBlock resultats={stats.resultats} />
          </StatCard>
        </Stack>
      ) : null}
    </Box>
  );
}
