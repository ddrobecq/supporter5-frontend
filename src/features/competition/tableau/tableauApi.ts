import { env } from '../../../config/env';
import { http } from '../../../lib/http';
import { encodePathSegment } from '../../../lib/urlPath';
import type { CompetitionTableau } from './tableauTypes';

export async function fetchCompetitionTableau(id: string | number, signal?: AbortSignal): Promise<CompetitionTableau> {
  const { data } = await http.get<{ data: CompetitionTableau }>(
    `${env.competitionPublicResource}/${encodePathSegment(id)}/tableau`,
    { signal },
  );
  return data.data;
}
