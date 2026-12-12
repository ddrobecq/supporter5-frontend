/**
 * Canonical component for all time input fields in the app.
 * ALL hour/time fields MUST use this component to centralize future changes
 * (display format, validation, time zones, etc.).
 *
 * Stored value: Europe/Paris wall time "HH:MM" (e.g. "14:30"), or '' when unknown.
 * The field shows and edits the hour in the browser's time zone ("HHhMM", e.g. "14h30").
 * An optional zone suffix can be typed after a space ("20h00 EST", "20h00 UTC-5"): a zone list
 * is suggested, and the conversion to Paris time (or the validation error) is shown in a tooltip
 * above the field, so its height never changes.
 * The value is emitted on validation only (Enter or blur), converted to Paris time, with the
 * shift to apply to the related date when the conversion crosses midnight.
 * Interaction logic lives in useHeureZoneInput / HeureZoneSuggestions / HeureInputTooltip (shared with grid editors).
 */

import { TextField } from '@mui/material';
import { useId } from 'react';
import type { SxProps, TextFieldProps, Theme } from '@mui/material';
import { HeureInputTooltip } from './HeureInputTooltip';
import { HeureZoneSuggestions } from './HeureZoneSuggestions';
import { useHeureZoneInput } from './useHeureZoneInput';
import type { HeureCommitInfo } from './useHeureZoneInput';

export interface TimeInputFieldProps {
  label: string;
  /** Current value: Paris wall time "HH:MM", or empty string. */
  value: string;
  /** Related Paris date "YYYY-MM-DD"; absent or '' = date-less (hour-only conversion). */
  date?: string;
  /**
   * Called on validation (Enter or blur) with the Paris time "HH:MM" ('' when cleared) and the
   * number of days to add to the related date (`info.dayShift`, 0 when date-less).
   * Never called for an invalid entry (the field shows the error instead) nor for an unchanged one.
   */
  onChange: (parisTime: string, info: HeureCommitInfo) => void;
  size?: TextFieldProps['size'];
  fullWidth?: boolean;
  disabled?: boolean;
  required?: boolean;
  error?: boolean;
  helperText?: TextFieldProps['helperText'];
  sx?: SxProps<Theme>;
}

export function TimeInputField({
  label,
  value,
  date,
  onChange,
  size = 'small',
  fullWidth = false,
  disabled = false,
  required = false,
  error = false,
  helperText,
  sx,
}: TimeInputFieldProps) {
  const heure = useHeureZoneInput({ value, date, onCommit: onChange });
  const { inputRef } = heure;
  // Read lazily by the Popper (never during render); the list only opens while the input is focused.
  const getInputElement = (): HTMLElement => inputRef.current ?? document.body;
  const fieldId = useId();
  const tooltipId = `${fieldId}-tooltip`;
  const tooltipOpen = (heure.error ?? heure.preview) !== '';
  // TextField only links its helper text when given an id; keep that link next to the tooltip's.
  const describedBy =
    [tooltipOpen ? tooltipId : null, helperText ? `${fieldId}-helper-text` : null].filter(Boolean).join(' ') ||
    undefined;

  return (
    <>
      <HeureInputTooltip id={tooltipId} errorText={heure.error} preview={heure.preview}>
        <TextField
          id={fieldId}
          inputRef={heure.inputRef}
          label={label}
          value={heure.text}
          onChange={heure.handleChange}
          onKeyDown={(event) => {
            if (heure.handleKeyDown(event)) return;
            if (event.key === 'Enter') {
              event.preventDefault();
              event.stopPropagation();
              heure.commit();
            }
          }}
          onBlur={() => {
            heure.commit();
          }}
          size={size}
          fullWidth={fullWidth}
          disabled={disabled}
          required={required}
          error={error || heure.error !== null}
          helperText={helperText}
          placeholder="HHhMM"
          slotProps={{
            htmlInput: {
              inputMode: 'numeric',
              autoComplete: 'off',
              'aria-describedby': describedBy,
              ...heure.inputAria,
            },
          }}
          sx={{ width: '8.5rem', flexShrink: 0, ...sx }}
        />
      </HeureInputTooltip>
      <HeureZoneSuggestions anchorEl={getInputElement} suggestions={heure.suggestions} />
    </>
  );
}
