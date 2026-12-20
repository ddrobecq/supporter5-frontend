export type ClubGridRow = Record<string, unknown> & {
  IDCLUB: string;
  CLUB_ABREGE: string;
  CLUB_NOM_COMPLET: string;
  VILLE_NOM: string;
};

export interface ClubProfileRow {
  IDCLUB: string;
  CLUB_ABREGE: string;
  IDNATIO: string;
  IDVILLE: string | null;
  VILLE_NOM: string;
  VILLE_IDNATIO: string;
  FOND: string | null;
  TEXTE: string | null;
}

export interface ClubNameHistoryRow {
  IDCLUB_NOM: number;
  DATE: string | null;
  CN_ACTION: number;
  CN_NOM: string;
}

export interface ClubTerrainHistoryRow {
  CT_CLEUNIK: number;
  TECLEUNIK: number;
  DATE: string | null;
  STADE: string;
}

export interface ClubMatchRow {
  RECLEUNIK: number;
  DATE: string;
  HEURE: string;
  LIEU: 'Domicile' | 'Extérieur';
  TERRAIN_NOM: string;
  SAISON: string;
  COCLEUNIK: number | null;
  COMPET_NOM: string;
  TOUR_NOM: string;
  CIRC: string;
  CIRC_COMPLET: string;
  DOMICILE: string;
  EXTERIEUR: string;
  DOMICILE_NOM: string;
  EXTERIEUR_NOM: string;
  BUTDOM: number;
  BUTEXT: number;
  TABDOM: number;
  TABEXT: number;
  DOM_QUALIFIE?: number;
  EXT_QUALIFIE?: number;
  /** Outcome from the page club's perspective, computed by the back; absent when not counted. */
  RESULTAT?: 'V' | 'N' | 'D' | null;
  ETAT: number;
}

export interface ClubPalmareRow {
  IDEPREUVE: number;
  EPREUVE: string;
  OFFICIELLE: number;
  SCOPE: number;
  NB_TITRES: number;
  ANNEES: string[];
}

export interface ClubSuggestionRow {
  IDCLUB: string;
  CLUB_ABREGE: string;
  CLUB_NOM_COMPLET: string;
  CLUB_NOMS: string[];
  SCORE: number;
}

export interface ClubCreateWizardPayload {
  name: string;
  natioId: string;
  isSelection: boolean;
  creationDate?: string;
  villeId?: string;
}

export interface GridResponse<T> {
  data: T[];
}

export type { PaginatedResponse } from '../../lib/apiTypes';
