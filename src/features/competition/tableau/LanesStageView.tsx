import { Box, Link, Paper, Typography } from '@mui/material'
import { LeagueStageView } from './LeagueStageView.tsx'
import { LAYOUT } from './tableauLayout.ts'
import type { LanesStage } from './tableauTypes.ts'
import { TieBox } from './TieBox.tsx'
import { TreeCanvas } from './TreeCanvas.tsx'

interface LanesStageViewProps {
  stage: LanesStage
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

export function LanesStageView({ stage, zoom, highlight, showIssues, issueTexts, supportedClubId, idEpreuve, onOpenRencontre, onOpenTour, focusedTieKey = null }: LanesStageViewProps) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {stage.lanes.map(({ league, finalTree, barrage }) => (
        <Paper key={league.tourId} variant="outlined" sx={{ p: 2 }}>
          <Typography variant="h6" component="h3" sx={{ mb: 1.5 }}>
            {league.title}
          </Typography>
          <LeagueStageView
            stage={{ ...league, final: false }}
            highlight={highlight}
            supportedClubId={supportedClubId}
            idEpreuve={idEpreuve}
          />
          {barrage && (
            <Box sx={{ mt: 3 }}>
              {onOpenTour && barrage.ties.length > 0 ? (
                <Link
                  component="button"
                  type="button"
                  variant="subtitle2"
                  color="inherit"
                  underline="hover"
                  onClick={() => onOpenTour(barrage.ties[0].tourId)}
                  aria-label={`Ouvrir le tour ${barrage.title}`}
                  sx={{ display: 'block' }}
                >
                  {barrage.title}
                </Link>
              ) : (
                <Typography variant="subtitle2">{barrage.title}</Typography>
              )}
              <Typography variant="caption" color="text.secondary">
                Entre {barrage.between[0]} et {barrage.between[1]}
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
                {barrage.ties.map((tie) => (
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
          )}
          {finalTree && (
            <Box sx={{ mt: 3 }}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                Phase finale
              </Typography>
              <TreeCanvas
                stage={finalTree}
                zoom={zoom}
                highlight={highlight}
                showIssues={showIssues}
                issueTexts={issueTexts}
                supportedClubId={supportedClubId}
                idEpreuve={idEpreuve}
                onOpenRencontre={onOpenRencontre}
                onOpenTour={onOpenTour}
                focusedTieKey={focusedTieKey}
              />
            </Box>
          )}
        </Paper>
      ))}
    </Box>
  )
}
