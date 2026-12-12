import { useId, useRef, useState } from 'react';
import type { ChangeEvent, KeyboardEvent, RefObject } from 'react';
import type { ZoneChoice } from './heureTimeZone';
import {
  applyZoneChoice,
  describeZonePreview,
  formatHeureInputText,
  getZoneSuggestions,
  heureValueToInputText,
  isInZonePart,
  resolveHeureInput,
} from './heureZoneInput';
import { useDepsChanged } from '../lib/useDepsChanged';

export interface HeureCommitInfo {
  /** Days to add to the related Paris date (-1, 0 or +1 in practice; always 0 when date-less or cleared). */
  dayShift: number;
}

export interface UseHeureZoneInputOptions {
  /** Stored value: Paris wall time 'HH:MM', or '' when unknown. */
  value: string;
  /** Related Paris date 'YYYY-MM-DD'; absent or '' = date-less (hour-only conversion). */
  date?: string;
  /**
   * Called by `commit()` with a validated entry: Paris 'HH:MM' ('' when cleared) and the date shift.
   * Not called when the entry is invalid, nor when it changes neither the value nor the date.
   */
  onCommit: (parisTime: string, info: HeureCommitInfo) => void;
}

export interface HeureZoneSuggestionsState {
  open: boolean;
  choices: ZoneChoice[];
  activeIndex: number;
  listboxId: string;
  getOptionId: (index: number) => string;
  /** Applies a choice to the text and keeps the focus in the input. */
  pick: (code: string) => void;
}

export interface UseHeureZoneInputResult {
  /** Field text (user zone, optional zone suffix). */
  text: string;
  /** Validation error (parseHeureInput's reason) after a failed commit; cleared on edit. */
  error: string | null;
  /** Conversion preview when a zone suffix is typed ('' otherwise). */
  preview: string;
  suggestions: HeureZoneSuggestionsState;
  inputRef: RefObject<HTMLInputElement | null>;
  /** Attributes for the <input> (combobox semantics). */
  inputAria: Record<string, string | boolean | undefined>;
  handleChange: (event: ChangeEvent<HTMLInputElement>) => void;
  /**
   * Handles the keys owned by the hour input: AZERTY digit remap in the hour part, and
   * ↑/↓/Enter/Tab/Escape while the zone list is open. Returns true when the key was consumed
   * (default prevented and propagation stopped where needed); the caller handles the rest
   * (Enter = commit, Escape = cancel, grid navigation...).
   */
  handleKeyDown: (event: KeyboardEvent<HTMLElement>) => boolean;
  /** Validates the text; emits through `onCommit` when valid and changed. Returns false when invalid. */
  commit: () => boolean;
  /** Restores the text from the stored value and clears the error. */
  reset: () => void;
}

export function useHeureZoneInput({ value, date = '', onCommit }: UseHeureZoneInputOptions): UseHeureZoneInputResult {
  const context = { value, date };
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listboxId = useId();
  const [text, setText] = useState(() => heureValueToInputText(context));
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  // Resync when the value (or its date) changes from outside or after our own emission.
  const contextChanged = useDepsChanged([value, date]);
  if (contextChanged) {
    setText(heureValueToInputText(context));
    setError(null);
  }

  const choices = dismissed ? [] : getZoneSuggestions(text);
  const open = choices.length > 0;
  const safeActiveIndex = Math.min(activeIndex, Math.max(0, choices.length - 1));
  const getOptionId = (index: number): string => `${listboxId}-option-${index}`;

  const updateText = (nextText: string): void => {
    setText(nextText);
    setError(null);
    setActiveIndex(0);
    setDismissed(false);
  };

  const pick = (code: string): void => {
    const nextText = applyZoneChoice(text, code);
    updateText(nextText);
    const input = inputRef.current;
    if (input) {
      input.focus();
      window.requestAnimationFrame(() => input.setSelectionRange(nextText.length, nextText.length));
    }
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>): void => {
    updateText(formatHeureInputText(event.target.value));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>): boolean => {
    const input = inputRef.current;
    // On AZERTY, unshifted Digit keys produce non-digit chars (e.g. "&" for "1"): remap them to the digit,
    // except '-' / '+' typed in the zone suffix ('UTC-5').
    if (!event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey
        && /^Digit\d$/.test(event.code) && !/^\d$/.test(event.key)) {
      const inZone = input ? isInZonePart(input.value, input.selectionStart ?? input.value.length) : false;
      if (!(inZone && (event.key === '-' || event.key === '+'))) {
        event.preventDefault();
        document.execCommand('insertText', false, event.code.slice(-1));
        return true;
      }
    }

    if (!open) return false;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex((safeActiveIndex + step + choices.length) % choices.length);
      return true;
    }
    if (event.key === 'Enter' || (event.key === 'Tab' && !event.shiftKey)) {
      event.preventDefault();
      event.stopPropagation();
      pick(choices[safeActiveIndex].code);
      return true;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setDismissed(true);
      return true;
    }
    return false;
  };

  const commit = (): boolean => {
    const resolution = resolveHeureInput(text, context);
    if (!resolution.ok) {
      setError(resolution.reason);
      // Close the zone list (e.g. failed validation on blur); it reopens on the next edit.
      setDismissed(true);
      return false;
    }
    setError(null);
    setDismissed(false);
    setText(resolution.displayText);
    if (resolution.parisTime !== value || resolution.dayShift !== 0) {
      onCommit(resolution.parisTime, { dayShift: resolution.dayShift });
    }
    return true;
  };

  const reset = (): void => {
    setText(heureValueToInputText(context));
    setError(null);
    setDismissed(false);
  };

  return {
    text,
    error,
    preview: describeZonePreview(text, context),
    suggestions: { open, choices, activeIndex: safeActiveIndex, listboxId, getOptionId, pick },
    inputRef,
    inputAria: {
      role: 'combobox',
      'aria-autocomplete': 'list',
      'aria-expanded': open,
      'aria-controls': open ? listboxId : undefined,
      'aria-activedescendant': open ? getOptionId(safeActiveIndex) : undefined,
    },
    handleChange,
    handleKeyDown,
    commit,
    reset,
  };
}
