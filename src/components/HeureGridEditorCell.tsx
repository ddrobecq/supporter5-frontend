import { Stack, TextField } from '@mui/material';
import { useId, useRef } from 'react';
import type { ChangeEvent, KeyboardEvent } from 'react';
import { toIsoDate } from './dateUtils';
import { HeureInputTooltip } from './HeureInputTooltip';
import { parseStrictHeure } from './heureUtils';
import { HeureZoneSuggestions } from './HeureZoneSuggestions';
import { useHeureZoneInput } from './useHeureZoneInput';

/** Validated change: Paris wall time 'HH:MM' ('' when cleared = unknown hour) and the number of days to add to the row's Paris date (0 when cleared). */
export interface HeureGridEdit {
  parisTime: string;
  dayShift: number;
}

/** `null` = valid but unchanged entry (the editor can simply be closed). */
export type HeureGridEditResult = HeureGridEdit | null;

interface HeureGridEditorCellProps {
  /** Stored value (Paris wall time, 'HH:MM' / 'HH:MM:SS' / empty / null). */
  value: unknown;
  /** Row date (Paris, 'YYYY-MM-DD'), used for the conversion to and from the user's zone. */
  date?: unknown;
  onCommit: (edit: HeureGridEditResult) => Promise<unknown> | void;
  onCancel: () => void;
  /** Validates then moves the editor to the adjacent row (the receiver saves `edit`). */
  onMoveVertical?: (direction: 'up' | 'down', edit: HeureGridEditResult) => Promise<unknown> | void;
  /** Validates then leaves with Tab (the receiver saves `edit`); without it, Tab just commits. */
  onTabOut?: (direction: 'next' | 'prev', edit: HeureGridEditResult) => void;
  width?: number;
}

/** Keys the Data Grid must never see while typing in the editor (Space navigates, Ctrl+A selects rows...). */
function isEditorKey(event: KeyboardEvent<HTMLElement>): boolean {
  if (event.altKey) return false;
  if (event.ctrlKey || event.metaKey) return /^[acvxyz]$/i.test(event.key);
  return true;
}

/**
 * Inline hour editor for grid cells. Edits in the user's time zone with an optional zone suffix
 * ('20h00 EST', zone list suggested), and hands the validated Paris time (plus date shift) to the caller.
 * An invalid entry keeps the editor open with the error in a tooltip; an emptied field saves an unknown hour ('').
 */
export function HeureGridEditorCell({
  value,
  date,
  onCommit,
  onCancel,
  onMoveVertical,
  onTabOut,
  width = 52,
}: HeureGridEditorCellProps) {
  const parisValue = parseStrictHeure(value === null || value === undefined ? '' : String(value));
  const parisDate = toIsoDate(date);
  const resultRef = useRef<HeureGridEditResult>(null);
  // Set once the edit has been handed over (commit / cancel / move): a later blur must not emit again.
  const doneRef = useRef(false);
  const heure = useHeureZoneInput({
    value: parisValue,
    date: parisDate,
    onCommit: (parisTime, { dayShift }) => {
      resultRef.current = { parisTime, dayShift };
    },
  });
  const { inputRef } = heure;
  const getInputElement = (): HTMLElement => inputRef.current ?? document.body;
  const tooltipId = useId();

  const focusInput = () => {
    inputRef.current?.focus();
  };

  /** Validates the text: the change to save (null = unchanged), or undefined when invalid (editor kept open). */
  const validate = (): HeureGridEditResult | undefined => {
    resultRef.current = null;
    if (!heure.commit()) {
      window.requestAnimationFrame(focusInput);
      return undefined;
    }
    return resultRef.current;
  };

  const commitIfValid = () => {
    if (doneRef.current) return;
    const edit = validate();
    if (edit === undefined) return;
    doneRef.current = true;
    void onCommit(edit);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (isEditorKey(event)) {
      event.stopPropagation();
    }
    // Zone list navigation / pick / close, AZERTY digit remap.
    if (heure.handleKeyDown(event)) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      doneRef.current = true;
      onCancel();
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      commitIfValid();
      return;
    }

    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      if (!onMoveVertical || doneRef.current) return;
      const edit = validate();
      if (edit === undefined) return;
      doneRef.current = true;
      void onMoveVertical(event.key === 'ArrowUp' ? 'up' : 'down', edit);
      return;
    }

    if (event.key === 'Tab') {
      event.preventDefault();
      if (!onTabOut) {
        commitIfValid();
        return;
      }
      if (doneRef.current) return;
      const edit = validate();
      if (edit === undefined) return;
      doneRef.current = true;
      onTabOut(event.shiftKey ? 'prev' : 'next', edit);
    }
  };

  const errorText = heure.error;
  const tooltipOpen = (errorText ?? heure.preview) !== '';

  return (
    <Stack
      direction="row"
      spacing={0}
      sx={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}
      onBlur={(event) => {
        const nextFocused = event.relatedTarget as Node | null;
        if (!event.currentTarget.contains(nextFocused)) {
          commitIfValid();
        }
      }}
    >
      <HeureInputTooltip id={tooltipId} errorText={errorText} preview={heure.preview}>
        <TextField
          inputRef={inputRef}
          value={heure.text}
          onChange={(event: ChangeEvent<HTMLInputElement>) => heure.handleChange(event)}
          onFocus={(event) => event.target.select()}
          autoFocus
          size="small"
          variant="outlined"
          error={errorText !== null}
          placeholder="HHhMM"
          slotProps={{
            htmlInput: {
              inputMode: 'numeric',
              autoComplete: 'off',
              'aria-label': 'Heure',
              'aria-invalid': errorText !== null,
              'aria-describedby': tooltipOpen ? tooltipId : undefined,
              ...heure.inputAria,
              style: { textAlign: 'center', padding: '2px 0', fontSize: '0.72rem' },
            },
          }}
          sx={{
            width,
            '& .MuiOutlinedInput-root': {
              height: 22,
              bgcolor: 'action.hover',
            },
            '& .MuiOutlinedInput-notchedOutline': {
              border: 0,
            },
            '& .MuiOutlinedInput-root:hover .MuiOutlinedInput-notchedOutline': {
              border: 0,
            },
            '& .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline': {
              border: 0,
            },
            '& .MuiOutlinedInput-root.Mui-error': {
              outline: '1px solid',
              outlineColor: 'error.main',
            },
          }}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={handleKeyDown}
        />
      </HeureInputTooltip>
      <HeureZoneSuggestions anchorEl={getInputElement} suggestions={heure.suggestions} />
    </Stack>
  );
}
