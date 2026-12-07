import Box from '@mui/material/Box';
import Avatar from '@mui/material/Avatar';
import Typography from '@mui/material/Typography';

import { formatRoleLabel } from 'src/utils/format-role';

import { useMockedUser } from 'src/auth/hooks';

// ----------------------------------------------------------------------
// Kartu profil user di bagian bawah sidebar (port dari HIBRO,
// menggantikan kartu "Upgrade to Pro" bawaan template).
// ----------------------------------------------------------------------

export function NavUpgrade({ sx, ...other }) {
  const { user } = useMockedUser();

  const displayName = user?.displayName || user?.email || 'Pengguna HRIS';

  return (
    <Box
      sx={[{ px: 2, py: 5, textAlign: 'center' }, ...(Array.isArray(sx) ? sx : [sx])]}
      {...other}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', flexDirection: 'column' }}>
        <Avatar src={user?.photoURL} alt={displayName} sx={{ width: 48, height: 48 }}>
          {displayName?.charAt(0).toUpperCase()}
        </Avatar>

        <Box sx={{ mt: 1.5, width: 1 }}>
          <Typography
            variant="subtitle2"
            noWrap
            sx={{ mb: 0.5, color: 'var(--layout-nav-text-primary-color)' }}
          >
            {displayName}
          </Typography>

          <Typography
            variant="body2"
            noWrap
            title={user?.jabatan || formatRoleLabel(user?.role) || undefined}
            sx={{ color: 'var(--layout-nav-text-disabled-color)' }}
          >
            {user?.jabatan || formatRoleLabel(user?.role)}
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}
