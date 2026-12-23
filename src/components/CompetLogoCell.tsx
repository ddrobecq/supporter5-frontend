import EmojiEventsRoundedIcon from '@mui/icons-material/EmojiEventsRounded';
import { Box, Tooltip } from '@mui/material';
import { useEntityImage } from '../lib/useEntityImage';
import { useEntityOpener } from '../lib/useEntityOpener';
import { GridLink } from './MatchGridLinkCells';

/**
 * Competition logo for match grids, with the competition name as tooltip. Opens the competition
 * record (public page or admin tab) when the competition is known (id > 0).
 */
export function CompetLogoCell({ cocleunik, competNom }: { cocleunik: number | null | undefined; competNom: string }) {
  const { openEntity } = useEntityOpener();
  const competitionId = Number(cocleunik ?? 0);
  const known = Number.isInteger(competitionId) && competitionId > 0;
  const { src } = useEntityImage('competition', known ? competitionId : undefined);
  const logo = (
    <Tooltip title={competNom} arrow>
      <Box sx={{ width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {src
          ? <Box component="img" src={src} alt={competNom} sx={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          : <EmojiEventsRoundedIcon sx={{ fontSize: 20, color: 'text.disabled' }} />}
      </Box>
    </Tooltip>
  );
  if (!known) {
    return logo;
  }
  return (
    <GridLink
      onOpen={() => openEntity('competition', competitionId, competNom || 'Compétition')}
      ariaLabel={`Ouvrir la fiche de la compétition ${competNom}`}
      justifyContent="center"
    >
      {logo}
    </GridLink>
  );
}
