import { useState, useEffect } from 'react';

import {
  Alert,
  Stack,
  Button,
  TextField,
  Typography,
  Pagination,
  useMediaQuery,
  LinearProgress,
} from '@mui/material';

import { hrisRpc } from 'src/lib/supabase';
import { todayJakarta } from 'src/lib/hris/ssu-source';
import { salaryStatus } from 'src/lib/hris/ssu-history';

import { SalaryHistory } from './ssu-salary-history';
import { Row, Tag, money, Panel, DataTable } from './ssu-shared';

const statuses = {
  all: ['Semua', 'inherit'],
  current: ['Berlaku', 'success'],
  future: ['Akan berlaku', 'info'],
  past: ['Berakhir', 'inherit'],
};
const pageSize = 10;
const dateLabel = (date) =>
  new Date(date + 'T12:00').toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

export function ApprovedSalaries({ branches, branch, approvedId }) {
  const [records, setRecords] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [person, setPerson] = useState(null);
  const mobile = useMediaQuery('(max-width: 767px)');
  const today = todayJakarta();

  useEffect(() => {
    let active = true;
    const scope = branches.filter((b) => !branch || b.id === branch);
    Promise.all(
      scope.map(async (b) => {
        const rows = await hrisRpc('hris_get_wage_history', { p_cabang_id: b.id });
        return rows.map((r) => ({ ...r, branch: b.name }));
      })
    )
      .then((groups) => {
        if (!active) return;
        setRecords(
          groups
            .flat()
            .sort(
              (a, b) =>
                Number(b.decision_id === approvedId) - Number(a.decision_id === approvedId) ||
                b.effective_from.localeCompare(a.effective_from) ||
                a.employee_name.localeCompare(b.employee_name, 'id')
            )
        );
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [branches, branch, approvedId]);

  const matches = (records ?? [])
    .filter((r) => r.employee_name.toLowerCase().includes(query.trim().toLowerCase()))
    .map((r) => ({ ...r, status: salaryStatus(r.effective_from, r.effective_to, today) }));
  const filtered = matches.filter((r) => status === 'all' || r.status === status);
  const pages = Math.ceil(filtered.length / pageSize);
  const current = Math.min(page, pages || 1);
  const visible = filtered.slice((current - 1) * pageSize, current * pageSize);
  const badge = (r) => (
    <Tag color={r.status === 'past' ? 'default' : statuses[r.status][1]}>
      {statuses[r.status][0]}
    </Tag>
  );
  const period = (r) =>
    dateLabel(r.effective_from) +
    (r.effective_to ? ' – ' + dateLabel(r.effective_to) : ' – seterusnya');
  const history = (r) => (
    <Button
      size="small"
      onClick={() => setPerson({ employeeId: r.pegawai_id, name: r.employee_name })}
    >
      Riwayat gaji
    </Button>
  );
  const employee = (r) => (
    <Stack sx={{ minWidth: 0, overflowWrap: 'anywhere', whiteSpace: 'normal' }}>
      <Typography variant="subtitle2">{r.employee_name}</Typography>
      <Typography variant="caption" color="text.secondary">
        {r.branch}
        {r.decision_id === approvedId && ' · Baru disetujui'}
      </Typography>
    </Stack>
  );

  return (
    <Panel
      title="Gaji pokok disetujui Direktur"
      subtitle={'Status penetapan per ' + dateLabel(today) + ' (WIB)'}
      action={records?.length ? <Tag color="success">{records.length} penetapan</Tag> : null}
    >
      {error ? (
        <Alert severity="error">Riwayat gagal dimuat. {error}</Alert>
      ) : !records ? (
        <LinearProgress aria-label="Memuat penetapan gaji" />
      ) : !records.length ? (
        <Alert severity="info">
          Belum ada gaji pokok yang disetujui di cakupan ini. Setelah Direktur menyetujui usulan,
          nominal dan periode berlakunya akan tampil di sini.
        </Alert>
      ) : (
        <Stack spacing={2}>
          <Row sx={{ justifyContent: 'space-between' }}>
            <Row sx={{ gap: 0.5 }}>
              {Object.entries(statuses).map(([key, [label, color]]) => (
                <Button
                  key={key}
                  size="small"
                  variant={status === key ? 'contained' : 'text'}
                  color={color}
                  aria-pressed={status === key}
                  onClick={() => {
                    setStatus(key);
                    setPage(1);
                  }}
                >
                  {label} (
                  {key === 'all' ? matches.length : matches.filter((r) => r.status === key).length})
                </Button>
              ))}
            </Row>
            <TextField
              type="search"
              size="small"
              label="Cari nama pegawai"
              value={query}
              sx={{ width: { xs: '100%', sm: 240 } }}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </Row>
          {!visible.length ? (
            <Typography variant="body2">Tidak ada penetapan yang cocok dengan filter.</Typography>
          ) : mobile ? (
            visible.map((r) => (
              <Stack
                key={r.decision_id}
                spacing={1}
                sx={{ borderTop: 1, borderColor: 'divider', pt: 1.5 }}
              >
                <Row sx={{ justifyContent: 'space-between' }}>
                  {employee(r)}
                  {badge(r)}
                </Row>
                <Typography variant="body2">{period(r)}</Typography>
                <Row sx={{ justifyContent: 'space-between' }}>
                  <Typography variant="subtitle2">{money(r.official_salary)} / bulan</Typography>
                  {history(r)}
                </Row>
              </Stack>
            ))
          ) : (
            <DataTable
              headers={[
                'Pegawai / Cabang',
                'Periode berlaku',
                'Status',
                'Pokok / bulan',
                'Rincian',
              ]}
              alignFrom={3}
              rows={visible.map((r) => [
                employee(r),
                period(r),
                badge(r),
                money(r.official_salary),
                history(r),
              ])}
            />
          )}
          {pages > 1 && (
            <Pagination
              size="small"
              count={pages}
              page={current}
              onChange={(_, n) => setPage(n)}
              siblingCount={0}
            />
          )}
        </Stack>
      )}
      {person && (
        <SalaryHistory
          person={person}
          date={today}
          branches={branches}
          onClose={() => setPerson(null)}
        />
      )}
    </Panel>
  );
}
