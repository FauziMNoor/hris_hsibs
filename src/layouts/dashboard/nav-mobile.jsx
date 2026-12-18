import Drawer from '@mui/material/Drawer';

import { NavVertical } from './nav-vertical';

export function NavMobile({ open, onClose, ...props }) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      slotProps={{
        paper: {
          sx: {
            width: 'var(--layout-sidebar-width)',
            maxWidth: '100vw',
            overflow: 'hidden',
            transition: 'width var(--layout-transition-duration) var(--layout-transition-easing)',
            '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
          },
        },
      }}
    >
      <NavVertical mobile onClose={onClose} {...props} />
    </Drawer>
  );
}
