import { Box } from '@mui/material';
import type { ReactNode } from 'react';
import { ClubCell } from './ClubCell';
import { formatDateShort } from './dateUtils';
import { getUserRowDateTime } from './userRowDateTime';
import type { MatchGridBaseRow } from './matchGridColumns';
import { useEntityOpener } from '../lib/useEntityOpener';
import { useGridLinkClick } from './useGridLinkClick';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

interface GridLinkProps {
  onOpen: () => void;
  ariaLabel: string;
  /** Delay the single click so that a double-click on the row can cancel it (default true). */
  delayed?: boolean;
  justifyContent?: 'flex-start' | 'center' | 'flex-end';
  children: ReactNode;
}

/** Link button filling a grid cell, styled like ClubCell (inherited color, underline on hover). */
export function GridLink({ onOpen, ariaLabel, delayed = true, justifyContent = 'flex-start', children }: GridLinkProps) {
  const { handleClick, handleKeyDown } = useGridLinkClick(onOpen, delayed);
  return (
    <Box
      component="button"
      type="button"
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      aria-label={ariaLabel}
      sx={{
        width: '100%',
        minWidth: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent,
        border: 0,
        p: 0,
        m: 0,
        bgcolor: 'transparent',
        color: 'inherit',
        font: 'inherit',
        textAlign: 'inherit',
        cursor: 'pointer',
        '&:hover': { textDecoration: 'underline' },
      }}
    >
      {children}
    </Box>
  );
}

interface MatchClubLinkCellProps {
  row: MatchGridBaseRow;
  side: 'home' | 'away';
}

/** Club of a match side; opens the club record when the club is known. */
export function MatchClubLinkCell({ row, side }: MatchClubLinkCellProps) {
  const { openEntity } = useEntityOpener();
  const isHome = side === 'home';
  const clubId = String((isHome ? row.DOMICILE : row.EXTERIEUR) ?? '');
  const clubName = String((isHome ? row.DOMICILE_NOM : row.EXTERIEUR_NOM) ?? '');
  const source = String((isHome ? row.PADOMSource : row.PAEXTSource) ?? '');
  const qualified = Number((isHome ? row.DOM_QUALIFIE : row.EXT_QUALIFIE) ?? 0) === 1;
  return (
    <ClubCell
      clubId={clubId}
      clubName={clubName}
      alignRight={isHome}
      italic={source.trim().length > 0 && clubId.trim().length === 0}
      bold={qualified}
      onClick={clubId.trim() ? () => openEntity('club', clubId.trim(), clubName) : undefined}
    />
  );
}

/** Date cell content (rendered by the caller) opening the Calendrier on the row's user-zone day. */
export function MatchDateLinkCell({ row, children }: { row: MatchGridBaseRow; children: ReactNode }) {
  const { openCalendrier } = useEntityOpener();
  const isoDate = getUserRowDateTime(row).date;
  if (!ISO_DATE_PATTERN.test(isoDate)) {
    return <>{children}</>;
  }
  return (
    <GridLink onOpen={() => openCalendrier(isoDate)} ariaLabel={`Ouvrir le calendrier du ${formatDateShort(isoDate)}`}>
      {children}
    </GridLink>
  );
}

/** Circumstance text opening the competition record when the row carries its competition id. */
export function MatchCircLinkCell({ row, text }: { row: MatchGridBaseRow; text: string }) {
  const { openEntity } = useEntityOpener();
  const competitionId = Number(row.COCLEUNIK ?? 0);
  const content = <Box component="span" sx={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{text}</Box>;
  if (!Number.isInteger(competitionId) || competitionId <= 0) {
    return content;
  }
  return (
    <GridLink onOpen={() => openEntity('competition', competitionId, text || 'Compétition')} ariaLabel={`Ouvrir la fiche de la compétition ${text}`}>
      {content}
    </GridLink>
  );
}

/** Read-only score opening the match record on a single click. */
export function MatchScoreLinkCell({ row, children }: { row: MatchGridBaseRow; children: ReactNode }) {
  const { openEntity } = useEntityOpener();
  const matchId = String(row.RECLEUNIK ?? '').trim();
  if (!matchId) {
    return <>{children}</>;
  }
  const label = [row.DOMICILE_NOM, row.EXTERIEUR_NOM].map((name) => String(name ?? '').trim()).filter(Boolean).join(' - ');
  return (
    <GridLink
      onOpen={() => openEntity('rencontre', matchId, label || 'Rencontre')}
      ariaLabel={`Ouvrir la fiche de la rencontre${label ? ` ${label}` : ''}`}
      delayed={false}
      justifyContent="center"
    >
      {children}
    </GridLink>
  );
}
