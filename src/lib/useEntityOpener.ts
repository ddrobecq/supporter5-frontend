import { useCallback, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { calendrierPath, entityPath, isPublicPath, type PublicEntity } from './entityNavigation';
import { emitTabOpen } from './useTabMetaEvents';

export interface EntityOpener {
  /** Opens the record of an entity: public page on a public view, admin tab on an admin view (label: tab label, id when empty). */
  openEntity: (entity: PublicEntity, id: string | number, label: string) => void;
  /** Opens the Calendrier positioned on an ISO `YYYY-MM-DD` date (public page or admin tab). */
  openCalendrier: (isoDate: string) => void;
}

/** Single navigation rule for links: public view -> navigate, admin view -> open (or activate) a tab. */
export function useEntityOpener(): EntityOpener {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const publicView = isPublicPath(pathname);

  const openPath = useCallback((path: string, label?: string) => {
    if (publicView) {
      navigate(path);
      return;
    }
    emitTabOpen(path, label);
  }, [navigate, publicView]);

  return useMemo<EntityOpener>(() => ({
    openEntity: (entity, id, label) => openPath(entityPath(entity, id, pathname), label.trim() || String(id)),
    // No label: the admin tab takes the Calendrier label of the tab registry.
    openCalendrier: (isoDate) => openPath(calendrierPath(isoDate, pathname)),
  }), [openPath, pathname]);
}
