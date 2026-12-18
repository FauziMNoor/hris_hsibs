import { useState } from 'react';

import {
  Box,
  Alert,
  Stack,
  Button,
  Dialog,
  Checkbox,
  MenuItem,
  TextField,
  Typography,
  DialogTitle,
  DialogContent,
  FormControlLabel,
} from '@mui/material';

import { paths } from 'src/routes/paths';

import { hrisRpc } from 'src/lib/supabase';
import { blankAward } from 'src/lib/hris/bonuses';
import { overtimePlan, blankOvertime } from 'src/lib/hris/overtime';
import { adjustmentPlan, blankAdjustment } from 'src/lib/hris/adjustments';
import { methods, decisions, frequencies } from 'src/lib/hris/payroll-components';
import { units, blankLine, variablePlan } from 'src/lib/hris/variable-allowances';

import { Row, fmt, grid, money } from './ssu-shared';
import { AwardFields, AwardDetail } from './bonus-fields';
import { AdjustmentEditor, AdjustmentSnapshot } from './adjustment-fields';
import { AllowanceActions, PayrollApprovalNotice } from './allowance-actions';
import { OvertimeWeeks, OvertimeEditor, OvertimeSnapshot } from './overtime-fields';

const messages = {
  save: 'Draf disimpan',
  submit: 'Usulan dikirim ke Direktur',
  approve: 'Tunjangan disetujui',
  return: 'Usulan dikembalikan',
  discard: 'Draf dihapus',
};
const numberProps = { htmlInput: { inputMode: 'decimal', maxLength: 15 } };
const limit = { htmlInput: { maxLength: 500 } };
const firstDate = (month, effective) => (effective > month ? effective : month);

function LineEditor({ line, index, catalog, result, month, update, remove, honor, bonus }) {
  const component = catalog.find((c) => c.code === line.code && c.revision === line.revision);
  const unit = units[component?.method];
  const percentage = component?.method === 'basePercent';
  return (
    <Stack
      spacing={2}
      sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 2, minWidth: 0 }}
    >
      <TextField
        select
        label={(honor ? 'Jenis honor ' : 'Komponen ') + (index + 1)}
        value={component?.code ?? ''}
        error={!!line.code && !component}
        helperText={
          component
            ? [
                methods[component.method],
                frequencies[component.frequency],
                (honor || bonus) && 'Rangkap — ' + decisions[component.stack],
                component.eligibility,
                component.source,
              ]
                .filter(Boolean)
                .join(' · ')
            : line.code
              ? line.code + ' sudah berubah atau tidak tersedia. Pilih ulang.'
              : ''
        }
        onChange={(e) => {
          const c = catalog.find((x) => x.code === e.target.value);
          update({
            ...blankLine(firstDate(month, c.effective)),
            ...(bonus ? blankAward() : {}),
            code: c.code,
            revision: c.revision,
          });
        }}
      >
        {catalog.map((c) => (
          <MenuItem key={c.code} value={c.code} sx={{ whiteSpace: 'normal' }}>
            {c.name} · {c.code}
          </MenuItem>
        ))}
      </TextField>
      {component && (
        <>
          <TextField
            type="date"
            label={honor ? 'Tanggal penugasan' : 'Tanggal acuan'}
            value={line.date}
            onChange={(e) => update({ date: e.target.value })}
            slotProps={{
              inputLabel: { shrink: true },
              htmlInput: {
                min: firstDate(month, component.effective),
                max: new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0))
                  .toISOString()
                  .slice(0, 10),
              },
            }}
          />
          {bonus && <AwardFields line={line} update={update} />}
          {!bonus && (honor || component.frequency === 'once') && (
            <TextField
              label="Referensi unik kegiatan"
              value={line.event ?? ''}
              onChange={(e) => update({ event: e.target.value })}
              slotProps={{ htmlInput: { maxLength: 100 } }}
              helperText={
                honor
                  ? 'Gunakan referensi yang sama untuk kegiatan yang sama di semua cabang.'
                  : 'Gunakan nomor bukti yang sama untuk kegiatan yang sama.'
              }
            />
          )}
          {honor && (
            <TextField
              required
              label="Uraian tugas tambahan"
              multiline
              placeholder="Misalnya, penguji tahfidz kelas 9, sesi pagi"
              value={line.task ?? ''}
              onChange={(e) => update({ task: e.target.value })}
              slotProps={{ htmlInput: { maxLength: 250 } }}
              helperText="Jelaskan peran dan lingkup tugas tanpa mencantumkan nama santri."
            />
          )}
          {percentage && (
            <Typography variant="body2">
              Gaji pokok pada tanggal acuan ·{' '}
              {result?.base ? money(result.base.amount) : 'Belum tersedia'}
            </Typography>
          )}
          <Box sx={unit ? grid : {}}>
            {unit && (
              <TextField
                label={honor && unit === 'JP' ? 'JP tambahan' : 'Jumlah ' + unit}
                helperText={honor && unit === 'JP' ? 'Hanya JP di luar beban reguler.' : undefined}
                slotProps={numberProps}
                value={line.qty}
                onChange={(e) => update({ qty: e.target.value })}
              />
            )}
            <TextField
              fullWidth
              label={
                unit
                  ? 'Tarif per ' + unit + ' (Rp)'
                  : percentage
                    ? 'Persentase gaji pokok (%)'
                    : 'Nominal (Rp)'
              }
              slotProps={numberProps}
              value={line.rate}
              onChange={(e) => update({ rate: e.target.value })}
              helperText={
                component.method === 'rule'
                  ? 'Masukkan hasil perhitungan sesuai dokumen.'
                  : 'Tanpa pemisah ribuan.'
              }
            />
          </Box>
          {result?.error && (percentage || line.rate) && (
            <Typography variant="caption" color="warning.main">
              {result.error}
            </Typography>
          )}
        </>
      )}
      <Row sx={{ justifyContent: 'space-between' }}>
        <Typography variant="subtitle2">Subtotal · {money(result?.amount)}</Typography>
        <Button size="small" color="error" onClick={remove}>
          Hapus baris
        </Button>
      </Row>
    </Stack>
  );
}

function Snapshot({ record, honor, bonus }) {
  return (
    <>
      {record.items.map((x, i) => (
        <Box key={i} sx={{ borderBottom: 1, borderColor: 'divider', pb: 1 }}>
          <Row sx={{ justifyContent: 'space-between' }}>
            <Typography variant="subtitle2">{x.name}</Typography>
            <Typography variant="subtitle2">{money(x.amount)}</Typography>
          </Row>
          {bonus && <AwardDetail item={x} />}
          {honor && (
            <Typography variant="body2">
              {x.task} · Rangkap — {decisions[x.stack]}
            </Typography>
          )}
          <Typography variant="body2">
            {units[x.method]
              ? fmt(x.qty) + ' ' + units[x.method] + ' × ' + money(x.rate)
              : x.method === 'basePercent'
                ? fmt(x.rate) + '% × ' + money(x.base)
                : methods[x.method]}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {x.code} · v{x.revision} · {x.date} · {frequencies[x.frequency]}{' '}
            {!bonus && x.event && ' · ' + x.event}
          </Typography>
        </Box>
      ))}
      {!record.items.length && (
        <Typography>
          {bonus
            ? 'Tanpa insentif dan bonus bulan ini'
            : honor
              ? 'Tanpa honor bulan ini'
              : 'Tanpa tunjangan tidak tetap bulan ini'}
        </Typography>
      )}
      <Typography variant="body2">Dasar usulan · {record.basis}</Typography>
      {record.correction && (
        <Typography variant="body2">Alasan koreksi · {record.correction}</Typography>
      )}
      <Typography variant="caption" color="text.secondary">
        Dicatat {new Date(record.updated).toLocaleString('id-ID')}
      </Typography>
    </>
  );
}

export function VariableAllowanceDialog({ dialog, data, onClose, onSaved, kind, config }) {
  const adjustment = kind === 'adjustment';
  const bonus = kind === 'bonus';
  const honor = kind === 'honor';
  const overtime = kind === 'overtime';
  const { person, branch, record, edit, active } = dialog;
  const Line = adjustment ? AdjustmentEditor : overtime ? OvertimeEditor : LineEditor;
  const Details = adjustment ? AdjustmentSnapshot : overtime ? OvertimeSnapshot : Snapshot;
  const blank = adjustment ? blankAdjustment : overtime ? blankOvertime : blankLine;
  const title = config.dialogTitle ?? config.title;
  const draft = record?.status === 'draft';
  const [lines, setLines] = useState(() =>
    record?.items.length ? record.items : [blank(data.month)]
  );
  const [none, setNone] = useState(record?.items.length === 0);
  const [basis, setBasis] = useState(record?.basis ?? '');
  const [correction, setCorrection] = useState(
    record?.status === 'approved' ? '' : (record?.correction ?? '')
  );
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState('');
  const close = () => {
    if (!busy) onClose();
  };
  const month = data.month.slice(0, 7);
  const bases = data.bases?.filter((x) => x.employee === person.id && x.branch === branch.id);
  const plan = edit
    ? adjustment
      ? adjustmentPlan(lines, none, data.month)
      : overtime
        ? overtimePlan(
            lines,
            none,
            month,
            data.catalog,
            bases,
            data.fixed.filter((x) => x.employee === person.id && x.branch === branch.id)
          )
        : variablePlan(lines, none, month, data.catalog, bases, honor, bonus)
    : null;
  const total = edit && !confirm ? plan.total : record?.total;
  const previous = edit ? active : data.records.find((r) => r.id === record.previousId);
  async function act(action) {
    if (busy) return;
    const writing = action === 'submit' || action === 'save';
    const issue = writing
      ? plan.error ||
        (action === 'submit' && plan.warning) ||
        (!basis.trim() && 'Isi dasar usulan.') ||
        (active && !correction.trim() && 'Isi alasan koreksi.')
      : action === 'return' && !reason.trim() && 'Isi alasan pengembalian.';
    if (issue) {
      setError(issue);
      return;
    }
    setBusy(true);
    setError('');
    const target = edit && !draft ? null : record;
    try {
      const result = await hrisRpc(config.action, {
        p_employee: person.id,
        p_branch: branch.id,
        p_month: data.month,
        p_action: action,
        ...(action === 'approve_personal' ? { p_items: { grantId: record.personalGrantId } } : {}),
        p_id: target?.id ?? null,
        p_revision: target?.revision ?? 0,
        ...(writing
          ? {
              p_previous: active?.id ?? null,
              p_reason: active ? correction.trim() : null,
              p_items: plan.items,
              p_basis: basis.trim(),
              p_none: none,
            }
          : {}),
        ...(['return', 'approve_self', 'approve_personal'].includes(action)
          ? { p_reason: reason.trim() }
          : {}),
      });
      onSaved(
        result,
        (['approve', 'approve_self', 'approve_personal'].includes(action)
          ? title + ' disetujui'
          : messages[action]) +
          ' · ' +
          person.name
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open maxWidth="sm" fullWidth scroll="paper" onClose={close}>
      <DialogTitle sx={{ wordBreak: 'break-word' }}>
        {title} · {person.name}
        <Typography variant="body2" color="text.secondary">
          {branch.name} · {month}
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ wordBreak: 'break-word' }}>
          {record?.stale && (
            <Alert severity="warning">
              Keputusan asal berubah. Periksa dan pilih ulang komponen sebelum mengajukan revisi.
            </Alert>
          )}
          {previous && (
            <Alert severity="info">
              Koreksi untuk keputusan {money(previous.total)}. Rincian baru menggantikan seluruh
              rincian bulan ini setelah disetujui.
            </Alert>
          )}
          {record?.rejection && (
            <Alert severity="warning">Alasan pengembalian · {record.rejection}</Alert>
          )}
          {edit && confirm !== 'discard' ? (
            <>
              <Typography variant="body2">{config.guide}</Typography>
              <FormControlLabel
                control={<Checkbox checked={none} onChange={(e) => setNone(e.target.checked)} />}
                label={config.none}
              />
              {!none && (
                <>
                  {!adjustment && !data.catalog.length && (
                    <Alert severity="warning">
                      Belum ada komponen{' '}
                      {overtime
                        ? 'lembur per jam atau aturan khusus (bulanan atau sekali bayar)'
                        : title.toLowerCase()}{' '}
                      yang tersedia. Periksa{' '}
                      <a href={paths.dashboard.payrollComponents} target="_blank" rel="noreferrer">
                        Master Komponen Payroll
                      </a>
                      .
                    </Alert>
                  )}
                  {lines.map((line, i) => (
                    <Line
                      employee={person.id}
                      branch={branch.id}
                      bonus={bonus}
                      honor={honor}
                      key={i}
                      index={i}
                      line={line}
                      result={plan.results[i]}
                      catalog={data.catalog}
                      month={data.month}
                      update={(fields) =>
                        setLines(lines.map((x, n) => (n === i ? { ...x, ...fields } : x)))
                      }
                      remove={() => setLines(lines.filter((x, n) => n !== i))}
                    />
                  ))}
                  <Button
                    variant="outlined"
                    disabled={
                      (!adjustment && !data.catalog.length) || (overtime && lines.length >= 31)
                    }
                    onClick={() => setLines([...lines, blank(data.month)])}
                  >
                    {config.add}
                  </Button>
                  {overtime && <OvertimeWeeks weeks={plan.weeks} />}
                </>
              )}
              <TextField
                multiline
                required
                label={none && !honor ? 'Dasar usulan' : config.basis}
                helperText={none && overtime ? 'Cantumkan dokumen pemeriksaan.' : config.basisHelp}
                value={basis}
                slotProps={limit}
                onChange={(e) => setBasis(e.target.value)}
              />
              {active && (
                <TextField
                  required
                  multiline
                  label="Alasan koreksi"
                  slotProps={limit}
                  value={correction}
                  onChange={(e) => setCorrection(e.target.value)}
                />
              )}
            </>
          ) : (
            <>
              <Details record={record} honor={honor} bonus={bonus} />
              <PayrollApprovalNotice {...{ record, confirm, reason, setReason, busy }} />
              {confirm === 'discard' && (
                <Alert severity="warning">Hapus draf tersimpan beserta perubahannya?</Alert>
              )}
              {confirm === 'approve' && (
                <Alert severity="info">
                  Tetapkan total untuk bulan {month}? Persetujuan ini tidak menjalankan pembayaran.
                </Alert>
              )}
              {confirm === 'return' && (
                <TextField
                  multiline
                  required
                  label="Alasan pengembalian"
                  value={reason}
                  slotProps={limit}
                  onChange={(e) => setReason(e.target.value)}
                />
              )}
            </>
          )}
        </Stack>
      </DialogContent>
      <Row sx={{ px: 3, pt: 1.5, justifyContent: 'space-between' }}>
        <Typography variant="subtitle2">
          {adjustment ? 'Selisih bersih' : 'Total bulan ini'}
        </Typography>
        <Typography variant="h6">{money(total)}</Typography>
      </Row>
      {plan?.warning && !confirm && !error && <Alert severity="warning">{plan.warning}</Alert>}
      {error && <Alert severity="error">{error}</Alert>}
      <AllowanceActions
        {...{ busy, confirm, setConfirm, setError, close, act, edit, draft, record, reason }}
      />
    </Dialog>
  );
}
