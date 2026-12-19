import { useMemo } from 'react';
import type { GridColDef } from '@mui/x-data-grid';
import { buildMatchGridColumns } from '../../components/matchGridColumns';
import { canEditScore } from '../../lib/matchStatus';
import type { CalendrierRowEditing } from './useCalendrierRowEditing';
import type { CalendrierRow } from './types';

export interface CalendrierColumnsOptions {
  readOnly: boolean;
  editing: CalendrierRowEditing;
  openClub: (clubId: string, clubName: string) => void;
}

/** Calendar grid columns: editable status / time / score in admin mode, read-only in public mode. */
export function useCalendrierColumns({
  readOnly,
  editing,
  openClub,
}: CalendrierColumnsOptions): GridColDef<CalendrierRow>[] {
  const {
    editingStatusRowId,
    statusDraft,
    editingHeureRowId,
    editingScoreRowId,
    scoreDraft,
    handlers: gridHandlers,
  } = editing;

  return useMemo<GridColDef<CalendrierRow>[]>(() => buildMatchGridColumns({
    status: readOnly ? { mode: 'readonly' } : {
      editingRowId: editingStatusRowId,
      draftValue: statusDraft,
      onStartEdit: gridHandlers.startStatusEdit,
      onDraftChange: (row, nextValue) => gridHandlers.updateStatusDraft(row.RECLEUNIK, nextValue),
      onCommit: gridHandlers.commitStatusEdit,
      onCancel: gridHandlers.cancelStatusEdit,
      onTabOut: gridHandlers.handleStatusTabOut,
      sortable: true,
    },
    heure: readOnly ? { mode: 'readonly' } : {
      editingRowId: editingHeureRowId,
      onStartEdit: gridHandlers.startHeureEdit,
      onCommit: gridHandlers.commitHeureEdit,
      onCancel: gridHandlers.cancelHeureEdit,
      onMoveVertical: gridHandlers.moveHeureEditToAdjacentRow,
      onTabOut: gridHandlers.handleHeureTabOut,
      sortable: true,
    },
    score: readOnly ? { mode: 'readonly' } : {
      editingRowId: editingScoreRowId,
      draft: scoreDraft,
      canEdit: (row) => canEditScore(Number(row.ETAT)),
      onStartEdit: gridHandlers.startScoreEdit,
      onDraftChange: (row, patch) => gridHandlers.updateScoreDraft(row.RECLEUNIK, patch),
      onUserInput: (row) => gridHandlers.setRowModifiedFlag(row.RECLEUNIK, true),
      onCommit: gridHandlers.commitScoreEdit,
      onCancel: gridHandlers.cancelScoreEdit,
      onMoveVertical: gridHandlers.moveScoreEditToAdjacentRow,
      onTabOut: gridHandlers.handleScoreTabOut,
    },
    onClubClick: openClub,
  }), [editingHeureRowId, editingScoreRowId, editingStatusRowId, gridHandlers, openClub, readOnly, scoreDraft, statusDraft]);
}
