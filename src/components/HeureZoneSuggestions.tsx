import { MenuItem, MenuList, Paper, Popper, Typography } from '@mui/material';
import type { PopperProps } from '@mui/material';
import type { HeureZoneSuggestionsState } from './useHeureZoneInput';

interface HeureZoneSuggestionsProps {
  /** Element the list is attached to (the input, or a getter returning it; null = not rendered). */
  anchorEl: PopperProps['anchorEl'];
  suggestions: HeureZoneSuggestionsState;
}

/** Zone list shown under an hour input after 'HHhMM' + space (see useHeureZoneInput). */
export function HeureZoneSuggestions({ anchorEl, suggestions }: HeureZoneSuggestionsProps) {
  const { open, choices, activeIndex, listboxId, getOptionId, pick } = suggestions;
  return (
    <Popper
      open={open && Boolean(anchorEl)}
      anchorEl={anchorEl}
      placement="bottom-start"
      sx={{ zIndex: (theme) => theme.zIndex.modal + 1 }}
    >
      <Paper elevation={4}>
        <MenuList id={listboxId} role="listbox" dense disablePadding aria-label="Fuseaux horaires">
          {choices.map((choice, index) => (
            <MenuItem
              key={choice.code}
              id={getOptionId(index)}
              role="option"
              aria-selected={index === activeIndex}
              selected={index === activeIndex}
              tabIndex={-1}
              // Keep the focus in the input: a click must not blur (and validate) the field.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(choice.code)}
              sx={{ gap: 1 }}
            >
              <Typography component="span" variant="body2" sx={{ fontWeight: 700, minWidth: '2.5rem' }}>
                {choice.code}
              </Typography>
              <Typography component="span" variant="body2" color="text.secondary">
                {choice.label}
              </Typography>
            </MenuItem>
          ))}
        </MenuList>
      </Paper>
    </Popper>
  );
}
