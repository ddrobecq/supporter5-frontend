import EmojiEventsRoundedIcon from '@mui/icons-material/EmojiEventsRounded'
import { Box, Typography } from '@mui/material'
import { useEntityImage } from '../../../lib/useEntityImage'

interface TrophyBadgeProps {
  idEpreuve: number
  winnerName: string | null
}

export function TrophyBadge({ idEpreuve, winnerName }: TrophyBadgeProps) {
  const { src } = useEntityImage('epreuve', idEpreuve)
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 0.25, textAlign: 'center', height: '100%' }}>
      {src ? (
        <Box component="img" src={src} alt="" sx={{ height: 104, maxWidth: 150, objectFit: 'contain' }} />
      ) : (
        <EmojiEventsRoundedIcon sx={{ fontSize: 72, color: '#b8860b' }} />
      )}
      <Typography sx={{ fontSize: 11, letterSpacing: '.08em', textTransform: 'uppercase', color: '#8a6408', fontWeight: 700 }}>
        Vainqueur
      </Typography>
      <Typography sx={{ fontSize: 18, fontWeight: 700, color: winnerName ? 'text.primary' : 'text.secondary' }}>
        {winnerName ?? 'À désigner'}
      </Typography>
    </Box>
  )
}
