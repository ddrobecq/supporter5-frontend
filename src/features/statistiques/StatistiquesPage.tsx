import ArticleRoundedIcon from '@mui/icons-material/ArticleRounded';
import BarChartRoundedIcon from '@mui/icons-material/BarChartRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import { Box, Button, Divider, ListSubheader, Menu, MenuItem, Stack, Typography } from '@mui/material';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { STAT_DOMAINS, type StatDomain } from './statTree';
import { STAT_COMPONENTS } from './statRegistry';

interface SelectedStat {
  domainKey: string;
  themeKey: string;
  typeKey: string;
}

interface DomainMenuState {
  anchorEl: HTMLElement;
  domain: StatDomain;
}

export function StatistiquesPage({ publicMode = false }: { publicMode?: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [domainMenu, setDomainMenu] = useState<DomainMenuState | null>(null);

  useEffect(() => {
    if (!publicMode || searchParams.get('d') || searchParams.get('t') || searchParams.get('s')) return;

    const firstDomain = STAT_DOMAINS[0];
    const firstTheme = firstDomain?.themes[0];
    const firstType = firstTheme?.types?.[0];
    if (firstDomain && firstTheme && firstType) {
      setSearchParams({ d: firstDomain.key, t: firstTheme.key, s: firstType.key }, { replace: true });
    }
  }, [publicMode, searchParams, setSearchParams]);

  // La selection est portee par l'URL (?d=...&t=...&s=...) pour rester partageable,
  // sans creer de nouvel onglet (AdminLayout ne suit que le pathname, pas la query string).
  const selected: SelectedStat | null = useMemo(() => {
    const domainKey = searchParams.get('d');
    const themeKey = searchParams.get('t');
    const typeKey = searchParams.get('s');
    return domainKey && themeKey && typeKey ? { domainKey, themeKey, typeKey } : null;
  }, [searchParams]);

  const selectStat = (domainKey: string, themeKey: string, typeKey: string) => {
    setDomainMenu(null);
    setSearchParams({ d: domainKey, t: themeKey, s: typeKey });
  };

  const isSelected = (domainKey: string, themeKey: string, typeKey: string) =>
    selected?.domainKey === domainKey && selected?.themeKey === themeKey && selected?.typeKey === typeKey;

  const selectedDomain = selected ? STAT_DOMAINS.find((domain) => domain.key === selected.domainKey) : undefined;
  const selectedTheme = selectedDomain?.themes.find((theme) => theme.key === selected?.themeKey);
  const selectedType = selectedTheme?.types?.find((type) => type.key === selected?.typeKey);
  const StatComponent = selected ? STAT_COMPONENTS[`${selected.domainKey}/${selected.themeKey}/${selected.typeKey}`] : undefined;

  const menuDomain = domainMenu?.domain;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      {/* Barre des domaines : chaque bouton ouvre le menu de ses themes et types. */}
      <Box
        component="nav"
        aria-label="Domaines de statistiques"
        sx={{
          display: 'flex',
          gap: 1,
          px: 2,
          py: 1,
          overflowX: 'auto',
          flexShrink: 0,
          borderBottom: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}
      >
        {STAT_DOMAINS.map((domain) => {
          const active = selected?.domainKey === domain.key;
          const open = menuDomain?.key === domain.key;
          return (
            <Button
              key={domain.key}
              size="small"
              variant={active ? 'contained' : 'outlined'}
              color={active ? 'primary' : 'inherit'}
              startIcon={domain.icon}
              endIcon={<ExpandMoreRoundedIcon sx={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />}
              sx={{ flexShrink: 0, color: active ? undefined : 'text.primary', borderColor: active ? undefined : 'divider' }}
              aria-haspopup="menu"
              aria-expanded={open ? 'true' : undefined}
              onClick={(event) => setDomainMenu({ anchorEl: event.currentTarget, domain })}
            >
              {domain.label}
            </Button>
          );
        })}
      </Box>

      <Menu
        anchorEl={domainMenu?.anchorEl ?? null}
        open={Boolean(domainMenu)}
        onClose={() => setDomainMenu(null)}
        slotProps={{
          list: { 'aria-label': menuDomain ? `Statistiques ${menuDomain.label}` : undefined, dense: true },
          paper: { sx: { maxHeight: '70vh', minWidth: 240 } },
        }}
      >
        {/* Enfants directs du Menu (pas de Fragment) pour que la navigation clavier de MenuList atteigne chaque entree. */}
        {menuDomain?.themes.flatMap((theme, themeIndex) => {
          const items = themeIndex > 0 ? [<Divider key={`${theme.key}-divider`} />] : [];
          if (!theme.types) {
            // Theme "feuille" : clic direct ouvre la stat.
            items.push(
              <MenuItem
                key={theme.key}
                selected={isSelected(menuDomain.key, theme.key, theme.key)}
                onClick={() => selectStat(menuDomain.key, theme.key, theme.key)}
                sx={{ fontWeight: 700 }}
              >
                {theme.label}
              </MenuItem>,
            );
            return items;
          }
          items.push(
            <ListSubheader key={`${theme.key}-header`} sx={{ fontWeight: 700, lineHeight: '32px', color: 'text.primary' }}>
              {theme.label}
            </ListSubheader>,
            ...theme.types.map((type) => (
              <MenuItem
                key={`${theme.key}/${type.key}`}
                selected={isSelected(menuDomain.key, theme.key, type.key)}
                onClick={() => selectStat(menuDomain.key, theme.key, type.key)}
                aria-label={`${theme.label} : ${type.label}`}
                sx={{ pl: 4 }}
              >
                {type.label}
              </MenuItem>
            )),
          );
          return items;
        })}
      </Menu>

      <Box sx={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {selected && selectedDomain && selectedTheme && (selectedType || !selectedTheme.types) ? (
          <>
            <Stack
              direction="row"
              spacing={1}
              sx={{ alignItems: 'center', justifyContent: 'space-between', p: 2, borderBottom: '1px solid', borderColor: 'divider' }}
            >
              <Stack spacing={0.25}>
                <Typography variant="caption" color="text.secondary">
                  {selectedDomain.label}{selectedType ? ` · ${selectedTheme.label}` : ''}
                </Typography>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  {selectedType?.label ?? selectedTheme.label}
                </Typography>
              </Stack>
            </Stack>
            {/* Zone filtres: à alimenter par stat (compétition, domicile/extérieur, saison…) */}
            <Box sx={{ p: 2, flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              {StatComponent ? (
                <Suspense fallback={null}>
                  <StatComponent />
                </Suspense>
              ) : (
                <Stack spacing={1} sx={{ flex: 1, alignItems: 'center', justifyContent: 'center', color: 'text.secondary' }}>
                  <ArticleRoundedIcon sx={{ fontSize: 40 }} />
                  <Typography variant="body2">
                    StatGrid « {selectedType?.label ?? selectedTheme.label} » à venir.
                  </Typography>
                </Stack>
              )}
            </Box>
          </>
        ) : (
          <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Stack spacing={1} sx={{ alignItems: 'center', color: 'text.secondary' }}>
              <BarChartRoundedIcon sx={{ fontSize: 40 }} />
              <Typography variant="body2">
                Choisissez une statistique dans la barre ci-dessus.
              </Typography>
            </Stack>
          </Box>
        )}
      </Box>
    </Box>
  );
}
