import { useMemo, useState } from 'react'
import { Box, Button, Chip, Paper, Typography } from '@mui/material'
import type { LeagueRow, LeagueStage } from './tableauTypes.ts'
import { TrophyBadge } from './TrophyBadge.tsx'

interface LeagueStageViewProps {
  stage: LeagueStage
  highlight: boolean
  supportedClubId: string
  idEpreuve: number
}

const BIG_LEAGUE = 20
const ZONE_PREVIEW_ROWS = 5

function QualifChip({ qualif }: { qualif: NonNullable<LeagueRow['qualif']> }) {
  const color = qualif.couleur
  return (
    <Chip
      size="small"
      label={qualif.abrege}
      title={qualif.libelle}
      sx={
        color
          ? { bgcolor: color, color: (t) => t.palette.getContrastText(color), fontWeight: 700, height: 20 }
          : { fontWeight: 700, height: 20 }
      }
    />
  )
}

function RowLine({ row, supported }: { row: LeagueRow; supported: boolean }) {
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        px: 1.5,
        py: 0.5,
        fontSize: 13,
        '& + &': { borderTop: 1, borderColor: 'divider' },
        color: supported ? 'primary.main' : 'text.primary',
        fontWeight: supported ? 700 : 400,
      }}
    >
      <Box component="span" sx={{ width: 24, textAlign: 'right', color: 'text.secondary' }}>
        {row.rang}
      </Box>
      <Box component="span" sx={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {row.clubName}
      </Box>
      {row.origin && (
        <Box component="span" sx={{ fontSize: 10, px: 0.75, py: '1px', borderRadius: '9px', bgcolor: 'action.selected', whiteSpace: 'nowrap' }}>
          {row.origin}
        </Box>
      )}
      <Box component="span" sx={{ width: 32, textAlign: 'right', fontWeight: 700 }} title="Points">
        {row.pts}
      </Box>
      <Box component="span" sx={{ width: 36, textAlign: 'right', color: 'text.secondary' }} title="Différence de buts">
        {row.diff > 0 ? `+${row.diff}` : row.diff}
      </Box>
      <Box sx={{ width: 44, display: 'flex', justifyContent: 'flex-end' }}>{row.qualif && <QualifChip qualif={row.qualif} />}</Box>
    </Box>
  )
}

function GroupCard({ title, subtitle, rows, highlight, supportedClubId }: { title: string; subtitle?: string; rows: LeagueRow[]; highlight: boolean; supportedClubId: string }) {
  return (
    <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
      <Box sx={{ px: 1.5, py: 0.75, bgcolor: 'action.hover', display: 'flex', justifyContent: 'space-between', gap: 1 }}>
        <Typography variant="subtitle2">{title}</Typography>
        {subtitle && (
          <Typography variant="caption" color="text.secondary">
            {subtitle}
          </Typography>
        )}
      </Box>
      {rows.map((row) => (
        <RowLine key={row.clubId} row={row} supported={highlight && row.clubId === supportedClubId} />
      ))}
    </Paper>
  )
}

export function LeagueStageView({ stage, highlight, supportedClubId, idEpreuve }: LeagueStageViewProps) {
  const [full, setFull] = useState(false)
  const sortedGroups = useMemo(
    () => [...stage.groups].sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true })),
    [stage.groups],
  )
  const single =stage.groups.length === 1 ? stage.groups[0] : null
  const zoned = single !== null && single.rows.length > BIG_LEAGUE && stage.zones.length > 0

  return (
    <Box>
      {stage.final && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mb: 2 }}>
          <TrophyBadge idEpreuve={idEpreuve} winnerName={stage.winner?.name ?? null} />
        </Box>
      )}
      {zoned && single && !full ? (
        <>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(auto-fill, minmax(380px, 1fr))' } }}>
            {stage.zones.map((zone) => {
              const rows = single.rows.filter((r) => r.rang >= zone.min && r.rang <= zone.max)
              return (
                <GroupCard
                  key={`${zone.min}-${zone.max}`}
                  title={`${zone.abrege} - ${zone.libelle}`}
                  subtitle={`${zone.min} à ${zone.max}`}
                  rows={rows.slice(0, ZONE_PREVIEW_ROWS)}
                  highlight={highlight}
                  supportedClubId={supportedClubId}
                />
              )
            })}
          </Box>
          <Button sx={{ mt: 2 }} variant="outlined" onClick={() => setFull(true)}>
            Classement complet
          </Button>
        </>
      ) : (
        <>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(auto-fill, minmax(380px, 1fr))' } }}>
            {sortedGroups.map((g) => (
              <GroupCard key={g.name} title={g.name} rows={g.rows} highlight={highlight} supportedClubId={supportedClubId} />
            ))}
          </Box>
          {zoned && (
            <Button sx={{ mt: 2 }} variant="outlined" onClick={() => setFull(false)}>
              Vue par zones
            </Button>
          )}
        </>
      )}
    </Box>
  )
}
