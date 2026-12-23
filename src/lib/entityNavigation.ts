export type PublicEntity = 'club' | 'joueur' | 'arbitre' | 'competition' | 'rencontre';

export function decodeRouteSegment(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function isPublicPath(pathname: string): boolean {
  return !pathname.startsWith('/admin') && pathname !== '/login';
}

export function entityPath(entity: PublicEntity, id: string | number, pathname: string): string {
  const encodedId = encodeURIComponent(String(id));
  if (isPublicPath(pathname)) {
    const publicPrefixes: Record<PublicEntity, string> = {
      club: '/clubs',
      joueur: '/joueurs',
      arbitre: '/arbitres',
      competition: '/competitions',
      rencontre: '/rencontres',
    };
    return `${publicPrefixes[entity]}/${encodedId}`;
  }

  const adminPrefixes: Record<PublicEntity, string> = {
    club: '/admin/clubs',
    joueur: '/admin/joueurs',
    arbitre: '/admin/arbitre',
    competition: '/admin/competitions',
    rencontre: '/admin/rencontres',
  };
  return `${adminPrefixes[entity]}/${encodedId}`;
}

/** Query parameter of the Calendrier page selecting the displayed day (ISO `YYYY-MM-DD`). */
export const CALENDRIER_DATE_PARAM = 'date';

/** Calendrier page positioned on `isoDate`, in the space (public or admin) of `pathname`. */
export function calendrierPath(isoDate: string, pathname: string): string {
  const basePath = isPublicPath(pathname) ? '/calendrier' : '/admin/calendrier';
  return `${basePath}?${CALENDRIER_DATE_PARAM}=${encodeURIComponent(isoDate)}`;
}

export function entityPathForPublicMode(entity: PublicEntity, id: string | number): string {
  return entityPath(entity, id, '/');
}

export function publicPathFromAdminPath(path: string): string {
  return path
    .replace(/^\/admin\/clubs\//, '/clubs/')
    .replace(/^\/admin\/joueurs\//, '/joueurs/')
    .replace(/^\/admin\/arbitre\//, '/arbitres/')
    .replace(/^\/admin\/competitions\//, '/competitions/')
    .replace(/^\/admin\/rencontres\//, '/rencontres/');
}

export function adminPathFromPublicPath(path: string): string {
  const [pathname, query = ''] = path.split('?');
  const adminPath = pathname
    .replace(/^\/clubs\//, '/admin/clubs/')
    .replace(/^\/joueurs\//, '/admin/joueurs/')
    .replace(/^\/arbitres\//, '/admin/arbitre/')
    .replace(/^\/competitions\//, '/admin/competitions/')
    .replace(/^\/rencontres\//, '/admin/rencontres/')
    .replace(/^\/calendrier$/, '/admin/calendrier')
    .replace(/^\/statistiques$/, '/admin/statistiques');

  return `${adminPath === '/' || adminPath === '/parametres' ? '/admin/home' : adminPath}${query ? `?${query}` : ''}`;
}
