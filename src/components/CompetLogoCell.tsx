import EmojiEventsRoundedIcon from '@mui/icons-material/EmojiEventsRounded';
import { Box, Tooltip } from '@mui/material';
import { useEntityImage } from '../lib/useEntityImage';

/** Competition logo for match grids, with the competition name as tooltip. */
export function CompetLogoCell({ cocleunik, competNom }: { cocleunik: number; competNom: string }) {
  const { src } = useEntityImage('competition', cocleunik > 0 ? cocleunik : undefined);
  return (
    <Tooltip title={competNom} arrow>
      <Box sx={{ width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {src
          ? <Box component="img" src={src} alt={competNom} sx={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          : <EmojiEventsRoundedIcon sx={{ fontSize: 20, color: 'text.disabled' }} />}
      </Box>
    </Tooltip>
  );
}
