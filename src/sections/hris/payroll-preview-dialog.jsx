import { useState } from 'react';

import {
  Alert,
  Stack,
  Button,
  Dialog,
  TextField,
  Typography,
  DialogTitle,
  DialogContent,
} from '@mui/material';

import { hrisRpc } from 'src/lib/supabase';

import { BpjsInputs, BpjsDetails } from './bpjs';
import { ThpInputs, ThpDetails } from './thp-fields';
import { TaxInputs, TaxDetails, initialTax } from './tax-fields';
import { RefundInputs, initialRefund, RefundDetails } from './refund-fields';
import { PeriodInputs, initialPeriod, PeriodDetails } from './period-fields';
import { AllowanceActions, PayrollApprovalNotice } from './allowance-actions';
import { BenefitInputs, initialBenefit, BenefitDetails } from './benefit-fields';
import { DeductionInputs, initialDeduction, DeductionDetails } from './deduction-fields';

const limit = { htmlInput: { maxLength: 500 } };
export function PayrollPreviewDialog({
  thp,
  periodCheck,
  benefit,
  refund,
  deduction,
  tax,
  scheme,
  config,
  data,
  dialog,
  onClose,
  onSaved,
}) {
  const { record, person, branch, active, edit } = dialog;
  const draft = record?.status === 'draft';
  const Details = thp
    ? ThpDetails
    : periodCheck
      ? PeriodDetails
      : benefit
        ? BenefitDetails
        : refund
          ? RefundDetails
          : deduction
            ? DeductionDetails
            : tax
              ? TaxDetails
              : BpjsDetails;
  const profile = tax === 'tax_profile';
  const previewLabel = thp
    ? 'Hitung ulang THP'
    : periodCheck
      ? 'Validasi kelengkapan'
      : benefit
        ? 'Hitung manfaat'
        : refund
          ? 'Hitung penggantian'
          : deduction
            ? 'Hitung potongan'
            : profile
              ? 'Periksa profil'
              : tax
                ? 'Hitung PPh 21'
                : 'Hitung iuran';
  const [input, setInput] = useState(() =>
    thp
      ? { verified: false }
      : periodCheck
        ? initialPeriod(record, person)
        : benefit
          ? initialBenefit(record?.items.input, data.month)
          : refund
            ? initialRefund(record?.items.input)
            : deduction
              ? initialDeduction(data.month, person.carry, record?.items.input)
              : tax
                ? initialTax(tax, data.month, person.profile, record?.items.input)
                : (record?.items.input ?? { date: data.month, programs: {}, reference: '' })
  );
  const [preview, setPreview] = useState(null);
  const [basis, setBasis] = useState(record?.basis ?? '');
  const [correction, setCorrection] = useState(
    record?.status === 'approved' ? '' : (record?.correction ?? '')
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState('');
  const close = () => {
    if (!busy) onClose();
  };
  function change(fields) {
    const next = { ...input, ...fields };
    if (profile && Number(next.first) <= Number(next.start)) {
      delete next.openingGross;
      delete next.openingDeduction;
      delete next.openingTax;
    }
    if (next.programs?.JP !== 'yes') delete next.cap;
    if (next.programs?.JKK !== 'yes') delete next.risk;
    setInput(next);
    setPreview(null);
    setError('');
  }
  async function act(action) {
    if (busy) return;
    const write = ['save', 'submit'].includes(action);
    if (write && !preview) {
      setError(previewLabel + ' dan periksa hasilnya terlebih dahulu.');
      return;
    }
    if (write && (!basis.trim() || (active && !correction.trim()))) {
      setError('Lengkapi dasar usulan dan alasan koreksi bila ada.');
      return;
    }
    const target = edit && !draft ? null : record;
    setBusy(true);
    setError('');
    try {
      const result = await hrisRpc(
        thp
          ? 'hris_thp_action'
          : periodCheck
            ? 'hris_period_action'
            : benefit
              ? 'hris_benefit_action'
              : refund
                ? 'hris_refund_action'
                : deduction
                  ? 'hris_deduction_action'
                  : tax
                    ? 'hris_tax_action'
                    : 'hris_bpjs_action',
        {
          p_action: action,
          ...(!thp && !periodCheck && !benefit && !refund && !deduction
            ? { p_scheme: tax ?? scheme }
            : {}),
          p_month: data.month,
          p_employee: person.id,
          p_branch: branch.id,
          p_id: target?.id ?? null,
          p_revision: target?.revision ?? 0,
          ...(action === 'preview' || write ? { p_items: input } : {}),
          ...(write
            ? {
                p_basis: basis.trim(),
                p_expected: preview,
                p_previous: active?.id ?? null,
                p_reason: active ? correction.trim() : null,
              }
            : {}),
          ...(action === 'approve_personal'
            ? { p_items: { grantId: record.personalGrantId } }
            : {}),
          ...(['approve_personal', 'approve_self', 'return', 'withdraw'].includes(action)
            ? { p_reason: reason.trim() }
            : {}),
        }
      );
      if (action === 'preview') {
        if (periodCheck) {
          const fingerprint = (checks) =>
            JSON.stringify([
              checks.calendarId,
              checks.anchor,
              checks.lines.map((l) => [
                l.kind,
                ['none', 'na'].includes(l.state) ? 'unknown' : l.state,
                l.sources.map((s) => [s.id, s.amount]),
              ]),
            ]);
          if (fingerprint(person.checks) !== fingerprint(result))
            throw new Error(
              'Jadwal atau sumber berubah. Tutup dan muat ulang sebelum memeriksa kembali.'
            );
        }
        setPreview(result);
        return;
      }
      const messages = {
        save: 'Draf disimpan',
        submit: 'Usulan dikirim ke Direktur',
        return: 'Usulan dikembalikan',
        withdraw: 'Usulan ditarik',
        discard: 'Draf dihapus',
      };
      onSaved(result, (messages[action] ?? config.title + ' disetujui') + ' · ' + person.name);
    } catch (e) {
      setError(e.message);
      setPreview(null);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open fullWidth maxWidth="sm" scroll="paper" onClose={close}>
      <DialogTitle sx={{ wordBreak: 'break-word' }}>
        {config.title} · {person.name}
        <Typography variant="body2">
          {branch.name} · {data.month.slice(0, profile ? 4 : 7)}
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ overflowWrap: 'anywhere' }}>
          {record?.stale && (
            <Alert severity="warning">Data sumber berubah. Periksa ulang sebelum penetapan.</Alert>
          )}
          {record?.rejection && <Alert severity="warning">{record.rejection}</Alert>}
          {edit && confirm !== 'discard' ? (
            <>
              {active && (
                <Alert severity="info">
                  Persetujuan revisi mengganti keputusan sebelumnya untuk periode ini.
                </Alert>
              )}
              {thp ? (
                <ThpInputs {...{ input, change, busy, person, preview }} />
              ) : periodCheck ? (
                <PeriodInputs {...{ input, change, busy, person }} />
              ) : benefit ? (
                <BenefitInputs {...{ input, change, busy, data }} />
              ) : refund ? (
                <RefundInputs {...{ input, change, busy, data }} />
              ) : deduction ? (
                <DeductionInputs {...{ input, change, busy, data, person }} />
              ) : tax ? (
                <TaxInputs {...{ input, change, busy, profile, person }} />
              ) : (
                <BpjsInputs {...{ input, change, busy, scheme }} />
              )}
              <Button disabled={busy} variant="outlined" onClick={() => act('preview')}>
                {previewLabel}
              </Button>
              {thp && preview && preview.ready && (
                <Alert severity="success">
                  THP dihitung ulang dari keputusan terkini. Periksa rincian sebelum mengajukan.
                </Alert>
              )}
              {preview &&
                !thp &&
                (periodCheck ? (
                  <Alert severity={preview.ready ? 'success' : 'warning'}>
                    {preview.total} dari {preview.lines.length} kelompok lengkap.{' '}
                    {preview.ready
                      ? 'Siap diajukan.'
                      : 'Periksa sumber dan konfirmasi TU. Draf dapat disimpan.'}
                  </Alert>
                ) : (
                  <Details items={preview} />
                ))}
              <TextField
                required
                multiline
                label="Dasar usulan"
                slotProps={limit}
                value={basis}
                onChange={(e) => setBasis(e.target.value)}
                helperText={
                  thp || periodCheck || benefit || refund || deduction || tax
                    ? 'Catat hasil verifikasi TU.'
                    : 'Catat pemeriksaan dasar upah, tarif dan kepesertaan.'
                }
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
              <Details items={record.items} />
              <Typography variant="body2">Dasar usulan · {record.basis}</Typography>
              {record.correction && (
                <Typography variant="body2">Alasan koreksi · {record.correction}</Typography>
              )}
              <PayrollApprovalNotice
                thp={thp}
                periodCheck={periodCheck}
                benefit={benefit}
                refund={refund}
                deduction={deduction}
                tax={tax}
                bpjs={!!scheme}
                {...{ record, confirm, reason, setReason, busy }}
              />
              {confirm === 'withdraw' && (
                <TextField
                  label="Alasan penarikan"
                  required
                  multiline
                  value={reason}
                  disabled={busy}
                  onChange={(e) => setReason(e.target.value)}
                  slotProps={{ htmlInput: { maxLength: 470 } }}
                />
              )}
              {confirm === 'return' && (
                <TextField
                  required
                  multiline
                  label="Alasan pengembalian"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  slotProps={limit}
                />
              )}
              {confirm === 'discard' && <Alert severity="warning">Hapus draf tersimpan?</Alert>}
              {confirm === 'approve' && (
                <Alert severity="info">Tetapkan {config.title} untuk periode ini?</Alert>
              )}
            </>
          )}
        </Stack>
      </DialogContent>
      {error && <Alert severity="error">{error}</Alert>}
      <AllowanceActions
        thp={thp}
        periodCheck={
          periodCheck || thp
            ? {
                incomplete: !preview?.ready,
                canWithdraw:
                  !edit && branch.draft && record?.status === 'proposed' && record.ownProposal,
              }
            : undefined
        }
        benefit={benefit}
        refund={refund}
        deduction={deduction}
        tax={tax}
        bpjs={!!scheme}
        {...{ busy, confirm, setConfirm, setError, close, act, edit, draft, record, reason }}
      />
    </Dialog>
  );
}
