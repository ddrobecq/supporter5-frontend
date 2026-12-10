import EmojiEventsRoundedIcon from '@mui/icons-material/EmojiEventsRounded';
import { Box, Card, CardContent, Stack, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { PublicErrorState, PublicLoadingState, PublicNotFoundState } from '../../components/PublicPageState';
import { isNotFoundError } from '../../lib/httpErrors';
import { useEntityImage } from '../../lib/useEntityImage';
import { useSeoMeta } from '../../lib/useSeoMeta';
import { fetchCompetitionById } from './competitionApi';
import { CompetitionTableauView } from './tableau/CompetitionTableauView';
import type { CompetitionRow } from './types';

function CompetitionContent({ competitionId }: { competitionId: string }) {
  const [competition, setCompetition] = useState<CompetitionRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<'notFound' | 'error' | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const image = useEntityImage('competition', competitionId);

  useEffect(() => {
    let cancelled = false;
    fetchCompetitionById(competitionId)
      .then((row) => { if (!cancelled) { setCompetition(row); setLoadError(null); } })
      .catch((error: unknown) => {
        if (cancelled) return;
        setCompetition(null);
        setLoadError(isNotFoundError(error) ? 'notFound' : 'error');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [competitionId, reloadKey]);

  const name = String(competition?.NOM ?? '').trim();
  const season = String(competition?.SAISON_LABEL ?? competition?.SAISON ?? '').trim();
  const title = [name, season].filter(Boolean).join(' ');
  useSeoMeta(
    competition ? `${title} - Tableau des tours | Supporter` : 'Compétition | Supporter',
    competition ? `Résultats et tableau des tours de ${title}.` : 'Fiche publique d’une compétition de football.',
  );

  if (loading) return <PublicLoadingState />;
  if (loadError === 'error') {
    return <PublicErrorState entity="la compétition" onRetry={() => { setLoading(true); setReloadKey((key) => key + 1); }} />;
  }
  if (!competition) return <PublicNotFoundState entity="Compétition" />;

  return (
    <Stack spacing={2}>
      <Card><CardContent>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center', justifyContent: 'center' }}>
          <Box sx={{ width: 96, height: 96, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
            {image.src
              ? <Box component="img" src={image.src} alt={`Logo ${name}`} sx={{ maxWidth: '100%', maxHeight: 96, objectFit: 'contain' }} />
              : <EmojiEventsRoundedIcon sx={{ fontSize: 64, color: 'text.disabled' }} />}
          </Box>
          <Stack spacing={0.5} sx={{ minWidth: 0 }}>
            <Typography variant="h4" component="h1" sx={{ fontWeight: 900, lineHeight: 1.1 }}>{name}</Typography>
            {season ? <Typography variant="h6" color="text.secondary" sx={{ fontWeight: 600 }}>{season}</Typography> : null}
          </Stack>
        </Stack>
      </CardContent></Card>
      <CompetitionTableauView competitionId={competitionId} showIssues={false} />
    </Stack>
  );
}

export function CompetitionPublicPage() {
  const { competitionId = '' } = useParams<{ competitionId?: string }>();
  // Keyed so that the header state restarts when the competition changes.
  return <CompetitionContent key={competitionId} competitionId={competitionId} />;
}
