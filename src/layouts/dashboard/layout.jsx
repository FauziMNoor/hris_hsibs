import { useMemo, useCallback } from 'react';
import { useBoolean } from 'minimal-shared/hooks';

import Box from '@mui/material/Box';
import { useTheme } from '@mui/material/styles';
import { iconButtonClasses } from '@mui/material/IconButton';

import { hasAnyRole } from 'src/utils/role-utils';

import { Logo } from 'src/components/logo';
import { useSettingsContext } from 'src/components/settings';

import { useMockedUser } from 'src/auth/hooks';

import { NavMobile } from './nav-mobile';
import { VerticalDivider } from './content';
import { NavVertical } from './nav-vertical';
import { layoutClasses } from '../core/classes';
import { NavHorizontal } from './nav-horizontal';
import { MainSection } from '../core/main-section';
import { Searchbar } from '../components/searchbar';
import { accountMenu } from '../nav-config-account';
import { MenuButton } from '../components/menu-button';
import { HeaderSection } from '../core/header-section';
import { LayoutSection } from '../core/layout-section';
import { AccountDrawer } from '../components/account-drawer';
import { SettingsButton } from '../components/settings-button';
import { navData as dashboardNavData } from '../nav-config-dashboard';
import { dashboardLayoutVars, dashboardNavColorVars } from './css-vars';
import { filterNavSectionsByPermissions } from '../components/searchbar/utils';

// ----------------------------------------------------------------------
// Layout dasbor HRIS — mengikuti pola DashboardLayout HIBRO:
// - navLayout dari settings (vertical / mini / horizontal) + tombol toggle
// - Logo di sidebar (vertical/mini) atau header (horizontal)
// - Searchbar (Ctrl+K / Cmd+K) pada menu yang boleh diakses user
// - AccountDrawer (profil + keluar) + SettingsButton di header kanan
// - Kartu profil user di bagian bawah sidebar
// ----------------------------------------------------------------------

export function DashboardLayout({ children }) {
  const theme = useTheme();

  const layoutQuery = 'lg';

  const { user, loading: userLoading } = useMockedUser();

  const settings = useSettingsContext();

  const navVars = dashboardNavColorVars(theme, settings.state.navColor, settings.state.navLayout);

  const { value: open, onFalse: onClose, onTrue: onOpen } = useBoolean();

  const navData = dashboardNavData;

  const isNavMini = settings.state.navLayout === 'mini';
  const isNavHorizontal = settings.state.navLayout === 'horizontal';
  const isNavVertical = isNavMini || settings.state.navLayout === 'vertical';

  /**
   * Saring item menu berdasarkan role (pola canDisplayItemByRole HIBRO).
   * Mengembalikan true = SEMBUNYIKAN item, false = tampilkan.
   *
   * HRIS saat ini hanya memakai allowedRoles (role HIBRO sebagai konteks
   * tampilan); parameter permissionKey/permissionKeys diterima agar kompatibel
   * dengan nav-section tetapi belum dipakai — izin yang sah tetap di RPC mandat.
   */
  const canDisplayItemByRole = useCallback(
    (allowedRoles) => {
      if (allowedRoles && allowedRoles.length > 0) {
        if (userLoading) return true; // sembunyikan dulu selama profil belum termuat
        return !hasAnyRole(user, allowedRoles); // true = hide jika tidak ada role yang cocok
      }
      return false; // tanpa batasan role: tampilkan ke semua user
    },
    [user, userLoading]
  );

  // Data navigasi untuk live search di navbar — hanya menu yang boleh
  // diakses user (aturan sama dengan panel kiri).
  const searchableNavData = useMemo(
    () => filterNavSectionsByPermissions(navData, canDisplayItemByRole),
    [navData, canDisplayItemByRole]
  );

  const renderHeader = () => {
    const headerSlotProps = {
      container: {
        maxWidth: false,
        sx: {
          ...(isNavVertical && { px: { [layoutQuery]: 5 } }),
          ...(isNavHorizontal && {
            bgcolor: 'var(--layout-nav-bg)',
            height: { [layoutQuery]: 'var(--layout-nav-horizontal-height)' },
            [`& .${iconButtonClasses.root}`]: { color: 'var(--layout-nav-text-secondary-color)' },
          }),
        },
      },
    };

    const headerSlots = {
      bottomArea: isNavHorizontal ? (
        <NavHorizontal
          data={navData}
          layoutQuery={layoutQuery}
          cssVars={navVars.section}
          checkPermissions={canDisplayItemByRole}
        />
      ) : null,
      leftArea: (
        <>
          {/** Nav mobile */}
          <MenuButton
            aria-label="Buka menu navigasi"
            onClick={onOpen}
            sx={{ mr: 1, ml: -1, [theme.breakpoints.up(layoutQuery)]: { display: 'none' } }}
          />
          <NavMobile
            data={navData}
            open={open}
            onClose={onClose}
            cssVars={navVars.section}
            checkPermissions={canDisplayItemByRole}
            aria-label="Navigasi HRIS"
          />

          {/** Logo (mode horizontal) */}
          {isNavHorizontal && (
            <Logo
              sx={{
                display: 'none',
                [theme.breakpoints.up(layoutQuery)]: { display: 'inline-flex' },
              }}
            />
          )}

          {/** Divider (mode horizontal) */}
          {isNavHorizontal && (
            <VerticalDivider sx={{ [theme.breakpoints.up(layoutQuery)]: { display: 'flex' } }} />
          )}
        </>
      ),
      rightArea: (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0, sm: 0.75 } }}>
          {/** Live search (Ctrl+K / Cmd+K) */}
          <Searchbar data={searchableNavData} sx={{ mr: { xs: 0, sm: 0.75 } }} />

          <SettingsButton />

          <AccountDrawer data={accountMenu} />
        </Box>
      ),
    };

    return (
      <HeaderSection
        layoutQuery={layoutQuery}
        disableElevation={isNavVertical}
        slots={headerSlots}
        slotProps={headerSlotProps}
      />
    );
  };

  const renderSidebar = () => (
    <NavVertical
      data={navData}
      isNavMini={isNavMini}
      layoutQuery={layoutQuery}
      cssVars={navVars.section}
      checkPermissions={canDisplayItemByRole}
      onToggleNav={() =>
        settings.setField(
          'navLayout',
          settings.state.navLayout === 'vertical' ? 'mini' : 'vertical'
        )
      }
    />
  );

  const renderMain = () => <MainSection>{children}</MainSection>;

  return (
    <LayoutSection
      headerSection={renderHeader()}
      sidebarSection={isNavHorizontal ? null : renderSidebar()}
      cssVars={{ ...dashboardLayoutVars(theme), ...navVars.layout }}
      sx={{
        [`& .${layoutClasses.sidebarContainer}`]: {
          [theme.breakpoints.up(layoutQuery)]: {
            pl: isNavMini ? 'var(--layout-nav-mini-width)' : 'var(--layout-nav-vertical-width)',
            transition: theme.transitions.create(['padding-left'], {
              easing: 'var(--layout-transition-easing)',
              duration: 'var(--layout-transition-duration)',
            }),
          },
        },
      }}
    >
      {renderMain()}
    </LayoutSection>
  );
}
