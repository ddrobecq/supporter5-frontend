import PublicRoundedIcon from '@mui/icons-material/PublicRounded';
import SportsIcon from '@mui/icons-material/Sports';
import { Box, Card, CardContent, Stack, Tab, Tabs, Typography } from '@mui/material';
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { EntityImageFrame } from '../../components/EntityImageFrame';
import { NatioFlag } from '../../components/NatioFlag';
import { PublicErrorState, PublicLoadingState, PublicNotFoundState } from '../../components/PublicPageState';
import { StructuredData } from '../../components/StructuredData';
import { isAbortError, isNotFoundError } from '../../lib/httpErrors';
import { normalizeText } from '../../lib/text';
import { useDepsChanged } from '../../lib/useDepsChanged';
import { useEntityImage } from '../../lib/useEntityImage';
import { useSeoMeta } from '../../lib/useSeoMeta';
import { useRecentRecordVisit } from '../home/useRecentRecordVisit';
import { useNatioList } from '../natio/natioStore';
import { resolveNatioId, resolveNatioLabel } from '../natio/natioUi';
import { ArbitreMatchesTab } from './ArbitreMatchesTab';
import { ArbitreStatsTab } from './ArbitreStatsTab';
import { fetchArbitreById } from './arbitreApi';
import type { ArbitreRow } from './types';

type ArbitrePublicTab = 'matches' | 'stats';

function resolveRefereeName(row: ArbitreRow): string {
  return [normalizeText(row.NOM).toUpperCase(), normalizeText(row.PRENOM)].filter(Boolean).join(' ') || 'Arbitre';
}

export function ArbitrePublicPage() {
  const { arbitreId = '' } = useParams<{ arbitreId?: string }>();
  const [profile, setProfile] = useState<ArbitreRow | null>(null);
  const { rows: countries } = useNatioList();
  const [tab, setTab] = useState<ArbitrePublicTab>('matches');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<'notFound' | 'error' | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const portrait = useEntityImage('arbitre', arbitreId);

  // Each load (new id or retry) restarts in the loading state, while rendering.
  const loadDepsChanged = useDepsChanged([arbitreId, reloadKey]);
  if (loadDepsChanged) {
    setLoading(true);
    setLoadError(null);
  }

  useEffect(() => {
    const controller = new AbortController();
    void fetchArbitreById(arbitreId, controller.signal).then((nextProfile) => {
      setProfile(nextProfile);
    }).catch((error: unknown) => {
      if (isAbortError(error)) return;
      setProfile(null);
      setLoadError(isNotFoundError(error) ? 'notFound' : 'error');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [arbitreId, reloadKey]);

  const name = profile ? resolveRefereeName(profile) : 'Arbitre';
  useSeoMeta(
    profile ? `${name} - Statistiques et fiche arbitre | Supporter` : 'Fiche arbitre | Supporter',
    profile ? `Découvrez la fiche, les matches arbitrés et les statistiques de ${name}.` : 'Fiche publique d’un arbitre de football.',
  );
  useRecentRecordVisit('arbitre', arbitreId, name, Boolean(profile));

  const natioId = profile ? normalizeText(profile.IDNATIO) : '';
  const country = natioId ? countries.find((row) => String(resolveNatioId(row) ?? '').trim() === natioId) : undefined;
  const countryName = country ? resolveNatioLabel(country) : '';
  const structuredData = useMemo<Record<string, unknown>>(() => ({
    '@context': 'https://schema.org',
    '@type': 'Person',
    name,
    url: `${window.location.origin}/arbitres/${encodeURIComponent(arbitreId)}`,
    jobTitle: 'Arbitre',
    ...(countryName ? { nationality: countryName } : {}),
    ...(portrait.src ? { image: portrait.src } : {}),
  }), [arbitreId, countryName, name, portrait.src]);

  if (loading) return <PublicLoadingState />;
  if (loadError === 'error') return <PublicErrorState entity="la fiche arbitre" onRetry={() => setReloadKey((key) => key + 1)} />;
  if (!profile) return <PublicNotFoundState entity="Arbitre" />;

  return (
    <Stack spacing={2}>
      <StructuredData data={structuredData} />
      <Card>
        <CardContent>
          <Stack spacing={1.5} sx={{ alignItems: 'center' }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 1.5, sm: 3 }} sx={{ alignItems: 'center', justifyContent: 'center', width: '100%' }}>
              <EntityImageFrame
                width={120}
                height={150}
                src={portrait.src}
                loading={portrait.loading}
                alt={`Photo de ${name}`}
                objectFit="contain"
                editable={false}
                fallback={<Box sx={{ display: 'grid', placeItems: 'center', width: '100%', height: '100%', color: 'text.disabled' }}><SportsIcon sx={{ fontSize: 72 }} /></Box>}
              />
              <Stack spacing={0.5} sx={{ alignItems: 'center', textAlign: 'center', minWidth: { sm: 260 } }}>
                <Typography variant="h3" sx={{ fontWeight: 900, lineHeight: 1.05 }}>{name}</Typography>
                {natioId ? <Typography sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><PublicRoundedIcon color="primary" titleAccess="Nationalité" /><strong>{countryName}</strong><NatioFlag idnatio={natioId} name={countryName} showLocal /></Typography> : null}
              </Stack>
            </Stack>
            <Tabs value={tab} onChange={(_event, value: ArbitrePublicTab) => setTab(value)} variant="scrollable" scrollButtons="auto">
              <Tab value="matches" label="MATCHES" />
              <Tab value="stats" label="STATS" />
            </Tabs>
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <ArbitreMatchesTab arbitreId={arbitreId} active={tab === 'matches'} />
          <ArbitreStatsTab arbitreId={arbitreId} active={tab === 'stats'} />
        </CardContent>
      </Card>
    </Stack>
  );
}
