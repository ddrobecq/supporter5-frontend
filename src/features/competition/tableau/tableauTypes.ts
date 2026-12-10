/** Output types of GET /api/competitions/:id/tableau (mirror of back/src/services/tableau). */

export interface TieLine {
  clubId: string
  clubName: string
  legs: number[]
  agg: number | null
  tab: number | null
  qualified: boolean
  origin: string | null
  issue: string | null
}

export interface TieView {
  key: string
  tourId: number
  lines: [TieLine, TieLine]
  lastRencontreId: number | null
  hasIssue: boolean
}

/** kids[i] is the tie lines[i] comes from (null for a direct entry). */
export interface TreeNode {
  tie: TieView
  kids: [TreeNode | null, TreeNode | null]
}

export interface TreeStage {
  kind: 'tree'
  title: string
  rounds: { tourId: number; nom: string }[]
  centered: boolean
  roots: TreeNode[]
  third: TieView | null
  final: boolean
  winner: { id: string; name: string } | null
  outside: { tourNom: string; ties: TieView[] }[]
}

export interface Issue {
  text: string
  tieKey: string | null
}

export interface LeagueRow {
  rang: number
  clubId: string
  clubName: string
  pts: number
  diff: number
  qualif: { abrege: string; libelle: string; couleur: string | null } | null
  origin: string | null
}

export interface LeagueStage {
  kind: 'league'
  tourId: number
  title: string
  groups: { name: string; rows: LeagueRow[] }[]
  zones: { min: number; max: number; abrege: string; libelle: string; couleur: string | null }[]
  final: boolean
  winner: { id: string; name: string } | null
}

export interface LanesStage {
  kind: 'lanes'
  lanes: {
    league: LeagueStage
    finalTree: TreeStage | null
    barrage: { title: string; between: [string, string]; ties: TieView[] } | null
  }[]
}

export type Stage = LeagueStage | TreeStage | LanesStage

export interface CompetitionTableau {
  competition: { id: number; nom: string; saison: string; idEpreuve: number }
  supportedClubId: string
  stages: Stage[]
  issues: Issue[]
}
