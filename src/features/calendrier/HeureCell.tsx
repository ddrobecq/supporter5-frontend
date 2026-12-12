import { Box } from '@mui/material';
import { HeureGridEditorCell } from '../../components/HeureGridEditorCell';
import type { HeureGridEditResult } from '../../components/HeureGridEditorCell';
import { formatUserHeure } from '../../components/heureTimeZone';

export interface HeureCellProps {
  /** DB hour (Paris wall time). */
  value: unknown;
  /** Related DB date (Paris), used for the conversion to the user's zone. */
  date?: unknown;
  isEditing: boolean;
  onStartEdit: () => void;
  onCommit: (edit: HeureGridEditResult) => Promise<unknown> | void;
  onCancel: () => void;
  onMoveVertical: (direction: 'up' | 'down', edit: HeureGridEditResult) => Promise<unknown> | void;
  onTabOut?: (direction: 'next' | 'prev', edit: HeureGridEditResult) => void;
}

export function HeureCell({ value, date, isEditing, onStartEdit, onCommit, onCancel, onMoveVertical, onTabOut }: HeureCellProps) {
  if (isEditing) {
    return (
      <HeureGridEditorCell
        value={value}
        date={date}
        onCommit={onCommit}
        onCancel={onCancel}
        onMoveVertical={onMoveVertical}
        onTabOut={onTabOut}
        width={52}
      />
    );
  }

  return (
    <Box
      sx={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        fontVariantNumeric: 'tabular-nums',
        cursor: 'text',
      }}
      onClick={(event) => {
        event.stopPropagation();
        onStartEdit();
      }}
    >
      {formatUserHeure({ date, time: value }).label}
    </Box>
  );
}
