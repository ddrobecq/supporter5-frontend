export type ArbitreRow = Record<string, unknown>;

export interface ArbitreSuggestionRow {
  IDARBITRE: string;
  NOM: string;
  PRENOM: string;
  IDNATIO: string;
  SCORE: number;
}

export interface ArbitreMatchRow {
  RECLEUNIK: number;
  DATE: string;
  /** Paris wall time 'HH:MM'; '' when unknown. */
  HEURE: string;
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
  ETAT: number;
  TOUR_NOM: string;
  COMPET_NOM: string;
  COCLEUNIK: number;
  SAISON: string;
}

export interface ArbitreStatJoueur {
  IDJOUEUR: string;
  NOM: string;
  PRENOM: string;
  SURNOM: string | null;
  IDNATIO: string | null;
  EN_CLUB: number;
  JAUNES: number;
  ROUGES: number;
}

export interface ArbitreStats {
  cartons: { jaunes: number; rouges: number };
  joueursSanctionnes: ArbitreStatJoueur[];
  resultats: { victoires: number; nuls: number; defaites: number };
}

export interface ArbitreCreateWizardPayload {
  nom: string;
  prenom?: string;
  natioId: string;
}

export type { PaginatedResponse } from '../../lib/apiTypes';
