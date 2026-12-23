import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Alert,
  Box,
  CircularProgress,
  FormControlLabel,
  Checkbox,
  MenuItem,
  Paper,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import { entityPath } from '../../../lib/entityNavigation'
import { isAbortError } from '../../../lib/httpErrors'
import { LanesStageView } from './LanesStageView.tsx'
import { LeagueStageView } from './LeagueStageView.tsx'
import { fetchCompetitionTableau } from './tableauApi.ts'
import type { CompetitionTableau, Stage, TieView, TreeNode, TreeStage } from './tableauTypes.ts'
import { TreeCanvas } from './TreeCanvas.tsx'

interface CompetitionTableauViewProps {
  competitionId: string | number
  showIssues: boolean
  onOpenTour?: (tourId: number) => void
  /** Changing this value re-fetches the data. */
  reloadKey?: number
  /** Tie to emphasize and scroll into the center of the view: tour and both club ids, in any order. */
  focus?: { tourId: number; clubIds: [string, string] }
}

const ZOOMS = [60, 80, 100] as const
const MIN_ROUNDS_FOR_FILTER = 4

function nodeTies(node: TreeNode): TieView[] {
  return [node.tie, ...node.kids.flatMap((k) => (k ? nodeTies(k) : []))]
}

function treeTies(stage: TreeStage): TieView[] {
  return [
    ...stage.roots.flatMap(nodeTies),
    ...(stage.third ? [stage.third] : []),
    ...stage.outside.flatMap((o) => o.ties),
  ]
}

function stageTies(stage: Stage): TieView[] {
  if (stage.kind === 'tree') return treeTies(stage)
  if (stage.kind === 'lanes') {
    return stage.lanes.flatMap((lane) => [...(lane.finalTree ? treeTies(lane.finalTree) : []), ...(lane.barrage?.ties ?? [])])
  }
  return []
}

/** Key of the tie of `tourId` opposing both clubs (in any order), or null. Empty club ids never match. */
function findTieKey(data: CompetitionTableau, tourId: number, clubA: string, clubB: string): string | null {
  if (!clubA || !clubB) return null
  for (const stage of data.stages) {
    const found = stageTies(stage).find((tie) => {
      if (tie.tourId !== tourId) return false
      const [x, y] = tie.lines.map((l) => l.clubId.trim())
      return (x === clubA && y === clubB) || (x === clubB && y === clubA)
    })
    if (found) return found.key
  }
  return null
}

function isScrollable(overflow: string): boolean {
  return overflow === 'auto' || overflow === 'scroll'
}

/**
 * Centers `el` in each scrollable ancestor up to the first scrollable ancestor outside `container`.
 * Scroll offsets are set manually so that the window itself never scrolls.
 */
function centerInScrollAncestors(el: HTMLElement, container: HTMLElement): void {
  let passedContainer = false
  for (let node = el.parentElement; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
    if (node === container) passedContainer = true
    const style = window.getComputedStyle(node)
    const scrollX = isScrollable(style.overflowX) && node.scrollWidth > node.clientWidth
    const scrollY = isScrollable(style.overflowY) && node.scrollHeight > node.clientHeight
    if (!scrollX && !scrollY) continue
    const elRect = el.getBoundingClientRect()
    const nodeRect = node.getBoundingClientRect()
    if (scrollX) {
      node.scrollLeft += elRect.left + elRect.width / 2 - (nodeRect.left + node.clientLeft + node.clientWidth / 2)
    }
    if (scrollY) {
      node.scrollTop += elRect.top + elRect.height / 2 - (nodeRect.top + node.clientTop + node.clientHeight / 2)
    }
    if (passedContainer && node !== container) return
  }
}

function stageClubNames(stage: Stage): { id: string; name: string }[] {
  if (stage.kind === 'league') {
    return stage.groups.flatMap((g) => g.rows.map((r) => ({ id: r.clubId, name: r.clubName })))
  }
  if (stage.kind === 'tree') {
    return treeTies(stage).flatMap((t) => t.lines.map((l) => ({ id: l.clubId, name: l.clubName })))
  }
  return stage.lanes.flatMap((lane) => [
    ...stageClubNames(lane.league),
    ...(lane.finalTree ? stageClubNames(lane.finalTree) : []),
    ...(lane.barrage ? lane.barrage.ties.flatMap((t) => t.lines.map((l) => ({ id: l.clubId, name: l.clubName }))) : []),
  ])
}

function findClubName(data: CompetitionTableau): string | null {
  for (const stage of data.stages) {
    const found = stageClubNames(stage).find((c) => c.id === data.supportedClubId && c.name)
    if (found) return found.name
  }
  return null
}

function stageTitle(stage: Stage): string {
  if (stage.kind === 'lanes') return 'Ligues parallèles'
  return stage.title
}

function TableauContent({ competitionId, showIssues, onOpenTour, reloadKey, focus }: CompetitionTableauViewProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const [data, setData] = useState<CompetitionTableau | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [zoom, setZoom] = useState<number>(100)
  const [highlight, setHighlight] = useState(true)
  const [startDepth, setStartDepth] = useState<number | undefined>(undefined)
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetchCompetitionTableau(competitionId, controller.signal)
      .then((result) => {
        setData(result)
        setError(null)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (isAbortError(err)) return
        setError('Impossible de charger le tableau. Veuillez réessayer plus tard.')
        setLoading(false)
      })
    return () => controller.abort()
  }, [competitionId, reloadKey])

  const onOpenRencontre = useCallback(
    (id: number) => navigate(entityPath('rencontre', id, location.pathname)),
    [navigate, location.pathname],
  )

  const clubName = useMemo(() => (data ? findClubName(data) : null), [data])
  const filterStage = useMemo(
    () =>
      data?.stages.find((s): s is TreeStage => s.kind === 'tree' && s.centered && s.rounds.length >= MIN_ROUNDS_FOR_FILTER) ?? null,
    [data],
  )

  const focusTourId = focus?.tourId
  const focusClubA = focus?.clubIds[0].trim() ?? ''
  const focusClubB = focus?.clubIds[1].trim() ?? ''
  const focusedTieKey = useMemo(
    () => (data && focusTourId !== undefined ? findTieKey(data, focusTourId, focusClubA, focusClubB) : null),
    [data, focusTourId, focusClubA, focusClubB],
  )

  useEffect(() => {
    const container = containerRef.current
    if (!container || focusedTieKey === null) return
    const el = container.querySelector<HTMLElement>(`[data-tie-key="${CSS.escape(focusedTieKey)}"]`)
    if (el) centerInScrollAncestors(el, container)
  }, [data, focusedTieKey, zoom, startDepth])

  const issueTexts = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const issue of data?.issues ?? []) {
      if (issue.tieKey === null) continue
      map.set(issue.tieKey, [...(map.get(issue.tieKey) ?? []), issue.text])
    }
    return map
  }, [data])

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
        <CircularProgress aria-label="Chargement du tableau" />
      </Box>
    )
  }
  if (error) return <Alert severity="error">{error}</Alert>
  if (!data || data.stages.length === 0) {
    return <Typography color="text.secondary">Aucun tour à afficher pour cette compétition.</Typography>
  }

  const { idEpreuve } = data.competition
  const supportedClubId = data.supportedClubId
  const lastLevel = filterStage ? filterStage.rounds.length - 1 : 0

  return (
    <Box ref={containerRef} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={zoom}
          onChange={(_, value: number | null) => {
            if (value !== null) setZoom(value)
          }}
          aria-label="Zoom"
        >
          {ZOOMS.map((z) => (
            <ToggleButton key={z} value={z}>
              {z} %
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        {clubName && (
          <FormControlLabel
            control={<Checkbox checked={highlight} onChange={(e) => setHighlight(e.target.checked)} />}
            label={`Surligner le parcours de ${clubName}`}
          />
        )}
        {filterStage && (
          <TextField
            select
            size="small"
            label="À partir de"
            value={startDepth ?? lastLevel}
            onChange={(e) => setStartDepth(Number(e.target.value))}
            sx={{ minWidth: 180 }}
          >
            {filterStage.rounds.slice(0, lastLevel).map((round, level) => (
              <MenuItem key={round.tourId} value={lastLevel - level}>
                {round.nom}
              </MenuItem>
            ))}
          </TextField>
        )}
      </Box>

      {showIssues && data.issues.length > 0 && (
        <Alert severity="warning">
          <Typography variant="subtitle2">{`Incohérences détectées (${data.issues.length})`}</Typography>
          <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
            {data.issues.map((issue, i) => (
              <li key={i}>{issue.text}</li>
            ))}
          </Box>
        </Alert>
      )}

      {data.stages.map((stage, index) => (
        <Fragment key={index}>
          {index > 0 && (
            <Box sx={{ display: 'flex', justifyContent: 'center', color: 'text.secondary' }} aria-hidden>
              <ArrowDownwardIcon />
            </Box>
          )}
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
              <Box
                component="span"
                sx={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  bgcolor: 'primary.main',
                  color: 'primary.contrastText',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: 14,
                }}
              >
                {index + 1}
              </Box>
              <Typography variant="h6" component="h2">
                {stageTitle(stage)}
              </Typography>
            </Box>
            {stage.kind === 'league' && (
              <LeagueStageView stage={stage} highlight={highlight} supportedClubId={supportedClubId} idEpreuve={idEpreuve} />
            )}
            {stage.kind === 'tree' && (
              <TreeCanvas
                stage={stage}
                startDepth={stage === filterStage ? startDepth : undefined}
                zoom={zoom / 100}
                highlight={highlight}
                showIssues={showIssues}
                issueTexts={issueTexts}
                supportedClubId={supportedClubId}
                idEpreuve={idEpreuve}
                onOpenRencontre={onOpenRencontre}
                onOpenTour={onOpenTour}
                focusedTieKey={focusedTieKey}
              />
            )}
            {stage.kind === 'lanes' && (
              <LanesStageView
                stage={stage}
                zoom={zoom / 100}
                highlight={highlight}
                showIssues={showIssues}
                issueTexts={issueTexts}
                supportedClubId={supportedClubId}
                idEpreuve={idEpreuve}
                onOpenRencontre={onOpenRencontre}
                onOpenTour={onOpenTour}
                focusedTieKey={focusedTieKey}
              />
            )}
          </Paper>
        </Fragment>
      ))}
    </Box>
  )
}

/** Keyed by competition so that loading and filter state restart when the competition changes. */
export function CompetitionTableauView(props: CompetitionTableauViewProps) {
  return <TableauContent key={props.competitionId} {...props} />
}
