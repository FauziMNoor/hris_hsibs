import { Fragment, useState } from 'react';

import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import Typography from '@mui/material/Typography';
import TableContainer from '@mui/material/TableContainer';

import { shortageLabel, jobGroupTotals } from 'src/lib/hris/staffing-scenario';

import { Iconify } from 'src/components/iconify';

const STATUS_COLORS = { gap: 'error', covered: 'info', ok: 'success', incomplete: 'warning' };
const hasNoNeed = (row) => row.need === 0;

export function StatusChip({ row }) {
  return (
    <Chip
      size="small"
      color={STATUS_COLORS[row.status] ?? 'default'}
      label={row.statusLabel}
      title={row.reasons?.[0]?.message ?? row.statusLabel}
      variant={row.status === 'ok' ? 'outlined' : 'filled'}
    />
  );
}

const BRANCH_STATUSES = [
  { status: 'no-need', label: 'tanpa kebutuhan' },
  { status: 'gap', label: 'kekurangan' },
  { status: 'covered', label: 'tertutup proyeksi' },
  { status: 'incomplete', label: 'belum lengkap' },
  { status: 'ok', label: 'terpenuhi' },
];

function BranchStatuses({ rows }) {
  if (rows.every(hasNoNeed)) {
    return <Chip size="small" variant="outlined" label="Tidak ada kebutuhan" />;
  }
  if (rows.every((row) => row.status === 'ok' && !hasNoNeed(row))) {
    return <Chip size="small" color="success" variant="outlined" label="Semua terpenuhi" />;
  }

  return (
    <Stack spacing={0.75} alignItems="center">
      {BRANCH_STATUSES.map(({ status, label }) => {
        const branches = new Set(
          rows
            .filter((row) => (hasNoNeed(row) ? 'no-need' : row.status) === status)
            .map((row) => row.campus)
        );
        return branches.size > 0 ? (
          <Chip
            key={status}
            size="small"
            color={STATUS_COLORS[status]}
            variant="outlined"
            label={`${branches.size} ${label}`}
          />
        ) : null;
      })}
    </Stack>
  );
}

function BranchRow({ row, nested, onDetail }) {
  const gap = row.gapsHours ?? row.gap;

  return (
    <TableRow hover>
      <TableCell component="th" scope="row" sx={{ minWidth: 130, ...(nested && { pl: 4 }) }}>
        <Button
          size="small"
          onClick={() => onDetail(row.key)}
          aria-label={`Rincian ${row.role} · ${row.campus}`}
          sx={{
            p: 0,
            minWidth: 0,
            justifyContent: 'flex-start',
            textAlign: 'left',
            overflowWrap: 'anywhere',
          }}
        >
          {nested ? row.campus : row.role}
        </Button>
        <Typography display="block" variant="caption" color="text.secondary">
          {nested ? row.division : `${row.campus} · ${row.division}`}
        </Typography>
      </TableCell>
      <TableCell align="right">
        {row.need === null ? (
          <Tooltip title={row.reasons[0]?.message ?? 'Parameter belum lengkap'}>
            <span>—</span>
          </Tooltip>
        ) : (
          row.need
        )}
      </TableCell>
      <TableCell align="right">{row.available ?? '—'}</TableCell>
      <TableCell
        align="right"
        sx={{
          color: gap === null ? 'text.secondary' : gap > 0 ? 'error.main' : 'success.main',
          fontWeight: 600,
        }}
      >
        {row.gapsHours === null
          ? (row.gap ?? '—')
          : `${row.gapsHours.toLocaleString('id-ID', { maximumFractionDigits: 2 })} jam`}
      </TableCell>
      <TableCell align="center">
        {hasNoNeed(row) ? (
          <Chip size="small" variant="outlined" label="Tidak ada kebutuhan" />
        ) : (
          <StatusChip row={row} />
        )}
      </TableCell>
    </TableRow>
  );
}

const uncountedNote = (count) =>
  `${count} cabang belum dapat dihitung; angka hanya menjumlahkan cabang yang terhitung.`;

function GroupTotal({ total, missing, note }) {
  const caption = note ?? uncountedNote(missing);
  if (total === null) {
    return missing > 0 ? (
      <Tooltip title={caption}>
        <span>—</span>
      </Tooltip>
    ) : (
      '—'
    );
  }
  if (missing === 0) return total;
  return (
    <Tooltip title={caption}>
      <span>{total}</span>
    </Tooltip>
  );
}

function GroupShortage({ totals }) {
  const label = shortageLabel(
    { gap: totals.gap.total, gapHours: totals.gapHours.total },
    { peopleUnit: '' }
  );
  const missing = totals.gap.missing + totals.gapHours.missing;
  if (label === null) {
    return missing > 0 ? (
      <Tooltip title={uncountedNote(missing)}>
        <span>—</span>
      </Tooltip>
    ) : (
      '—'
    );
  }
  if (missing === 0) return label;
  return (
    <Tooltip title={uncountedNote(missing)}>
      <span>{label}</span>
    </Tooltip>
  );
}

export default function StaffingNeedsTable({ rows, onlyShortages, onDetail }) {
  const [collapsedJobs, setCollapsedJobs] = useState(() => new Set());
  const jobs = new Map();
  rows.forEach((row) => {
    // Grup per nama jabatan: baris cabang dengan nama sama dikelompokkan,
    // sedangkan baris lintas cabang (nama cabang gabungan/lokasi berbeda)
    // berdiri sendiri agar totalnya tidak tercampur.
    const key = row.campusNames?.length === 1 ? `cabang:${row.role}` : row.key;
    if (!jobs.has(key)) jobs.set(key, []);
    jobs.get(key).push(row);
  });

  const toggleJob = (job) =>
    setCollapsedJobs((previous) => {
      const next = new Set(previous);
      if (next.has(job)) next.delete(job);
      else next.add(job);
      return next;
    });

  if (!rows.length) {
    return (
      <Typography color="text.secondary" sx={{ p: 2 }}>
        {onlyShortages
          ? 'Tidak ada kekurangan yang tercatat dalam cakupan filter.'
          : 'Tidak ada formasi dalam cakupan filter.'}
      </Typography>
    );
  }

  return (
    <TableContainer>
      <Table size="small" aria-label="Kebutuhan per jabatan">
        <TableHead>
          <TableRow>
            <TableCell>Jabatan / Cabang</TableCell>
            <TableCell align="right">Butuh</TableCell>
            <TableCell align="right">Tersedia</TableCell>
            <TableCell align="right">Selisih</TableCell>
            <TableCell align="center">Status</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {Array.from(jobs, ([jobKey, jobRows]) => {
            const branchCount = new Set(jobRows.map((row) => row.campus)).size;
            const expanded = !collapsedJobs.has(jobKey);
            const totals = jobGroupTotals(jobRows);
            const shortageValues = [totals.gap.total, totals.gapHours.total].filter(
              (value) => value !== null
            );
            const shortageColor = shortageValues.length
              ? shortageValues.some((value) => value > 0)
                ? 'error.main'
                : 'success.main'
              : 'text.secondary';

            if (branchCount === 1) {
              return jobRows.map((row) => (
                <BranchRow key={row.key} row={row} onDetail={onDetail} />
              ));
            }

            return (
              <Fragment key={jobKey}>
                <TableRow sx={{ bgcolor: 'background.neutral' }}>
                  <TableCell component="th" scope="row">
                    <Button
                      size="small"
                      color="inherit"
                      aria-expanded={expanded}
                      aria-label={`${expanded ? 'Sembunyikan' : 'Tampilkan'} rincian cabang ${jobRows[0].role}`}
                      onClick={() => toggleJob(jobKey)}
                      startIcon={
                        <Iconify
                          icon={expanded ? 'eva:chevron-down-fill' : 'carbon:chevron-right'}
                        />
                      }
                      sx={{
                        px: 0.5,
                        minWidth: 0,
                        justifyContent: 'flex-start',
                        textAlign: 'left',
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {jobRows[0].role}
                    </Button>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      display="block"
                      sx={{ pl: 3.5 }}
                    >
                      Total {branchCount} cabang · {expanded ? 'sembunyikan' : 'lihat'} rincian
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <GroupTotal total={totals.need.total} missing={totals.need.missing} />
                  </TableCell>
                  <TableCell align="right">
                    <GroupTotal
                      total={totals.available.total}
                      missing={totals.available.missing}
                      note={
                        totals.available.missing > 0
                          ? `${totals.available.missing} cabang belum tercatat alokasinya; angka hanya menghitung cabang yang tercatat.`
                          : undefined
                      }
                    />
                  </TableCell>
                  <TableCell align="right" sx={{ color: shortageColor, fontWeight: 600 }}>
                    <GroupShortage totals={totals} />
                  </TableCell>
                  <TableCell align="center">
                    <BranchStatuses rows={jobRows} />
                  </TableCell>
                </TableRow>
                {expanded &&
                  jobRows.map((row) => (
                    <BranchRow key={row.key} row={row} nested onDetail={onDetail} />
                  ))}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
