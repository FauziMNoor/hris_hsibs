import { useState, useEffect } from 'react';

import {
  Alert,
  Stack,
  Button,
  Dialog,
  Typography,
  DialogTitle,
  DialogActions,
  DialogContent,
  LinearProgress,
} from '@mui/material';

import { hrisRpc } from 'src/lib/supabase';
import { loadSalaryHistory } from 'src/lib/hris/ssu-history';

import { Row, Tag, fmt, money, DataTable } from './ssu-shared';

const displayDate = (date) =>
  new Date(date + 'T12:00').toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
const statuses = {
  current: ['Berlaku', 'success'],
  future: ['Akan berlaku', 'info'],
  past: ['Berakhir', 'default'],
};

export function SalaryHistory({ person, branches, date, onClose }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    loadSalaryHistory(hrisRpc, person.employeeId, branches, date)
      .then((result) => {
        if (active) setRows(result);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [person.employeeId, branches, date, attempt]);
  const current = rows?.find((r) => r.status === 'current');
  return (
    <Dialog open fullWidth maxWidth="md" onClose={onClose} aria-labelledby="salary-history-title">
      <DialogTitle id="salary-history-title">Riwayat gaji pokok · {person.name}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            Hanya penetapan yang disahkan Direktur pada cabang yang dapat Anda lihat. Status
            mengikuti tanggal acuan SSU.
          </Typography>
          {error ? (
            <Alert severity="error">{error}</Alert>
          ) : !rows ? (
            <LinearProgress aria-label="Memuat riwayat gaji" />
          ) : !rows.length ? (
            <Alert severity="info">
              Belum ada penetapan gaji pokok untuk pegawai ini dalam cakupan yang dipilih.
            </Alert>
          ) : (
            <>
              <Row
                sx={{
                  justifyContent: 'space-between',
                  p: 2,
                  bgcolor: 'background.neutral',
                  borderRadius: 1.5,
                }}
              >
                <div>
                  <Typography variant="body2">Gaji pokok pada {displayDate(date)}</Typography>
                  <Typography variant="h5">
                    {current ? money(current.amount) : 'Tidak ada penetapan yang berlaku'}
                  </Typography>
                </div>
                <Tag color="info">{rows.length} penetapan</Tag>
              </Row>
              <DataTable
                alignFrom={2}
                headers={['Periode berlaku', 'Cabang', 'Pokok / bulan', 'Perubahan', 'Status']}
                rows={rows.map((r) => {
                  const sign = r.change > 0 ? '+' : r.change < 0 ? '−' : '';
                  return [
                    <Stack>
                      <span>{displayDate(r.from)}</span>
                      <Typography variant="caption" color="text.secondary">
                        {r.to ? 's.d. ' + displayDate(r.to) : 'Tanpa tanggal akhir'}
                      </Typography>
                    </Stack>,
                    r.branch,
                    money(r.amount),
                    r.change == null ? (
                      '—'
                    ) : r.change === 0 ? (
                      'Tetap'
                    ) : (
                      <Stack sx={{ color: r.change > 0 ? 'success.dark' : 'error.main' }}>
                        <span>
                          {sign}
                          {money(Math.abs(r.change))}
                        </span>
                        <Typography variant="caption">
                          {sign}
                          {fmt(Math.abs(r.percent))}%
                        </Typography>
                      </Stack>
                    ),
                    <Tag color={statuses[r.status][1]}>{statuses[r.status][0]}</Tag>,
                  ];
                })}
              />
              <Typography variant="caption" color="text.secondary">
                Perubahan dihitung dari periode sebelumnya yang berakhir sehari sebelum periode
                baru. Tanda — berarti tidak ada periode pembanding yang berurutan dalam cakupan ini.
              </Typography>
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button
          disabled={!rows && !error}
          onClick={() => {
            setRows(null);
            setError('');
            retry((n) => n + 1);
          }}
        >
          Muat ulang
        </Button>
        <Button variant="contained" onClick={onClose}>
          Tutup
        </Button>
      </DialogActions>
    </Dialog>
  );
}
