import {
  Box,
  Alert,
  Stack,
  Button,
  Checkbox,
  MenuItem,
  TextField,
  Typography,
  FormControlLabel,
} from '@mui/material';

import { grid, money, DataTable } from './ssu-shared';

const types = {
  kasbon: 'Kasbon HSIBS',
  installment: 'Angsuran utang HSIBS',
  coopLoan: 'Angsuran pinjaman koperasi',
  coop: 'Iuran koperasi',
  deposit: 'Titipan sukarela',
  advance: 'Uang muka upah',
  fine: 'Denda',
  damage: 'Ganti rugi',
  rent: 'Sewa',
  overpaid: 'Kelebihan pembayaran',
};
const allowed = new Map(
  Object.entries({
    KASBON: ['kasbon'],
    ANGSURAN: ['installment'],
    KOPERASI: ['coop', 'coopLoan'],
    TITIPAN: ['deposit'],
    UANG_MUKA: ['advance'],
    LEBIH_BAYAR: ['overpaid'],
  })
);
const actions = { run: 'Potong', pause: 'Tunda bulan ini', stop: 'Hentikan / cabut kuasa' };
const blank = (start) => ({
  start,
  action: 'run',
  code: '',
  type: '',
  ref: '',
  recipient: '',
  rate: '',
  proof: '',
});
export function initialDeduction(month, carry = [], old) {
  const inherited = (carry ?? []).map(
    (x) =>
      old?.lines.find((y) =>
        Object.keys(x).every((k) => ['action', 'note'].includes(k) || x[k] === y[k])
      ) ?? x
  );
  const lines = [...inherited, ...(old?.lines.filter((x) => x.start === month) ?? [])];
  if (!old && !lines.length) lines.push(blank(month));
  return { date: month, wage: '', available: '', ...old, lines, none: false, verified: false };
}
export function DeductionGuide() {
  return (
    <Box component="details" sx={{ typography: 'body2' }}>
      <summary style={{ cursor: 'pointer' }}>Panduan potongan dan saldo</summary>
      <Stack spacing={1} mt={1}>
        <div>
          Aktifkan komponen Potongan di Master Komponen Payroll. Pilih nominal atau aturan dan
          frekuensi bulanan untuk angsuran berulang. Gabungkan seluruh kewajiban pegawai dalam satu
          usulan di cabang penggajian.
        </div>
        <div>
          Untuk satu pembayaran upah per bulan, periksa batas gabungan 50% bagi potongan Pasal 63.
          Untuk pihak ketiga, periksa kuasa tertulis dan pencabutannya sesuai{' '}
          <a
            href="https://jdih.kemnaker.go.id/peraturan/baca_digital/1724"
            target="_blank"
            rel="noreferrer"
          >
            PP 36/2021 Pasal 63–65
          </a>
          .
        </div>
        <div>
          Proses berurutan setiap bulan. Sisa dari keputusan sebelumnya dibawa ke usulan berikutnya.
          Penghentian potongan tetap menyisakan utang yang belum lunas. Jadwal hanya estimasi dengan
          nominal tetap.
        </div>
      </Stack>
    </Box>
  );
}
export function DeductionInputs({ input, change, busy, data, person }) {
  const { lines } = input;
  const update = (patch) => change({ ...patch, verified: false });
  const setLines = (next) => update({ lines: next, none: false });
  const field = (obj, set, key, label, mode = 'text', locked = false) => (
    <TextField
      fullWidth
      required
      disabled={busy || locked}
      label={label}
      type={mode === 'numeric' ? 'text' : mode}
      value={mode === 'month' ? (obj[key]?.slice(0, 7) ?? '') : (obj[key] ?? '')}
      slotProps={{
        inputLabel: { shrink: true },
        htmlInput: {
          maxLength: mode === 'numeric' ? 12 : 250,
          name: key,
          inputMode: mode === 'numeric' ? 'numeric' : undefined,
        },
      }}
      onChange={(e) =>
        set({ [key]: e.target.value + (mode === 'month' && e.target.value ? '-01' : '') })
      }
    />
  );
  const running = lines.some((x) => x.action === 'run');
  return (
    <>
      {person.previousStale && (
        <Alert severity="warning">Periksa dan koreksi sumber bulan lalu terlebih dahulu.</Alert>
      )}
      {field(input, update, 'date', 'Tanggal pembayaran upah', 'date')}
      {running && (
        <>
          <Box sx={grid}>
            {field(input, update, 'wage', 'Upah pembayaran (Rp)', 'numeric')}
            {field(input, update, 'available', 'Dana tersedia (Rp)', 'numeric')}
          </Box>
          <Typography variant="caption">
            Masukkan upah sesuai bukti pembayaran yang direncanakan dan dana sebelum potongan ini
            setelah memperhitungkan PPh 21, BPJS dan kewajiban lain.
          </Typography>
        </>
      )}
      {!data.catalog.length && (
        <Alert severity="warning">Belum ada master potongan aktif untuk bulan ini.</Alert>
      )}
      {lines.map((x, i) => {
        const locked = x.start !== data.month;
        const set = (patch) =>
          setLines(lines.map((row, j) => (j === i ? { ...row, ...patch } : row)));
        const replace = (code, type) =>
          setLines(lines.map((row, j) => (j === i ? { ...blank(data.month), code, type } : row)));
        const item = (key, label, mode) => field(x, set, key, label, mode, locked);
        const loan = ['kasbon', 'installment', 'coopLoan'].includes(x.type);
        const external = ['coop', 'deposit', 'coopLoan'].includes(x.type);
        const proof = ['fine', 'damage', 'advance'].includes(x.type)
          ? 'Rujukan ketentuan PK, PP atau PKB'
          : x.type === 'overpaid'
            ? 'Bukti rekonsiliasi lebih bayar'
            : loan || x.type === 'rent'
              ? 'Rujukan perjanjian tertulis'
              : 'Bukti permintaan pegawai';
        return (
          <Stack
            key={i}
            spacing={2}
            sx={{ p: 2, border: 1, borderColor: 'divider', borderRadius: 2 }}
          >
            <Typography variant="subtitle2">
              Potongan {i + 1} · {locked ? 'Lanjutan sejak ' + x.start.slice(0, 7) : 'Baru'}
            </Typography>
            {locked ? (
              <>
                <div>
                  {x.code} · {types[x.type]} · {x.ref} · {x.recipient}
                  <br />
                  {x.proof} {x.authority} · {money(x.rate)} / bulan{' '}
                  {loan ? ' · Saldo ' + money(x.balance) : ' · Sampai ' + x.end.slice(0, 7)}
                </div>
                <TextField
                  select
                  label="Tindakan"
                  disabled={busy}
                  value={x.action}
                  onChange={(e) => set({ action: e.target.value, note: '' })}
                >
                  {Object.entries(actions).map(([k, v]) => (
                    <MenuItem key={k} value={k}>
                      {v}
                    </MenuItem>
                  ))}
                </TextField>
                {x.action !== 'run' && field(x, set, 'note', 'Alasan dan bukti')}
                {loan && x.action === 'stop' && (
                  <Alert severity="warning">
                    Sisa utang tetap tercatat. Jadwal tidak dilanjutkan.
                  </Alert>
                )}
              </>
            ) : (
              <>
                <TextField
                  required
                  select
                  disabled={busy}
                  label="Komponen master"
                  value={x.code}
                  onChange={(e) => replace(e.target.value, allowed.get(e.target.value)?.[0] ?? '')}
                >
                  {data.catalog.map((c) => (
                    <MenuItem key={c.code} value={c.code}>
                      {c.name} · {c.code} · v{c.revision}
                    </MenuItem>
                  ))}
                </TextField>
                {x.code && (
                  <TextField
                    required
                    select
                    label="Jenis potongan"
                    disabled={busy}
                    value={x.type}
                    onChange={(e) => replace(x.code, e.target.value)}
                  >
                    {(allowed.get(x.code) ?? Object.keys(types)).map((k) => (
                      <MenuItem key={k} value={k}>
                        {types[k]}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
                {x.type && (
                  <>
                    {item('ref', 'Referensi unik kewajiban')}
                    {item('recipient', 'Penerima dana')}
                    {loan && item('balance', 'Saldo awal (Rp)', 'numeric')}
                    {item('rate', loan ? 'Angsuran bulanan (Rp)' : 'Nominal (Rp)', 'numeric')}
                    {item('proof', proof)}
                    {external && item('authority', 'Surat kuasa aktif')}
                    {external && !loan && item('end', 'Bulan terakhir kuasa', 'month')}
                  </>
                )}
                <Button
                  disabled={busy}
                  color="error"
                  onClick={() => setLines(lines.filter((_, j) => i !== j))}
                >
                  Hapus baris
                </Button>
              </>
            )}
          </Stack>
        );
      })}
      <Button
        disabled={busy || !data.catalog.length}
        onClick={() => setLines([...lines, blank(data.month)])}
      >
        Tambah potongan
      </Button>
      {!lines.length && (
        <FormControlLabel
          control={
            <Checkbox
              disabled={busy}
              checked={input.none}
              onChange={(e) => update({ none: e.target.checked })}
            />
          }
          label="Nihil potongan lain bulan ini"
        />
      )}
      <FormControlLabel
        control={
          <Checkbox
            disabled={busy}
            checked={input.verified}
            onChange={(e) => change({ verified: e.target.checked })}
          />
        }
        label="Saya sudah memeriksa dasar potongan, saldo, dana dan status kuasa sesuai bukti."
      />
    </>
  );
}
function schedule(x) {
  if (x.action === 'stop') return 'Dihentikan';
  return x.remaining === 0 ? 'Lunas dalam rencana' : (x.finalMonth?.slice(0, 7) ?? 'Sekali');
}
export function DeductionDetails({ items }) {
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle1">Total potongan · {money(items.total)}</Typography>
      <div>Tanggal · {items.input.date}</div>
      {items.total > 0 && (
        <Alert severity="info">
          Upah {money(items.input.wage)} · Maksimum dari komponen {money(items.source.max)}
          <br />
          Pasal 63 · {money(items.limited)} dari batas {money(items.limit)}
          <br />
          Pihak ketiga · {money(items.third)}
          <br />
          Dana tersedia {money(items.input.available)} · Sisa {money(items.availableAfter)}
        </Alert>
      )}
      {items.input.none && <div>Nihil potongan lain</div>}
      {items.lines.map((x) => (
        <Box key={x.ref} sx={{ typography: 'body2', borderTop: 1, borderColor: 'divider', pt: 1 }}>
          <strong>
            {x.name} · {x.code} {x.revision && 'v' + x.revision} · {x.ref}
          </strong>
          <div>
            {types[x.type]} · {x.recipient} · {x.third ? 'Pihak ketiga' : 'Pasal 63'}
          </div>
          <div>
            {x.proof} {x.authority && ' · Kuasa ' + x.authority}
          </div>
          <div>
            {actions[x.action]} · {money(x.amount)} dari nominal {money(x.rate)} · {schedule(x)}
          </div>
          {x.remaining != null && (
            <div>
              Saldo awal {money(x.balance)} · Sisa {money(x.remaining)}{' '}
              {x.lastAmount != null && ' · Angsuran terakhir ' + money(x.lastAmount)}
            </div>
          )}
          {x.note && <div>{x.note}</div>}
        </Box>
      ))}
    </Stack>
  );
}
export function DeductionTable({ approved, branches, view }) {
  return (
    <DataTable
      headers={[
        'Pegawai',
        'Cabang',
        'Referensi',
        'Penerima',
        'Tindakan',
        'Saldo awal',
        'Potongan',
        'Sisa utang',
        'Estimasi akhir',
        'Angsuran terakhir',
      ]}
      alignFrom={5}
      empty="Belum ada rincian potongan yang disetujui dan masih berlaku."
      rows={approved.flatMap((r) =>
        r.items.lines.map((x) => [
          <Button key={r.id} onClick={() => view(r)}>
            {r.name}
          </Button>,
          branches.get(r.branch)?.name,
          x.ref + ' · ' + types[x.type],
          x.recipient,
          actions[x.action],
          money(x.balance),
          money(x.amount),
          money(x.remaining),
          schedule(x),
          money(x.lastAmount),
        ])
      )}
    />
  );
}
