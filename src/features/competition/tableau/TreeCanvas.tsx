import { useMemo } from 'react'
import { Box, ButtonBase, Typography } from '@mui/material'
import type { SxProps, Theme } from '@mui/material'
import { TieBox } from './TieBox.tsx'
import { LAYOUT, layoutTree } from './tableauLayout.ts'
import type { TreeStage } from './tableauTypes.ts'
import { TrophyBadge } from './TrophyBadge.tsx'

interface TreeCanvasProps {
  stage: TreeStage
  startDepth?: number
  zoom: number
  highlight: boolean
  showIssues: boolean
  issueTexts: ReadonlyMap<string, string[]>
  supportedClubId: string
  idEpreuve: number
  onOpenRencontre: (id: number) => void
  onOpenTour?: (tourId: number) => void
  focusedTieKey?: string | null
}

const LINE_COLOR = '#9aa7b6'
const LINE_WIDTH = 1.5

const labelSx = {
  position: 'absolute',
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: '.06em',
  textTransform: 'uppercase',
  color: 'text.secondary',
  textAlign: 'center',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
} as const

interface TourTitleProps {
  label: string
  tourId: number | null
  onOpenTour?: (tourId: number) => void
  sx: SxProps<Theme>
}

/** Column title; a button opening the tour only when a handler and a tour id are available. */
function TourTitle({ label, tourId, onOpenTour, sx }: TourTitleProps) {
  if (!onOpenTour || tourId === null) return <Box sx={sx}>{label}</Box>
  return (
    <ButtonBase
      onClick={() => onOpenTour(tourId)}
      aria-label={`Ouvrir le tour ${label}`}
      sx={[{ display: 'block', fontFamily: 'inherit', '&:hover, &:focus-visible': { textDecoration: 'underline' }, '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 } }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      {label}
    </ButtonBase>
  )
}

export function TreeCanvas({ stage, startDepth, zoom, highlight, showIssues, issueTexts, supportedClubId, idEpreuve, onOpenRencontre, onOpenTour, focusedTieKey = null }: TreeCanvasProps) {
  const layout = useMemo(() => layoutTree(stage, { startDepth }), [stage, startDepth])

  return (
    <Box>
      <Box sx={{ overflowX: 'auto', pb: 1 }}>
        <Box sx={{ width: layout.width * zoom, mx: 'auto' }}>
        <Box sx={{ position: 'relative', width: layout.width, height: layout.height, zoom }}>
          {layout.titles.map((t, i) => (
            <TourTitle
              key={i}
              label={t.label}
              tourId={t.tourId}
              onOpenTour={onOpenTour}
              sx={{ ...labelSx, top: 0, left: t.x, width: LAYOUT.BOX_W, height: 24, lineHeight: '24px' }}
            />
          ))}
          {layout.lines.map((l, i) => (
            <Box
              key={i}
              sx={{
                position: 'absolute',
                left: l.x,
                top: l.y,
                width: l.w,
                height: l.h,
                [l.h === 0 ? 'borderTop' : 'borderLeft']: `${LINE_WIDTH}px solid ${LINE_COLOR}`,
              }}
            />
          ))}
          {layout.trophy && (
            <Box sx={{ position: 'absolute', left: layout.trophy.x, top: layout.trophy.y, width: LAYOUT.BOX_W, height: LAYOUT.TROPHY_H - 30 }}>
              <TrophyBadge idEpreuve={idEpreuve} winnerName={stage.winner?.name ?? null} />
            </Box>
          )}
          {layout.boxes.map((b) => (
            <Box key={b.tie.key} sx={{ position: 'absolute', left: b.x, top: b.y, width: LAYOUT.BOX_W }}>
              {b.title && (
                <TourTitle
                  label={b.title}
                  tourId={b.titleTourId}
                  onOpenTour={onOpenTour}
                  sx={{
                    ...labelSx,
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: -24,
                    color: b.variant === 'final' ? (t: Theme) => (t.palette.mode === 'dark' ? '#e0b84a' : '#8a6408') : 'text.secondary',
                    fontSize: b.variant === 'final' ? 13 : 11,
                  }}
                />
              )}
              <TieBox
                tie={b.tie}
                supportedClubId={supportedClubId}
                highlight={highlight}
                showIssues={showIssues}
                issueTexts={issueTexts}
                variant={b.variant}
                onOpen={onOpenRencontre}
                focused={b.tie.key === focusedTieKey}
              />
            </Box>
          ))}
        </Box>
        </Box>
      </Box>
      {stage.outside.length > 0 && (
        <Box sx={{ mt: 2 }}>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            Hors tableau
          </Typography>
          {stage.outside.map((group, i) => (
            <Box key={`${i}-${group.tourNom}`} sx={{ mb: 1.5 }}>
              <Typography variant="caption" color="text.secondary">
                {group.tourNom}
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 0.5 }}>
                {group.ties.map((tie) => (
                  <Box key={tie.key} sx={{ width: LAYOUT.BOX_W }}>
                    <TieBox
                      tie={tie}
                      supportedClubId={supportedClubId}
                      highlight={highlight}
                      showIssues={showIssues}
                      issueTexts={issueTexts}
                      variant="normal"
                      onOpen={onOpenRencontre}
                      focused={tie.key === focusedTieKey}
                    />
                  </Box>
                ))}
              </Box>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  )
}
