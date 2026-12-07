import { useState } from 'react';
import { useBoolean } from 'minimal-shared/hooks';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';

import { supabase } from 'src/lib/supabase';

import { Iconify } from 'src/components/iconify';

import { useAuthContext } from '../../hooks';
import { FormHead } from '../../components/form-head';

// ----------------------------------------------------------------------

export default function SignInView() {
  const { needsMfa, sessionError } = useAuthContext();
  const showPassword = useBoolean();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setError('');
    setBusy(true);
    try {
      if (needsMfa) {
        const { data, error: factorError } = await supabase.auth.mfa.listFactors();
        if (factorError || !data.totp.length) {
          throw new Error('Faktor autentikator tidak tersedia. Hubungi pengelola akun HIBRO.');
        }
        const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({
          factorId: data.totp[0].id,
          code: fields.get('code'),
        });
        if (verifyError) throw new Error('Kode autentikator tidak dapat diverifikasi.');
      } else {
        const { error: loginError } = await supabase.auth.signInWithPassword({
          email: fields.get('email').trim(),
          password: fields.get('password'),
        });
        if (loginError) throw new Error('Tidak dapat masuk. Periksa akun HIBRO Anda.');
      }
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    setError('');
    const { error: failure } = await supabase.auth.signOut({ scope: 'local' });
    if (failure) setError('Sesi belum berhasil ditutup.');
  }

  return (
    <>
      <Box sx={{ display: 'flex', justifyContent: 'center', mb: 4 }}>
        <Box
          component="img"
          src="/logo/logo-single.svg"
          alt="Logo HSI Boarding School"
          sx={{
            width: { xs: 80, sm: 100, md: 120 },
            height: { xs: 80, sm: 100, md: 120 },
            objectFit: 'contain',
          }}
        />
      </Box>

      <FormHead
        title={needsMfa ? 'Verifikasi akun HIBRO' : 'Masuk ke HRIS'}
        description={
          needsMfa
            ? 'Masukkan kode dari aplikasi autentikator.'
            : 'Sistem Manajemen HSI Boarding School'
        }
        sx={{ textAlign: { xs: 'center', md: 'left' } }}
      />

      {!supabase && (
        <Alert severity="warning" sx={{ mb: 3 }}>
          Koneksi Supabase HRIS belum dikonfigurasi.
        </Alert>
      )}

      {(error || sessionError) && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error || sessionError}
        </Alert>
      )}

      <Box
        component="form"
        onSubmit={submit}
        key={String(needsMfa)}
        sx={{ gap: 3, display: 'flex', flexDirection: 'column' }}
      >
        {needsMfa ? (
          <TextField
            required
            name="code"
            label="Kode autentikator"
            autoComplete="one-time-code"
            slotProps={{
              inputLabel: { shrink: true },
              htmlInput: { inputMode: 'numeric', pattern: '[0-9]{6}' },
            }}
          />
        ) : (
          <>
            <TextField
              required
              name="email"
              label="Email"
              type="email"
              autoComplete="username"
              slotProps={{ inputLabel: { shrink: true } }}
              helperText="Gunakan email akun HIBRO Anda."
            />
            <TextField
              required
              name="password"
              label="Kata sandi"
              type={showPassword.value ? 'text' : 'password'}
              autoComplete="current-password"
              slotProps={{
                inputLabel: { shrink: true },
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton onClick={showPassword.onToggle} edge="end">
                        <Iconify
                          icon={showPassword.value ? 'solar:eye-bold' : 'solar:eye-closed-bold'}
                        />
                      </IconButton>
                    </InputAdornment>
                  ),
                },
              }}
            />
          </>
        )}

        <Button
          fullWidth
          color="inherit"
          size="large"
          type="submit"
          variant="contained"
          disabled={!supabase}
          loading={busy}
          loadingIndicator={needsMfa ? 'Memverifikasi...' : 'Masuk...'}
        >
          {needsMfa ? 'Verifikasi' : 'Masuk'}
        </Button>

        {needsMfa && (
          <Button onClick={cancel} disabled={busy} color="inherit">
            Batalkan
          </Button>
        )}
      </Box>
    </>
  );
}
