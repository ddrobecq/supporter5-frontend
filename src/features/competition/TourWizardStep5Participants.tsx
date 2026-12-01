import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  DialogContentText,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddCircleOutlineRoundedIcon from '@mui/icons-material/AddCircleOutlineRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import { type GridRowId } from '@mui/x-data-grid';
import { type Dispatch, type SetStateAction, useCallback, useMemo, useState } from 'react';
import { useDepsChanged } from '../../lib/useDepsChanged';
import { buildEffectiveGroupNames, getDistinctNonEmptyGroupNames } from './tourWizardGroups';
import {
  getDistinctSourceGroups,
} from './tourWizardProgrammedParticipants';
import { useTourWizardProgrammedParticipants } from './useTourWizardProgrammedParticipants';
import { useProgrammedParticipantResolver } from './useProgrammedParticipantLabels';
import { TourParticipantGrid, type TourParticipantMalusColumn } from './TourParticipantGrid';
import { ClubSelectionDialog } from './ClubSelectionDialog';
import { TourMalusDialog, type TourMalusFormValues } from './TourMalusDialog';
import { TourMalusListDialog } from './TourMalusListDialog';
import type { TourMalusRow, TourParticipantRow } from './types';
import type { TourType } from './tourWizardDialogModel';
import type { ClubGridRow } from '../club/types';

/** Stable reference so the resolver memos are not invalidated on every render. */
const NO_EXTRA_SOURCES: unknown[] = [];
const NO_MALUS: TourMalusRow[] = [];

interface MalusFormState {
  /** Remounts the dialog on every opening so that its state is reinitialised. */
  key: number;
  participantId: number;
  /** MLCLEUNIK of the edited malus; null in creation mode. */
  editingId: number | null;
}

interface TourWizardStep5ParticipantsProps {
  competitionId: number;
  currentTourOrder: number;
  competitionSeason: string;
  tourType: TourType;
  nbGroupe: number;
  groupNames: string[];
  rows: TourParticipantRow[];
  onRowsChange: Dispatch<SetStateAction<TourParticipantRow[]>>;
  /** Points penalties management, only for Ligue tours. */
  malusEnabled?: boolean;
  malusRows?: TourMalusRow[];
  onMalusRowsChange?: Dispatch<SetStateAction<TourMalusRow[]>>;
  onError?: (message: string) => void;
}

export function TourWizardStep5Participants({
  competitionId,
  currentTourOrder,
  competitionSeason,
  tourType,
  nbGroupe,
  groupNames,
  rows,
  onRowsChange,
  malusEnabled = false,
  malusRows = NO_MALUS,
  onMalusRowsChange,
  onError,
}: TourWizardStep5ParticipantsProps) {
  const [selection, setSelection] = useState<GridRowId[]>([]);
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [programDialogOpen, setProgramDialogOpen] = useState(false);
  const [malusForm, setMalusForm] = useState<MalusFormState | null>(null);
  const [malusListParticipantId, setMalusListParticipantId] = useState<number | null>(null);
  const [malusClearParticipantId, setMalusClearParticipantId] = useState<number | null>(null);
  const resolveProgrammedParticipantName = useProgrammedParticipantResolver(rows, competitionId, competitionSeason, NO_EXTRA_SOURCES, onError);
  // Dynamic mode: shows the potential clubs (or the actual qualified club) instead of a generic "Vainqueur du Groupe ..." label.
  const getLabel = useCallback(
    (row: TourParticipantRow) => resolveProgrammedParticipantName({ participant: row, mode: 'dynamic' }),
    [resolveProgrammedParticipantName],
  );

  const {
    seasonOptions,
    programSeason,
    setProgramSeason,
    programCompetitions,
    programCompetitionId,
    setProgramCompetitionId,
    programTours,
    programTourId,
    setProgramTourId,
    programSourceParticipants,
    programSourceRanks,
    setProgramSourceRanks,
    sourceRankSelectOptions,
    isSelectedProgramTourEliminatoire,
    possibleProgrammedClubsByGroup,
  } = useTourWizardProgrammedParticipants({
    competitionId,
    competitionSeason,
    currentTourOrder,
    programDialogOpen,
    onError,
  });

  const normalizedNbGroupe = Math.max(1, Number(nbGroupe) || 1);
  const hasMultipleGroups = normalizedNbGroupe > 1;
  const existingGroupNames = useMemo(() => getDistinctNonEmptyGroupNames(rows), [rows]);
  // Eliminatoire groups ("Match NN") identify one duel and are assigned from the rencontres: a new participant has none.
  const newParticipantGroup = hasMultipleGroups
    ? selectedGroupId
    : (tourType === 'eliminatoire' ? '' : (existingGroupNames[0] ?? ''));

  const effectiveGroupNames = useMemo(() => {
    if (!hasMultipleGroups) {
      return [] as string[];
    }

    return buildEffectiveGroupNames(normalizedNbGroupe, groupNames, existingGroupNames);
  }, [groupNames, existingGroupNames, hasMultipleGroups, normalizedNbGroupe]);

  // Drop a group that no longer exists (or any group once there is a single one).
  if (selectedGroupId && (!hasMultipleGroups || !effectiveGroupNames.includes(selectedGroupId))) {
    setSelectedGroupId('');
  }

  const selectedGroupChanged = useDepsChanged([selectedGroupId]);
  if (selectedGroupChanged) {
    setSelection([]);
  }

  const participantsHeaderLabel = useMemo(
    () => (hasMultipleGroups
      ? `Liste des particpants pour le ${selectedGroupId || '...'}`
      : 'Liste des participants'),
    [hasMultipleGroups, selectedGroupId],
  );

  const visibleRows = useMemo(() => {
    const filteredRows = !hasMultipleGroups
      ? rows
      : selectedGroupId
        ? rows.filter((row) => String(row.GROUPE ?? '').trim() === selectedGroupId)
        : [];

    return [...filteredRows].sort((left, right) => getLabel(left).localeCompare(
      getLabel(right),
      'fr',
      { sensitivity: 'base' },
    ));
  }, [rows, hasMultipleGroups, selectedGroupId, getLabel]);

  const participantById = useMemo(
    () => new Map(rows.map((row) => [Number(row.PACLEUNIK), row] as const)),
    [rows],
  );

  const malusTotalByParticipantId = useMemo(() => {
    const totals = new Map<number, number>();
    malusRows.forEach((row) => {
      const participantId = Number(row.PACLEUNIK);
      totals.set(participantId, (totals.get(participantId) ?? 0) + (Number(row.MLPoints) || 0));
    });
    return totals;
  }, [malusRows]);

  const malusColumn = useMemo<TourParticipantMalusColumn | undefined>(
    () => (malusEnabled
      ? {
        getTotal: (row) => malusTotalByParticipantId.get(Number(row.PACLEUNIK)) ?? 0,
        onOpenList: (row) => setMalusListParticipantId(Number(row.PACLEUNIK)),
        onAdd: (row) => setMalusForm((prev) => ({ key: (prev?.key ?? 0) + 1, participantId: Number(row.PACLEUNIK), editingId: null })),
        onClearAll: (row) => setMalusClearParticipantId(Number(row.PACLEUNIK)),
      }
      : undefined),
    [malusEnabled, malusTotalByParticipantId],
  );

  const getParticipantMalus = (participantId: number | null): TourMalusRow[] => (participantId === null
    ? []
    : malusRows
      .filter((row) => Number(row.PACLEUNIK) === participantId)
      .sort((left, right) => String(left.MLDate ?? '').localeCompare(String(right.MLDate ?? ''))));

  const getParticipantLabel = (participantId: number | null): string => {
    const participant = participantId === null ? undefined : participantById.get(participantId);
    return participant ? getLabel(participant) : '';
  };

  const editedMalus = malusForm?.editingId != null
    ? malusRows.find((row) => Number(row.MLCLEUNIK) === malusForm.editingId) ?? null
    : null;

  const handleMalusSubmit = (values: TourMalusFormValues) => {
    const participant = malusForm ? participantById.get(malusForm.participantId) : undefined;
    if (!malusForm || !participant || !onMalusRowsChange) {
      onError?.('Participant invalide.');
      return;
    }
    const malusFields = {
      PACLEUNIK: malusForm.participantId,
      IDCLUB: String(participant.IDCLUB ?? '').trim(),
      CLUB: String(participant.CLUB ?? '').trim(),
      GROUPE: String(participant.GROUPE ?? '').trim(),
      PASource: String(participant.PASource ?? '').trim(),
      ...values,
    };
    const { editingId } = malusForm;

    onMalusRowsChange((prev) => {
      if (editingId !== null) {
        return prev.map((row) => (Number(row.MLCLEUNIK) === editingId ? { ...row, ...malusFields } : row));
      }
      // Local (negative) identifier until the wizard is completed.
      const localId = Math.min(0, ...prev.map((row) => Number(row.MLCLEUNIK) || 0)) - 1;
      return [...prev, { MLCLEUNIK: localId, TUCLEUNIK: 0, ...malusFields }];
    });
    setMalusForm(null);
  };

  const handleRemoveMalus = (malusId: number) => {
    onMalusRowsChange?.((prev) => prev.filter((row) => Number(row.MLCLEUNIK) !== malusId));
  };

  const handleClearParticipantMalus = () => {
    const participantId = malusClearParticipantId;
    onMalusRowsChange?.((prev) => prev.filter((row) => Number(row.PACLEUNIK) !== participantId));
    setMalusClearParticipantId(null);
  };

  const getNextLocalId = (): number => Math.min(0, ...rows.map((row) => Number(row.PACLEUNIK) || 0)) - 1;

  const handleAddClub = (clubId: string, club?: ClubGridRow) => {
    if (hasMultipleGroups && !selectedGroupId) {
      onError?.('Sélectionnez un groupe avant d\'ajouter un club.');
      return;
    }

    const normalizedClubId = String(clubId ?? '').trim();
    if (!normalizedClubId) {
      onError?.('Club invalide.');
      return;
    }

    const alreadyExists = rows.some((row) => String(row.IDCLUB ?? '').trim() === normalizedClubId);
    if (alreadyExists) {
      onError?.('Ce club est déjà dans la liste des participants.');
      return;
    }

    // Same label as the API participants (CLUB = CLUB.CLUB, i.e. the abbreviated name).
    const clubLabel = String(club?.CLUB_ABREGE ?? '').trim()
      || String(club?.CLUB_NOM_COMPLET ?? '').trim()
      || normalizedClubId;
    const nextRow: TourParticipantRow = {
      PACLEUNIK: getNextLocalId(),
      TUCLEUNIK: 0,
      IDCLUB: normalizedClubId,
      CLUB: clubLabel,
      GROUPE: newParticipantGroup,
      PASource: '',
      PAClassement: 0,
    };

    onRowsChange((prev) => [...prev, nextRow]);
  };

  const handleRemoveSelection = () => {
    const participantIds = selection.map((value) => Number(value));
    if (participantIds.length === 0) {
      onError?.('Sélectionnez au moins un club à supprimer.');
      return;
    }

    const selected = new Set(participantIds);
    if (malusEnabled) {
      const participantIdsWithMalus = new Set(malusRows.map((row) => Number(row.PACLEUNIK)));
      const blocked = rows.filter((row) => selected.has(Number(row.PACLEUNIK)) && participantIdsWithMalus.has(Number(row.PACLEUNIK)));
      if (blocked.length > 0) {
        onError?.(`Supprimez d'abord les malus de : ${blocked.map(getLabel).join(', ')}.`);
        return;
      }
    }
    onRowsChange((prev) => prev.filter((row) => !selected.has(Number(row.PACLEUNIK))));
    setSelection([]);
  };

  const handleAddProgrammedParticipant = () => {
    const sourceTourId = Number(programTourId);
    const selectedRanks = Array.from(new Set(programSourceRanks.map(Number).filter((rank) => Number.isInteger(rank) && rank > 0)));

    if (!Number.isInteger(sourceTourId) || sourceTourId <= 0) {
      onError?.('Sélectionnez un tour source.');
      return;
    }
    if (selectedRanks.length === 0) {
      onError?.('Sélectionnez au moins un classement source.');
      return;
    }

    const sourceGroups = getDistinctSourceGroups(programSourceParticipants);
    if (sourceGroups.length === 0) {
      onError?.('Aucun groupe source disponible pour ce tour.');
      return;
    }

    if (hasMultipleGroups && !selectedGroupId) {
      onError?.('Sélectionnez un groupe avant d\'ajouter un participant programme.');
      return;
    }

    const sourcesToCreate: string[] = [];
    sourceGroups.forEach((groupName) => {
      selectedRanks.forEach((rank) => {
        sourcesToCreate.push(`${sourceTourId},${groupName},${rank}`);
      });
    });

    const existingKeys = new Set(
      rows
        .map((row) => String(row.PASource ?? '').trim())
        .filter(Boolean),
    );

    const localRows: TourParticipantRow[] = [];
    for (const paSource of sourcesToCreate) {
      if (existingKeys.has(paSource)) {
        continue;
      }
      existingKeys.add(paSource);
      localRows.push({
        PACLEUNIK: getNextLocalId() - localRows.length,
        TUCLEUNIK: 0,
        IDCLUB: '',
        CLUB: '',
        GROUPE: newParticipantGroup,
        PASource: paSource,
        PAClassement: Number(paSource.split(',')[2] ?? 0) || 0,
      });
    }

    if (localRows.length === 0) {
      onError?.('Aucun participant programmé à ajouter (déjà présent).');
      return;
    }

    onRowsChange((prev) => [...prev, ...localRows]);
    setProgramDialogOpen(false);
  };

  return (
    <Stack spacing={1.5} sx={{ height: '100%', minHeight: 0 }}>
      {hasMultipleGroups ? (
        <TextField
          select
          label="Liste des Groupes"
          size="small"
          value={selectedGroupId}
          onChange={(event) => setSelectedGroupId(event.target.value)}
          sx={{ width: { xs: '100%', md: 320 } }}
        >
          <MenuItem value="">Aucun groupe sélectionné</MenuItem>
          {effectiveGroupNames.map((groupName) => (
            <MenuItem key={groupName} value={groupName}>
              {groupName}
            </MenuItem>
          ))}
        </TextField>
      ) : null}

      <Stack direction="row" spacing={0.75}>
        <Tooltip title="Ajouter">
          <span>
            <Button
              size="small"
              variant="outlined"
              startIcon={<AddCircleOutlineRoundedIcon />}
              sx={{ minWidth: 0, px: 1.1 }}
              onClick={() => setSelectorOpen(true)}
              disabled={hasMultipleGroups && !selectedGroupId}
            >
              Ajouter un club
            </Button>
          </span>
        </Tooltip>
        <Tooltip title="Ajouter un qualifié">
          <Button
            size="small"
            variant="outlined"
            startIcon={<AddCircleOutlineRoundedIcon />}
            sx={{ minWidth: 0, px: 1.1 }}
            onClick={() => setProgramDialogOpen(true)}
            disabled={hasMultipleGroups && !selectedGroupId}
          >
            Ajouter un qualifié
          </Button>
        </Tooltip>
        <Tooltip title="Supprimer">
          <Button
            size="small"
            color="error"
            variant="outlined"
            startIcon={<DeleteOutlineRoundedIcon />}
            sx={{ minWidth: 0, px: 1.1 }}
            onClick={handleRemoveSelection}
          >
            Supprimer
          </Button>
        </Tooltip>
      </Stack>

      <Box sx={{ flex: 1, minHeight: 0, border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
        <TourParticipantGrid
          rows={visibleRows}
          loading={false}
          selection={selection}
          onSelectionChange={setSelection}
          getLabel={getLabel}
          headerLabel={participantsHeaderLabel}
          multiSelection
          checkboxSelection
          hideCheckboxSelectionColumn
          malusColumn={malusColumn}
        />
      </Box>

      <ClubSelectionDialog
        open={selectorOpen}
        onClose={() => setSelectorOpen(false)}
        onSelect={(clubId, club) => {
          handleAddClub(clubId, club);
        }}
      />

      {malusListParticipantId !== null ? (
        <TourMalusListDialog
          open
          participantLabel={getParticipantLabel(malusListParticipantId)}
          rows={getParticipantMalus(malusListParticipantId)}
          onClose={() => setMalusListParticipantId(null)}
          onAdd={() => setMalusForm((prev) => ({ key: (prev?.key ?? 0) + 1, participantId: malusListParticipantId, editingId: null }))}
          onEdit={(malusId) => setMalusForm((prev) => ({ key: (prev?.key ?? 0) + 1, participantId: malusListParticipantId, editingId: malusId }))}
          onRemove={handleRemoveMalus}
        />
      ) : null}

      {malusForm ? (
        <TourMalusDialog
          key={malusForm.key}
          open
          participantLabel={getParticipantLabel(malusForm.participantId)}
          initialValues={editedMalus}
          onClose={() => setMalusForm(null)}
          onSubmit={handleMalusSubmit}
        />
      ) : null}

      <Dialog
        open={malusClearParticipantId !== null}
        onClose={() => setMalusClearParticipantId(null)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>Supprimer les malus</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {`Voulez-vous vraiment supprimer tous les malus de ${getParticipantLabel(malusClearParticipantId)} (−${malusClearParticipantId === null ? 0 : malusTotalByParticipantId.get(malusClearParticipantId) ?? 0} points) ?`}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setMalusClearParticipantId(null)} color="inherit">Annuler</Button>
          <Button color="error" variant="contained" onClick={handleClearParticipantMalus}>Supprimer</Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={programDialogOpen}
        onClose={() => { setProgramDialogOpen(false); }}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>Ajouter un participant programme</DialogTitle>
        <DialogContent>
          <Stack spacing={1.25} sx={{ pt: 1 }}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
              <FormControl size="small" sx={{ minWidth: 170 }}>
                <InputLabel id="prog5-season-label">Saison</InputLabel>
                <Select labelId="prog5-season-label" label="Saison" value={programSeason} onChange={(event) => setProgramSeason(String(event.target.value ?? ''))}>
                  {seasonOptions.map((season) => (<MenuItem key={season} value={season}>{season}</MenuItem>))}
                </Select>
              </FormControl>
              <FormControl size="small" sx={{ minWidth: 220 }}>
                <InputLabel id="prog5-competition-label">Compétition</InputLabel>
                <Select labelId="prog5-competition-label" label="Compétition" value={programCompetitionId} onChange={(event) => setProgramCompetitionId(String(event.target.value ?? ''))}>
                  {programCompetitions.map((competition) => {
                    const id = String(competition.COCLEUNIK ?? '').trim();
                    const name = String(competition.NOM ?? '').trim();
                    const season = String(competition.SAISON ?? '').trim();
                    return <MenuItem key={id} value={id}>{[name, season].filter(Boolean).join(' ') || id}</MenuItem>;
                  })}
                </Select>
              </FormControl>
              <FormControl size="small" sx={{ minWidth: 200 }}>
                <InputLabel id="prog5-tour-label">Tour</InputLabel>
                <Select labelId="prog5-tour-label" label="Tour" value={programTourId} onChange={(event) => setProgramTourId(String(event.target.value ?? ''))}>
                  <MenuItem value="">(Aucun)</MenuItem>
                  {programTours.map((tour) => (<MenuItem key={tour.TUCLEUNIK} value={String(tour.TUCLEUNIK)}>{String(tour.TOUR ?? '').trim() || `Tour ${tour.TUCLEUNIK}`}</MenuItem>))}
                </Select>
              </FormControl>
            </Stack>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
              <FormControl size="small" sx={{ minWidth: 160 }}>
                <InputLabel id="prog5-rank-label">Classement</InputLabel>
                <Select
                  labelId="prog5-rank-label"
                  label="Classement"
                  multiple
                  value={programSourceRanks}
                  onChange={(event) => {
                    const value = event.target.value;
                    setProgramSourceRanks(Array.isArray(value) ? value.map(String) : String(value ?? '').split(',').map((e) => e.trim()).filter(Boolean));
                  }}
                  renderValue={(selected) => {
                    const vals = Array.isArray(selected) ? selected.map(String) : String(selected ?? '').split(',').map((e) => e.trim()).filter(Boolean);
                    return sourceRankSelectOptions.filter((o) => vals.includes(o.value)).map((o) => o.label).join(' / ');
                  }}
                >
                  {sourceRankSelectOptions.map((option) => (<MenuItem key={`rank-${option.value}`} value={option.value}>{option.label}</MenuItem>))}
                </Select>
              </FormControl>
            </Stack>
            <Stack spacing={0.25}>
              <Typography variant="caption" color="text.secondary">
                {isSelectedProgramTourEliminatoire ? 'Clubs possibles' : 'Clubs possibles par groupe'}
              </Typography>
              {possibleProgrammedClubsByGroup.length > 0
                ? possibleProgrammedClubsByGroup.map((entry) => (
                  <Typography key={`possible-${entry.group || '__empty__'}`} variant="caption" color="text.secondary">
                    {isSelectedProgramTourEliminatoire
                      ? (entry.clubs.length > 0 ? entry.clubs.join(' / ') : '-')
                      : `${entry.group || '(Aucun groupe)'}: ${entry.clubs.length > 0 ? entry.clubs.join(' / ') : '-'}`}
                  </Typography>
                ))
                : <Typography variant="caption" color="text.secondary">Indéterminé pour l'instant</Typography>
              }
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setProgramDialogOpen(false)} color="inherit">Annuler</Button>
          <Button variant="contained" onClick={handleAddProgrammedParticipant}>Ajouter</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
