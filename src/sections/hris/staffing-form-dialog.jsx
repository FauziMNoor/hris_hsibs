import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

export default function StaffingFormDialog({
  open = true,
  title,
  titleId,
  children,
  onClose,
  onSubmit,
  actions,
  submitLabel = 'Simpan',
  submitColor = 'primary',
  disabled = false,
  saving = false,
  error = '',
  maxWidth = 'sm',
}) {
  return (
    <Dialog
      open={open}
      fullWidth
      maxWidth={maxWidth}
      scroll="paper"
      aria-labelledby={titleId}
      onClose={saving ? undefined : onClose}
      slotProps={onSubmit ? { paper: { component: 'form', onSubmit } } : undefined}
    >
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5} sx={{ pt: 2 }}>
          {children}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions
        disableSpacing={Boolean(actions)}
        sx={actions ? { flexWrap: 'wrap', gap: 1 } : undefined}
      >
        {actions ?? (
          <>
            <Button type="button" color="inherit" disabled={saving} onClick={onClose}>
              Batal
            </Button>
            <Button
              type="submit"
              variant="contained"
              color={submitColor}
              disabled={disabled}
              loading={saving}
            >
              {submitLabel}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
