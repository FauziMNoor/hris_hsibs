import { Alert, Button, TextField, DialogActions } from '@mui/material';

function personalApproval(record) {
  return (
    record?.status === 'proposed' &&
    record.ownProposal === true &&
    record.recipientConflict === true &&
    !!record.personalGrantId
  );
}

export function PayrollApprovalNotice({
  record,
  confirm,
  reason,
  setReason,
  busy,
  bpjs = false,
  thp,
  periodCheck,
  benefit,
  refund,
  deduction,
  tax,
}) {
  if (record.selfApproved)
    return (
      <Alert severity="info">
        {record.personalApproved
          ? thp
            ? 'THP pribadi · Disetujui oleh Direktur selaku pengusul dan penerima.'
            : periodCheck
              ? 'Validasi pribadi · Disetujui oleh Direktur selaku pengusul dan pegawai terkait.'
              : benefit
                ? 'Manfaat pribadi · Disetujui oleh Direktur selaku pengusul dan penerima.'
                : refund
                  ? 'Penggantian biaya pribadi · Disetujui oleh Direktur selaku pengusul dan penerima.'
                  : deduction
                    ? 'Potongan pribadi · Disetujui oleh Direktur selaku pengusul dan pegawai terkait.'
                    : tax
                      ? 'Pajak pribadi · Disetujui oleh Direktur selaku pengusul dan wajib pajak.'
                      : bpjs
                        ? 'Iuran pribadi · Disetujui oleh Direktur selaku pengusul dan peserta.'
                        : 'Penghasilan pribadi · Disetujui oleh Direktur selaku pengusul dan penerima.'
          : 'Pengecualian Direktur · Disetujui oleh pengusul.'}
        {record.selfApprovalReason && ' Alasan · ' + record.selfApprovalReason}
      </Alert>
    );
  if (record.status !== 'proposed') return null;
  const personal = personalApproval(record);
  if (record.recipientConflict && !personal)
    return (
      <Alert severity="warning">
        {record.ownProposal && record.personalGrantId === null
          ? 'Anda adalah penerima. Periksa mandat persetujuan pribadi untuk komponen ini, izin gaji cabang dan tautan akun HIBRO aktif.'
          : 'Anda adalah penerima. Keputusan harus dibuat oleh pemegang mandat lain.'}
      </Alert>
    );
  if (!record.ownProposal) return null;
  if (!personal && !record.canApproveOwn)
    return (
      <Alert severity="info">
        Usulan Anda memerlukan pemutus lain atau mandat Pengecualian Direktur beserta mandat gaji
        cabang.
      </Alert>
    );
  return (
    <>
      <Alert severity={personal ? 'warning' : 'info'}>
        {personal
          ? thp
            ? 'Anda mengajukan proyeksi THP pribadi. Periksa sumber dan nilai bersih. Mandat serta alasan Anda dicatat dalam audit.'
            : periodCheck
              ? 'Anda memeriksa kelengkapan payroll pribadi. Keputusan ini hanya berlaku untuk pemeriksaan Anda. Mandat dan alasan dicatat dalam audit.'
              : benefit
                ? 'Anda mengajukan manfaat pribadi. Periksa alokasi dan dasar pajak. Mandat dan alasan dicatat dalam audit.'
                : refund
                  ? 'Anda mengajukan penggantian biaya pribadi. Periksa bukti dan panjar. Mandat serta alasan Anda dicatat dalam audit.'
                  : deduction
                    ? 'Anda mengajukan potongan pribadi. Periksa saldo dan kuasa. Mandat dan alasan Anda dicatat dalam audit.'
                    : tax
                      ? 'Anda mengajukan data pajak sendiri. Periksa profil dan bukti. Mandat serta alasan dicatat dalam audit.'
                      : bpjs
                        ? 'Anda mengajukan iuran untuk diri sendiri. Periksa kedua porsi iuran. Mandat dan alasan Anda dicatat dalam audit.'
                        : 'Anda mengajukan dan menerima penghasilan ini. Periksa nominal dan bukti. Identitas, mandat dan alasan Anda akan dicatat dalam audit.'
          : 'Pengecualian Direktur · Anda mengajukan usulan ini. Alasan persetujuan dan identitas Anda akan dicatat dalam audit.'}
      </Alert>
      {['approve_self', 'approve_personal'].includes(confirm) && (
        <TextField
          required
          autoFocus
          multiline
          minRows={2}
          label={
            personal
              ? thp
                ? 'Alasan persetujuan THP pribadi'
                : periodCheck
                  ? 'Alasan persetujuan validasi pribadi'
                  : benefit
                    ? 'Alasan persetujuan manfaat pribadi'
                    : refund
                      ? 'Alasan persetujuan penggantian biaya pribadi'
                      : deduction
                        ? 'Alasan persetujuan potongan pribadi'
                        : tax
                          ? 'Alasan persetujuan pajak pribadi'
                          : bpjs
                            ? 'Alasan persetujuan iuran pribadi'
                            : 'Alasan persetujuan penghasilan pribadi'
              : 'Alasan persetujuan usulan sendiri'
          }
          value={reason}
          disabled={busy}
          onChange={(e) => setReason(e.target.value)}
          slotProps={{ htmlInput: { maxLength: 1000 } }}
          helperText="Periksa nominal dan bukti sebelum menetapkan. Persetujuan tidak menjalankan pembayaran."
        />
      )}
    </>
  );
}

export function AllowanceActions({
  thp,
  periodCheck,
  benefit,
  refund,
  deduction,
  tax,
  bpjs = false,
  busy,
  confirm,
  setConfirm,
  setError,
  close,
  act,
  edit,
  draft,
  record,
  reason = '',
}) {
  return (
    <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
      <Button
        disabled={busy}
        onClick={() => {
          if (confirm) {
            setConfirm('');
            setError('');
          } else close();
        }}
      >
        {confirm ? 'Batal' : 'Tutup'}
      </Button>
      {periodCheck?.canWithdraw && !confirm && (
        <Button disabled={busy} color="warning" onClick={() => setConfirm('withdraw')}>
          Tarik usulan
        </Button>
      )}
      {confirm ? (
        <Button
          disabled={
            busy ||
            (['approve_self', 'approve_personal', 'withdraw'].includes(confirm) && !reason.trim())
          }
          variant="contained"
          color={
            ['approve', 'approve_self', 'approve_personal'].includes(confirm)
              ? 'primary'
              : 'warning'
          }
          onClick={() => act(confirm)}
        >
          {
            {
              return: 'Kirim alasan',
              approve: 'Setujui dan tetapkan',
              approve_personal: 'Konfirmasi persetujuan pribadi',
              approve_self: 'Konfirmasi persetujuan sendiri',
              withdraw: 'Konfirmasi penarikan',
              discard: 'Hapus draf',
            }[confirm]
          }
        </Button>
      ) : edit ? (
        <>
          {draft && (
            <Button disabled={busy} color="error" onClick={() => setConfirm('discard')}>
              Hapus draf
            </Button>
          )}
          <Button disabled={busy} variant="outlined" onClick={() => act('save')}>
            Simpan draf
          </Button>
          <Button
            disabled={busy || periodCheck?.incomplete}
            variant="contained"
            onClick={() => act('submit')}
          >
            Ajukan ke Direktur
          </Button>
        </>
      ) : personalApproval(record) ? (
        <Button disabled={busy} variant="contained" onClick={() => setConfirm('approve_personal')}>
          {thp
            ? 'Setujui THP pribadi'
            : periodCheck
              ? 'Setujui validasi pribadi'
              : benefit
                ? 'Setujui manfaat pribadi'
                : refund
                  ? 'Setujui penggantian pribadi'
                  : deduction
                    ? 'Setujui potongan pribadi'
                    : tax
                      ? 'Setujui pajak pribadi'
                      : bpjs
                        ? 'Setujui iuran pribadi'
                        : 'Setujui penghasilan pribadi'}
        </Button>
      ) : record.canApproveOwn && record.ownProposal && !record.recipientConflict ? (
        <Button disabled={busy} variant="contained" onClick={() => setConfirm('approve_self')}>
          Setujui usulan sendiri
        </Button>
      ) : (
        record.canDecide && (
          <>
            <Button disabled={busy} color="warning" onClick={() => setConfirm('return')}>
              Kembalikan
            </Button>
            <Button disabled={busy} variant="contained" onClick={() => setConfirm('approve')}>
              Setujui
            </Button>
          </>
        )
      )}
    </DialogActions>
  );
}
