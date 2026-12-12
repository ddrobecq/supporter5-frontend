import BarChartRoundedIcon from '@mui/icons-material/BarChartRounded';
import SportsSoccerRoundedIcon from '@mui/icons-material/SportsSoccerRounded';
import HandshakeRoundedIcon from '@mui/icons-material/HandshakeRounded';
import { Box, Button, Chip, Paper, Stack, Tooltip, Typography } from '@mui/material';
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PitchField,
  PitchPlayerAvatar,
  PitchPlayerMarker,
  PitchSlotShell,
} from '../../components/PitchField';
import { PITCH_SLOTS, pitchPlayerLabel } from '../../components/pitchSlots';
import { buttonResetSx, containerButtonResetSx } from '../../theme/buttonResetSx';
import { fetchSaisonClassement, fetchSaisons, type SaisonClassementRow } from '../statistiques/saison/classements/saisonClassementApi';
import { fetchEquipeType, type EquipeTypeResult } from '../statistiques/saison/equipeType/equipeTypeApi';
import { entityPath, entityPathForPublicMode } from '../../lib/entityNavigation';
import { emitTabOpen } from '../../lib/useTabMetaEvents';

const TOP_COUNT = 3;

function openStatTab(selection: string, publicMode: boolean): void {
  if (publicMode) {
    window.location.assign(`/statistiques?${selection}`);
    return;
  }

  emitTabOpen(`/admin/statistiques?${selection}`, 'Statistiques');
}

function openJoueurTab(row: { IDJOUEUR: string; NOM?: string | null; PRENOM?: string | null; SURNOM?: string | null }, publicMode: boolean, navigate: (path: string) => void): void {
  const path = publicMode
    ? entityPathForPublicMode('joueur', row.IDJOUEUR)
    : entityPath('joueur', row.IDJOUEUR, '/admin/home');

  if (publicMode) {
    navigate(path);
    return;
  }

  const label = row.SURNOM?.trim() || [row.NOM?.trim().toUpperCase(), row.PRENOM?.trim()].filter(Boolean).join(' ') || row.IDJOUEUR;
  emitTabOpen(path, label);
}

function TopList({ title, icon, rows, unit, onOpenMore, publicMode, navigate }: {
  title: string;
  icon: ReactNode;
  rows: SaisonClassementRow[];
  unit: string;
  onOpenMore: () => void;
  publicMode: boolean;
  navigate: (path: string) => void;
}) {
  return (
    <Stack spacing={0.75} sx={{ minWidth: 160, flex: 1 }}>
      <Typography
        variant="subtitle2"
        component="button"
        type="button"
        onClick={onOpenMore}
        sx={{ ...buttonResetSx, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 0.5, cursor: 'pointer', '&:hover': { textDecoration: 'underline' } }}
      >
        {icon}
        {title}
      </Typography>
      {rows.length === 0 ? (
        <Typography variant="caption" color="text.secondary">Aucune donnée.</Typography>
      ) : rows.map((row, index) => (
        <Stack
          key={row.IDJOUEUR}
          direction="row"
          spacing={1}
          component="button"
          type="button"
          onClick={() => openJoueurTab(row, publicMode, navigate)}
          sx={{ ...containerButtonResetSx, alignItems: 'center', cursor: 'pointer', borderRadius: 1, p: 0.4, '&:hover': { bgcolor: 'action.hover' } }}
        >
          <Typography variant="caption" sx={{ fontWeight: 800, width: 14, color: 'text.secondary' }}>
            {index + 1}
          </Typography>
          <PitchPlayerAvatar playerId={row.IDJOUEUR} size={26} />
          <Typography variant="body2" sx={{ fontSize: 12, fontWeight: 600, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {pitchPlayerLabel(row)}
          </Typography>
          <Chip size="small" label={`${row.VALEUR} ${unit}`} sx={{ height: 20, fontSize: 11, fontWeight: 700 }} />
          <Box sx={{ flex: 1 }} />
        </Stack>
      ))}
    </Stack>
  );
}

/** Accueil: apercu des stats de la derniere saison (top buteurs/passeurs + equipe type). */
export function SeasonStatsOverview({ publicMode = false }: { publicMode?: boolean }) {
  const navigate = useNavigate();
  const [saison, setSaison] = useState('');
  const [buteurs, setButeurs] = useState<SaisonClassementRow[]>([]);
  const [passeurs, setPasseurs] = useState<SaisonClassementRow[]>([]);
  const [equipeType, setEquipeType] = useState<EquipeTypeResult | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchSaisons(controller.signal)
      .then((list) => setSaison(list[0] ?? ''))
      .catch(() => setSaison(''));
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!saison) return;
    const controller = new AbortController();
    void Promise.all([
      fetchSaisonClassement('buts', saison, controller.signal).then(setButeurs).catch(() => setButeurs([])),
      fetchSaisonClassement('passes', saison, controller.signal).then(setPasseurs).catch(() => setPasseurs([])),
      fetchEquipeType(saison, controller.signal).then(setEquipeType).catch(() => setEquipeType(null)),
    ]);
    return () => controller.abort();
  }, [saison]);

  if (!saison) return null;

  const joueurParPoste = new Map((equipeType?.POSTES ?? []).map((joueur) => [joueur.CODE, joueur]));

  return (
    <Paper
      elevation={0}
      sx={{
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 2,
        p: { xs: 1.5, md: 2 },
        width: '100%',
        bgcolor: 'background.paper',
      }}
    >
      <Stack spacing={1.5}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
          <Typography variant="h6" sx={{ fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
            <BarChartRoundedIcon sx={{ fontSize: 20 }} />
            Statistiques {saison}
          </Typography>
          <Button
            size="small"
            variant="outlined"
            startIcon={<BarChartRoundedIcon />}
            onClick={() => openStatTab('d=saison&t=performance&s=temps', publicMode)}
          >
            Détail
          </Button>
        </Stack>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: 'flex-start' }}>
          <Stack spacing={1.5} sx={{ flex: 1, minWidth: 0 }}>
            <TopList
              title="Meilleurs buteurs"
              icon={<SportsSoccerRoundedIcon sx={{ fontSize: 16 }} />}
              rows={buteurs.slice(0, TOP_COUNT)}
              unit="buts"
              onOpenMore={() => openStatTab('d=saison&t=performance&s=buts', publicMode)}
              publicMode={publicMode}
              navigate={navigate}
            />
            <TopList
              title="Meilleurs passeurs"
              icon={<HandshakeRoundedIcon sx={{ fontSize: 16 }} />}
              rows={passeurs.slice(0, TOP_COUNT)}
              unit="passes"
              onOpenMore={() => openStatTab('d=saison&t=performance&s=passes', publicMode)}
              publicMode={publicMode}
              navigate={navigate}
            />
          </Stack>

          <Stack spacing={0.5} sx={{ width: { xs: '100%', sm: 390 }, maxWidth: 390, flexShrink: 0, minWidth: 0 }}>
            <Stack
              direction="row"
              spacing={0.75}
              component="button"
              type="button"
              onClick={() => openStatTab('d=saison&t=performance&s=equipe-type', publicMode)}
              sx={{ ...containerButtonResetSx, alignItems: 'center', cursor: 'pointer', '&:hover': { textDecoration: 'underline' } }}
            >
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Équipe type</Typography>
              {equipeType?.FORMATION ? (
                <Chip size="small" color="primary" label={equipeType.FORMATION} sx={{ height: 20, fontSize: 11, fontWeight: 700 }} />
              ) : null}
            </Stack>
            <Box
              component="button"
              type="button"
              aria-label={`Voir le détail de l'équipe type ${saison}`}
              onClick={() => openStatTab('d=saison&t=performance&s=equipe-type', publicMode)}
              sx={{ ...containerButtonResetSx, display: 'block', width: '100%', maxWidth: 390, cursor: 'pointer' }}>
              <PitchField>
                {PITCH_SLOTS.filter((slot) => joueurParPoste.has(slot.code)).map((slot) => {
                  const joueur = joueurParPoste.get(slot.code)!;
                  return (
                    <Tooltip key={slot.code} title={`${slot.label} · ${pitchPlayerLabel(joueur)}`}>
                      <PitchSlotShell x={slot.x} y={slot.y} width={68}>
                        <PitchPlayerMarker player={joueur} avatarSize={30} showFlag={false} />
                      </PitchSlotShell>
                    </Tooltip>
                  );
                })}
              </PitchField>
            </Box>
          </Stack>
        </Stack>
      </Stack>
    </Paper>
  );
}
