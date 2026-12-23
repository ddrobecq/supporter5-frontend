import { memo } from 'react'
import { Box, ButtonBase, Tooltip, useTheme } from '@mui/material'
import type { Theme } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { ClubIdentityInline } from '../../../components/ClubIdentityInline.tsx'
import { LAYOUT } from './tableauLayout.ts'
import type { TieLine, TieView } from './tableauTypes.ts'

interface TieBoxProps {
  tie: TieView
  supportedClubId: string
  highlight: boolean
  showIssues: boolean
  issueTexts: ReadonlyMap<string, string[]>
  variant: 'normal' | 'final' | 'third'
  onOpen: (rencontreId: number) => void
  /** Emphasizes the tie (e.g. the match selected in the calendar). */
  focused?: boolean
}

const GOLD = '#b8860b'
const ISSUE = '#c2410c'

function TieLineRow({ line, isFinal, supported, bad }: { line: TieLine; isFinal: boolean; supported: boolean; bad: boolean }) {
  const win = line.qualified
  const multiLeg = line.legs.length > 1
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 0.5,
        height: 28,
        px: 1,
        boxSizing: 'border-box',
        color: win || !line.clubName ? 'text.primary' : 'text.secondary',
        bgcolor: bad ? alpha(ISSUE, 0.12) : isFinal && win ? alpha(GOLD, 0.18) : undefined,
        '& + &': { borderTop: 1, borderColor: 'divider' },
      }}
    >
      <Box sx={{ flex: 1, minWidth: 0, display: 'flex' }}>
        <ClubIdentityInline
          clubId={line.clubId}
          clubName={line.clubName}
          size={18}
          linked={false}
          nameSx={{
            fontSize: 'inherit',
            lineHeight: 1.3,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            fontWeight: win ? 700 : 400,
            color: bad ? (t: Theme) => (t.palette.mode === 'dark' ? '#fdba74' : '#9a3412') : supported ? 'primary.main' : undefined,
          }}
        />
      </Box>
      {line.origin && (
        <Box component="span" sx={{ fontSize: 10, px: 0.75, py: '1px', borderRadius: '9px', bgcolor: 'action.selected', whiteSpace: 'nowrap' }}>
          {line.origin}
        </Box>
      )}
      <Box component="span" sx={{ width: 26, flexShrink: 0, textAlign: 'center', fontSize: 11, color: 'text.secondary' }}>
        {line.tab !== null ? `(${line.tab})` : ''}
      </Box>
      {multiLeg &&
        line.legs.map((leg, i) => (
          <Box key={i} component="span" sx={{ width: 18, flexShrink: 0, textAlign: 'center', fontSize: 12, color: 'text.secondary' }}>
            {leg}
          </Box>
        ))}
      {line.agg !== null && (
        <Box component="span" sx={{ minWidth: 18, flexShrink: 0, textAlign: 'right', fontWeight: 700 }}>
          {line.agg}
        </Box>
      )}
    </Box>
  )
}

function TieBoxBase({ tie, supportedClubId, highlight, showIssues, issueTexts, variant, onOpen, focused = false }: TieBoxProps) {
  const theme = useTheme()
  const supported = highlight && tie.lines.some((l) => l.clubId === supportedClubId)
  const bad = showIssues && (tie.hasIssue || tie.lines.some((l) => l.issue !== null))
  const isFinal = variant === 'final'
  const issueText = bad
    ? [...new Set([...(issueTexts.get(tie.key) ?? []), ...tie.lines.flatMap((l) => (l.issue ? [l.issue] : []))])].join('\n')
    : ''
  const rencontreId = tie.lastRencontreId

  let borderColor = 'divider'
  let boxShadow: string | undefined
  if (isFinal) {
    borderColor = GOLD
    boxShadow = `0 4px 14px ${GOLD}33`
  }
  if (supported) {
    borderColor = 'primary.main'
    boxShadow = `0 0 0 2px ${theme.palette.primary.main}40`
  }
  if (focused) {
    borderColor = 'secondary.main'
    boxShadow = `0 0 0 3px ${theme.palette.secondary.main}66, 0 4px 14px ${theme.palette.secondary.main}55`
  }
  if (bad) {
    borderColor = ISSUE
    boxShadow = `0 0 0 2px ${ISSUE}40`
  }

  const content = (
    <ButtonBase
      data-tie-key={tie.key}
      aria-disabled={rencontreId === null}
      disableRipple={rencontreId === null}
      onClick={() => {
        if (rencontreId !== null) onOpen(rencontreId)
      }}
      aria-label={`${tie.lines[0].clubName} - ${tie.lines[1].clubName}`}
      sx={{
        display: 'block',
        width: '100%',
        height: LAYOUT.BOX_H,
        textAlign: 'left',
        boxSizing: 'border-box',
        bgcolor: 'background.paper',
        border: isFinal || focused ? 2 : 1,
        borderColor,
        borderRadius: '6px',
        fontSize: 13,
        overflow: 'hidden',
        cursor: rencontreId === null ? 'default' : 'pointer',
        boxShadow,
      }}
    >
      {tie.lines.map((line, i) => (
        <TieLineRow
          key={i}
          line={line}
          isFinal={isFinal}
          supported={supported && line.clubId === supportedClubId}
          bad={bad && line.issue !== null}
        />
      ))}
    </ButtonBase>
  )

  return issueText ? (
    <Tooltip title={<span style={{ whiteSpace: 'pre-line' }}>{issueText}</span>}>{content}</Tooltip>
  ) : (
    content
  )
}

export const TieBox = memo(TieBoxBase)
