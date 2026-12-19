import { varAlpha } from 'minimal-shared/utils';
import { useRef, useState, useLayoutEffect } from 'react';

import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import Tooltip from '@mui/material/Tooltip';
import Collapse from '@mui/material/Collapse';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import ButtonBase from '@mui/material/ButtonBase';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';
import { activeSection } from 'src/routes/dashboard-sections';

import { Logo } from 'src/components/logo';
import { Iconify } from 'src/components/iconify';
import { useSettingsContext } from 'src/components/settings';

import { layoutClasses } from '../core/classes';

const panelStyle = {
  flexShrink: 0,
  display: 'flex',
  flexDirection: 'column',
  minHeight: '100%',
  '@keyframes slideMenu': {
    from: { opacity: 0, transform: 'translateX(var(--menu-offset))' },
    to: { opacity: 1, transform: 'translateX(0)' },
  },
  animation: 'slideMenu var(--layout-transition-duration) var(--layout-transition-easing) both',
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
};

const itemStyle = (theme) => ({
  color: 'var(--layout-nav-text-secondary-color)',
  borderRadius: 1.5,
  transition: theme.transitions.create(['background-color', 'color'], { duration: 150 }),
  '&:hover': {
    bgcolor: varAlpha(theme.vars.palette.grey['500Channel'], 0.1),
    color: 'var(--layout-nav-text-primary-color)',
  },
  '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
  '&[aria-current]': {
    bgcolor: varAlpha(theme.vars.palette.primary.mainChannel, 0.12),
    color: 'var(--layout-menu-active)',
    fontWeight: 700,
  },
});

const linkStyle = {
  justifyContent: 'flex-start',
  px: 2,
  py: 1.25,
  minHeight: 44,
  typography: 'body2',
  fontWeight: 500,
  textAlign: 'left',
  width: 1,
  '&[aria-current]::before': {
    content: '""',
    position: 'absolute',
    left: 0,
    top: '25%',
    height: '50%',
    width: 3,
    borderRadius: 2,
    bgcolor: 'primary.main',
  },
};

export function NavVertical({ menus, panel, location, select, onClose, mobile = false }) {
  const settings = useSettingsContext();
  const nav = useRef(null);
  const nextFocus = useRef(null);
  const [expandedCategories, setExpandedCategories] = useState(new Set());
  const active = panel?.sections ? activeSection(panel.sections, location.search) : null;
  const isHome = panel?.path === paths.dashboard.root;
  const links = isHome
    ? [
        ...panel.items,
        ...menus.filter((m) => m.sections).map((m) => ({ path: m.path, title: m.subheader })),
      ]
    : panel?.groups
      ? panel.groups.map((g) => ({ type: 'category', label: g.label, items: g.items }))
      : panel?.items;

  function toggleCategory(label) {
    const next = new Set(expandedCategories);
    if (next.has(label)) next.delete(label);
    else next.add(label);
    setExpandedCategories(next);
  }
  useLayoutEffect(() => {
    if (!nextFocus.current) return;
    const button = Array.from(nav.current.querySelectorAll('button')).find(
      (el) => el.dataset.focusId === nextFocus.current
    );
    button?.focus({ preventScroll: true });
    nextFocus.current = null;
  }, [panel]);
  function swap(path) {
    nextFocus.current = path ? 'back' : panel.path;
    select(path);
  }
  function follow(event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
      return;
    onClose();
    window.scrollTo(0, 0);
  }

  return (
    <Box
      component="nav"
      ref={nav}
      aria-label="Navigasi HRIS"
      className={layoutClasses.nav.root + ' ' + layoutClasses.nav.vertical}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && panel) {
          event.stopPropagation();
          swap(null);
        }
      }}
      sx={(theme) => ({
        '--layout-menu-active':
          settings.state.navColor === 'apparent'
            ? theme.vars.palette.primary.light
            : theme.vars.palette.primary.dark,
        ...theme.applyStyles('dark', { '--layout-menu-active': theme.vars.palette.primary.light }),
        bgcolor: 'var(--layout-nav-bg)',
        color: 'var(--layout-nav-text-primary-color)',
        height: 1,
        overflowX: 'hidden',
        overflowY: 'auto',
        overscrollBehavior: 'contain',
        ...(mobile
          ? { width: 1 }
          : {
              position: 'fixed',
              top: 0,
              left: 0,
              zIndex: 'var(--layout-nav-zIndex)',
              width: 'var(--layout-sidebar-width)',
              borderRight: '1px solid var(--layout-nav-border-color)',
              transition: 'width var(--layout-transition-duration) var(--layout-transition-easing)',
              '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
              '@media print': { display: 'none' },
            }),
      })}
    >
      {!panel ? (
        <Box
          key="icons"
          sx={{
            ...panelStyle,
            '--menu-offset': '-10px',
            width: 'var(--layout-nav-mini-width)',
            alignItems: 'center',
            gap: 1,
            pb: 2,
          }}
        >
          <Box sx={{ height: 76, display: 'grid', placeItems: 'center' }}>
            <Logo href={paths.dashboard.root} onClick={onClose} />
          </Box>
          <Divider sx={{ width: 40, mb: 1.5 }} />
          {menus.map((menu) => (
            <ButtonBase
              key={menu.path}
              aria-label={menu.subheader}
              data-focus-id={menu.path}
              aria-current={location.pathname === menu.path ? 'location' : undefined}
              onClick={() => swap(menu.path)}
              sx={[
                itemStyle,
                {
                  flexDirection: 'column',
                  justifyContent: 'center',
                  gap: 0.5,
                  width: 80,
                  minHeight: 76,
                  px: 0.5,
                  py: 0.75,
                  ...(menu.path === paths.dashboard.staffingAccess && { mt: 'auto' }),
                },
              ]}
            >
              <Box sx={{ display: 'grid', placeItems: 'center', height: 24 }}>{menu.icon}</Box>
              <Typography
                component="span"
                sx={{
                  fontSize: 11,
                  lineHeight: 1.25,
                  fontWeight: 600,
                  textAlign: 'center',
                  maxWidth: 1,
                  overflowWrap: 'anywhere',
                }}
              >
                {menu.subheader}
              </Typography>
            </ButtonBase>
          ))}
        </Box>
      ) : (
        <Box
          key={panel.path}
          sx={{
            ...panelStyle,
            '--menu-offset': '16px',
            width: 'var(--layout-nav-vertical-width)',
            maxWidth: '100vw',
            px: 1.75,
            py: 2,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minHeight: 44 }}>
            <Tooltip title="Kembali ke menu utama" placement="bottom" disableInteractive>
              <IconButton
                aria-label="Kembali ke menu utama"
                data-focus-id="back"
                onClick={() => swap(null)}
                sx={[itemStyle, { width: 36, height: 36 }]}
              >
                <Iconify
                  icon="eva:arrow-forward-fill"
                  width={22}
                  sx={{ transform: 'rotate(180deg)' }}
                />
              </IconButton>
            </Tooltip>
            <Typography
              variant="subtitle1"
              sx={{ lineHeight: 1.35, minWidth: 0, overflowWrap: 'anywhere' }}
            >
              {panel.subheader}
            </Typography>
          </Box>
          <Divider sx={{ my: 1.75 }} />
          {links.map((item) => {
            if (item.type === 'category') {
              const isExpanded = expandedCategories.has(item.label);
              return (
                <Box key={item.label} sx={{ mb: 1 }}>
                  <ButtonBase
                    onClick={() => toggleCategory(item.label)}
                    sx={[
                      itemStyle,
                      linkStyle,
                      { justifyContent: 'space-between', alignItems: 'center' },
                    ]}
                  >
                    <Typography
                      variant="body2"
                      sx={{ fontWeight: 600, minWidth: 0, overflowWrap: 'anywhere' }}
                    >
                      {item.label}
                    </Typography>
                    <Iconify
                      icon={isExpanded ? 'eva:chevron-down-fill' : 'carbon:chevron-right'}
                      width={16}
                      sx={{ flexShrink: 0 }}
                    />
                  </ButtonBase>
                  <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                    <Box sx={{ pl: 2, pb: 1 }}>
                      {item.items.map((subItem) => {
                        const subCurrent = active
                          ? location.pathname === panel.path && active.id === subItem.id
                          : location.pathname === subItem.path;
                        return (
                          <Box key={subItem.path} sx={{ mb: 0.5 }}>
                            {subItem.divider && (
                              <Divider sx={{ mx: 1.5, my: 1.25 }} />
                            )}
                            <ButtonBase
                              component={RouterLink}
                              href={subItem.path}
                              aria-current={subCurrent ? 'page' : undefined}
                              onClick={follow}
                              sx={[itemStyle, linkStyle, { pl: 1 }]}
                            >
                              {subItem.title}
                            </ButtonBase>
                          </Box>
                        );
                      })}
                    </Box>
                  </Collapse>
                </Box>
              );
            }

            const current = active
              ? location.pathname === panel.path && active.id === item.id
              : location.pathname === item.path;
            return (
              <Box key={item.path} sx={{ mb: 0.5 }}>
                {item.divider && <Divider sx={{ mx: 1.5, my: 1.25 }} />}
                <ButtonBase
                  component={RouterLink}
                  href={item.path}
                  aria-current={current ? 'page' : undefined}
                  onClick={follow}
                  sx={[itemStyle, linkStyle]}
                >
                  {item.title}
                </ButtonBase>
              </Box>
            );
          })}
          {panel.path === paths.dashboard.staffingAccess && (
            <ButtonBase
              sx={[itemStyle, linkStyle]}
              onClick={() => {
                onClose();
                settings.onToggleDrawer();
              }}
            >
              Tampilan aplikasi
            </ButtonBase>
          )}
        </Box>
      )}
    </Box>
  );
}
