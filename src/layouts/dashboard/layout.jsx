import { useLocation } from 'react-router';
import { useBoolean } from 'minimal-shared/hooks';
import { useMemo, useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';

import { paths } from 'src/routes/paths';
import { sectionHref } from 'src/routes/dashboard-sections';

import { hasAnyRole } from 'src/utils/role-utils';

import { hrisRpc } from 'src/lib/supabase';

import { useSettingsContext } from 'src/components/settings';

import { useMockedUser } from 'src/auth/hooks';

import { NavMobile } from './nav-mobile';
import { NavVertical } from './nav-vertical';
import { layoutClasses } from '../core/classes';
import { navData } from '../nav-config-dashboard';
import { MainSection } from '../core/main-section';
import { Searchbar } from '../components/searchbar';
import { accountMenu } from '../nav-config-account';
import { MenuButton } from '../components/menu-button';
import { HeaderSection } from '../core/header-section';
import { LayoutSection } from '../core/layout-section';
import { AccountDrawer } from '../components/account-drawer';
import { SettingsButton } from '../components/settings-button';
import { dashboardLayoutVars, dashboardNavColorVars } from './css-vars';
import { filterNavSectionsByPermissions } from '../components/searchbar/utils';

export function DashboardLayout({ children }) {
  const theme = useTheme();
  const settings = useSettingsContext();
  const { user, loading } = useMockedUser();
  const location = useLocation();
  const layoutQuery = 'lg';
  const desktop = useMediaQuery(theme.breakpoints.up(layoutQuery));
  const { value: open, onFalse: onClose, onTrue: onOpen } = useBoolean();
  const navVars = dashboardNavColorVars(theme, settings.state.navColor);
  const [reviewer, setReviewer] = useState(null);
  const canReview = Boolean(user.id && reviewer === user.id);
  const menus = useMemo(() => {
    const allowed = filterNavSectionsByPermissions(
      navData,
      (roles) => roles?.length && (loading || !hasAnyRole(user, roles))
    );
    return allowed.map((menu) =>
      menu.sections
        ? {
            ...menu,
            items: menu.items
              .filter((item) => item.id !== 'approval' || canReview)
              .map((item) => ({
                ...item,
                path: sectionHref(menu.path, menu.sections, item.id, location),
              })),
          }
        : menu
    );
  }, [user, loading, location, canReview]);

  // Membuka atau menutup panel tidak mengubah URL dan tidak melepas halaman aktif.
  // Saat pengguna mengikuti tautan, panel mengikuti modul tujuan.
  const [choice, setChoice] = useState(() => ({
    key: location.key,
    path: location.search ? location.pathname : null,
  }));
  const selectedPath =
    choice.key === location.key
      ? choice.path
      : location.pathname === paths.dashboard.root
        ? null
        : location.pathname;
  const panel = menus.find((menu) => menu.path === selectedPath);
  const checkingWages =
    selectedPath === paths.dashboard.wageScale || location.pathname === paths.dashboard.wageScale;
  useEffect(() => {
    if (!checkingWages || !user.id) return undefined;
    let active = true;
    hrisRpc('hris_get_access')
      .then((grants) => {
        const allowed =
          grants.some((g) => g.permission === 'wage.decide' && g.cabang_id === null) &&
          grants.some((g) => g.permission === 'wage.nominal.read');
        if (active) setReviewer(allowed ? user.id : null);
      })
      .catch(() => {
        if (active) setReviewer(null);
      });
    return () => {
      active = false;
    };
  }, [checkingWages, user.id, location.key]);
  function select(path) {
    setChoice({ key: location.key, path });
  }
  useEffect(() => {
    if (desktop) onClose();
  }, [desktop, onClose]);

  const sidebarProps = { menus, panel, select, location, onClose };
  const header = (
    <HeaderSection
      layoutQuery={layoutQuery}
      disableElevation
      slotProps={{ container: { maxWidth: false, sx: { px: { [layoutQuery]: 5 } } } }}
      slots={{
        leftArea: !desktop && (
          <MenuButton
            aria-label="Buka menu navigasi"
            aria-expanded={open}
            onClick={onOpen}
            sx={{ mr: 1, ml: -1 }}
          />
        ),
        rightArea: (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0, sm: 0.75 } }}>
            <Searchbar data={menus} sx={{ mr: { xs: 0, sm: 0.75 } }} />
            <SettingsButton />
            <AccountDrawer data={accountMenu} />
          </Box>
        ),
      }}
    />
  );
  return (
    <LayoutSection
      headerSection={header}
      sidebarSection={
        desktop ? <NavVertical {...sidebarProps} /> : <NavMobile open={open} {...sidebarProps} />
      }
      cssVars={{
        ...dashboardLayoutVars(theme),
        ...navVars.layout,
        '--layout-sidebar-width': panel
          ? 'var(--layout-nav-vertical-width)'
          : 'var(--layout-nav-mini-width)',
      }}
      sx={{
        ['& .' + layoutClasses.sidebarContainer]: {
          minWidth: 0,
          [theme.breakpoints.up(layoutQuery)]: {
            pl: 'var(--layout-sidebar-width)',
            transition:
              'padding-left var(--layout-transition-duration) var(--layout-transition-easing)',
            '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
          },
          '@media print': { paddingLeft: 0 },
        },
      }}
    >
      <MainSection>{children}</MainSection>
    </LayoutSection>
  );
}
