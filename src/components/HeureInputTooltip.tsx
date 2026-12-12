import { Tooltip } from '@mui/material';
import type { ReactElement } from 'react';

interface HeureInputTooltipProps {
  /** Tooltip element id, to reference from the input's aria-describedby while open. */
  id: string;
  /** Validation error; takes precedence over the preview and is styled/announced as an error. */
  errorText: string | null;
  /** Zone conversion preview ('' when none). */
  preview: string;
  children: ReactElement;
}

/**
 * Tooltip placed above an hour input, showing the validation error or the zone conversion preview,
 * so the field height never changes (the zone suggestion list opens below the input).
 * Open while `errorText ?? preview` is non-empty.
 */
export function HeureInputTooltip({ id, errorText, preview, children }: HeureInputTooltipProps) {
  const title = errorText ?? preview;
  const isError = errorText !== null;
  return (
    <Tooltip
      id={id}
      title={title}
      open={title !== ''}
      placement="top"
      arrow
      disableInteractive
      describeChild
      slotProps={{
        tooltip: {
          role: isError ? 'alert' : undefined,
          sx: isError ? { bgcolor: 'error.main', color: 'error.contrastText' } : undefined,
        },
        arrow: { sx: isError ? { color: 'error.main' } : undefined },
      }}
    >
      {children}
    </Tooltip>
  );
}
