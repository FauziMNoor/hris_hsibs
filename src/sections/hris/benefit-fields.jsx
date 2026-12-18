import {
  Box,
  Stack,
  Alert,
  Button,
  MenuItem,
  Checkbox,
  TextField,
  Typography,
  FormControlLabel,
} from '@mui/material';

import { decisions } from 'src/lib/hris/payroll-components';

import { grid, money, DataTable } from './ssu-shared';

const modes = {
  goods: 'Natura · barang',
  individual: 'Kenikmatan individual',
  shared: 'Kenikmatan bersama',
};
const blank = (month) => ({
  code: '',
  start: month,
  end: '',
  ref: '',
  mode: '',
  description: '',
  proof: '',
  cost: '',
  taxable: '',
  taxProof: '',
});
export function initialBenefit(old, month) {
  return { lines: old?.lines ?? [blank(month)], verified: false, none: false };
}
export function BenefitGuide() {
  return (
    <Box component="details" sx={{ typography: 'body2' }}>
      <summary style={{ cursor: 'pointer' }}>
        Panduan penilaian manfaat dan pemakaian bersama
      </summary>
      <Stack spacing={1} mt={1}>
        <div>
          Gunakan master Fasilitas nonkas. Catat manfaat setiap bulan di cabang penggajian pegawai.
          Pisahkan uang makan tunai dan penggantian belanja dinas.
        </div>
        <div>
          Untuk barang, catat biaya lembaga dan nilai natura sesuai dasar penilaian. Untuk
          kenikmatan, masukkan biaya periode penggunaan. Tanggal tidak memicu prorata lagi.
        </div>
        <div>
          Untuk mes atau kendaraan bersama, gunakan ID, komponen, biaya total, satuan dan total
          pemakaian yang sama bagi semua pemakai. Biaya dibagi menurut pemakaian masing-masing dan
          dibulatkan ke bawah ke rupiah utuh. Cocokkan sisa pembulatan dan alokasi dengan catatan
          TU.
        </div>
        <div>
          Verifikasi perlakuan, batas dan pengecualian sesuai{' '}
          <a
            href="https://jdih.kemenkeu.go.id/api/download/dce5daf1-d4e5-4bd1-bc4e-2c086ae33c04/2023pmkeuangan066.pdf"
            target="_blank"
            rel="noreferrer"
          >
            PMK 66 Tahun 2023
          </a>{' '}
          dan aturan pada periode terkait. Setelah persetujuan atau koreksi, periksa kembali PPh 21.
        </div>
      </Stack>
    </Box>
  );
}
export function BenefitInputs({ input, change, busy, data }) {
  const { lines } = input;
  const setLines = (next) => change({ lines: next, none: false, verified: false });
  return (
    <>
      {!data.catalog.length && (
        <Alert severity="warning">
          Simpan komponen Fasilitas nonkas di Master Komponen Payroll untuk bulan ini.
        </Alert>
      )}
      {lines.map((x, i) => {
        const set = (patch) =>
          setLines(lines.map((row, j) => (i === j ? { ...row, ...patch } : row)));
        const master = data.catalog.find((c) => c.code === x.code);
        const shared = x.mode === 'shared';
        const field = (key, label, mode = 'text', hint) => (
          <TextField
            fullWidth
            required
            disabled={busy}
            type={mode === 'numeric' ? 'text' : mode}
            label={label}
            value={x[key] ?? ''}
            helperText={hint}
            slotProps={{
              inputLabel: { shrink: true },
              htmlInput: {
                name: key,
                maxLength: mode === 'numeric' ? 12 : key === 'ref' ? 80 : 250,
                inputMode: mode === 'numeric' ? 'numeric' : undefined,
              },
            }}
            onChange={(e) => set({ [key]: e.target.value })}
          />
        );
        return (
          <Stack
            spacing={2}
            key={i}
            sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 2 }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography variant="subtitle2">Manfaat {i + 1}</Typography>
              <Button
                color="error"
                disabled={busy}
                onClick={() => setLines(lines.filter((_, j) => j !== i))}
              >
                Hapus baris
              </Button>
            </Box>
            <TextField
              required
              select
              disabled={busy}
              label="Komponen master"
              value={master ? x.code : ''}
              onChange={(e) => set({ code: e.target.value, taxable: '', taxProof: '' })}
            >
              {data.catalog.map((c) => (
                <MenuItem value={c.code} key={c.code} sx={{ whiteSpace: 'normal' }}>
                  {c.name} · {c.code} · v{c.revision}
                </MenuItem>
              ))}
            </TextField>
            {x.code && !master && (
              <Alert severity="warning">
                Periksa kembali komponen {x.code} yang tidak tersedia.
              </Alert>
            )}
            {master && (
              <Typography variant="caption">
                {[
                  master.eligibility,
                  master.source,
                  master.effective && 'Berlaku ' + master.effective,
                  'Objek PPh 21 menurut master · ' + decisions[master.tax],
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Typography>
            )}
            <TextField
              select
              required
              disabled={busy}
              label="Bentuk manfaat"
              value={x.mode}
              onChange={(e) => {
                const next = { ...x, mode: e.target.value, cost: '', taxable: '', taxProof: '' };
                for (const k of ['value', 'unit', 'units', 'capacity']) delete next[k];
                setLines(lines.map((row, j) => (j === i ? next : row)));
              }}
            >
              {Object.entries(modes).map(([key, v]) => (
                <MenuItem key={key} value={key}>
                  {v}
                </MenuItem>
              ))}
            </TextField>
            {field(
              'ref',
              'ID fasilitas atau pemberian',
              'text',
              shared
                ? 'Gunakan ID yang sama untuk seluruh pemakai.'
                : 'Gunakan ID unik per pemberian bulan ini.'
            )}
            {field('description', 'Uraian dan lokasi fasilitas')}
            <Box sx={grid}>
              {field('start', 'Mulai', 'date')}
              {field('end', 'Sampai', 'date')}
            </Box>
            {field('proof', 'Bukti hak dan dasar penilaian')}
            {field('cost', shared ? 'Biaya seluruh pemakai (Rp)' : 'Biaya lembaga (Rp)', 'numeric')}
            {x.mode === 'goods' && field('value', 'Nilai natura (Rp)', 'numeric')}
            {shared && (
              <>
                {field(
                  'unit',
                  'Satuan pemakaian',
                  'text',
                  'Misalnya malam menginap atau kilometer.'
                )}
                <Box sx={grid}>
                  {field('units', 'Porsi pegawai', 'numeric')}
                  {field('capacity', 'Total pemakaian', 'numeric')}
                </Box>
              </>
            )}
            {field(
              'taxable',
              'Bagian kena pajak (Rp)',
              'numeric',
              'Isi 0 jika seluruh manfaat dikecualikan.'
            )}
            {field('taxProof', 'Dasar pajak atau pengecualian')}
          </Stack>
        );
      })}
      <Button
        variant="outlined"
        disabled={busy || !data.catalog.length}
        onClick={() => setLines([...lines, blank(data.month)])}
      >
        Tambah manfaat
      </Button>
      {!lines.length && (
        <FormControlLabel
          control={
            <Checkbox
              disabled={busy}
              checked={input.none}
              onChange={(e) => change({ none: e.target.checked, verified: false })}
            />
          }
          label="Nihil manfaat nonkas bulan ini"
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
        label="Saya sudah memeriksa hak, bukti pemakaian, alokasi biaya dan perlakuan pajak."
      />
    </>
  );
}
function usage(l) {
  return l.pool.mode === 'shared'
    ? l.units + ' / ' + l.pool.capacity + ' ' + l.pool.unit + ' · ' + money(l.pool.cost)
    : modes[l.pool.mode];
}
export function BenefitDetails({ items }) {
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle1">Biaya lembaga · {money(items.total)}</Typography>
      {items.input.none ? (
        <div>Nihil manfaat nonkas</div>
      ) : (
        <Alert severity="info">
          Nilai manfaat {money(items.value)} · Masuk bruto PPh 21 {money(items.taxable)}. Manfaat
          tidak menambah penghasilan tunai.
        </Alert>
      )}
      {items.lines.map((l, i) => {
        const x = items.input.lines[i];
        return (
          <Box
            key={l.ref}
            sx={{ typography: 'body2', borderTop: 1, borderColor: 'divider', pt: 1 }}
          >
            <strong>
              {l.ref} · {l.name} ({l.code} v{l.revision})
            </strong>
            <div>
              {x.start} sampai {x.end} · {x.description}
            </div>
            <div>{x.proof}</div>
            <div>{usage(l)}</div>
            <div>
              Biaya lembaga {money(l.cost)} · Nilai manfaat {money(l.value)}
            </div>
            <div>
              Kena pajak {money(l.taxable)} · {x.taxProof}
            </div>
            <Typography variant="caption">
              {[l.eligibility, l.source, 'Objek PPh 21 menurut master · ' + decisions[l.tax]]
                .filter(Boolean)
                .join(' · ')}
            </Typography>
          </Box>
        );
      })}
    </Stack>
  );
}
export function BenefitTable({ approved, branches, view }) {
  const sum = (key) =>
    money(approved.length ? approved.reduce((n, r) => n + r.items[key], 0) : null);
  const rows = approved.flatMap((r) =>
    r.items.lines.map((l, i) => {
      const x = r.items.input.lines[i];
      return [
        <Button key={r.id} onClick={() => view(r)}>
          {r.name}
        </Button>,
        branches.get(r.branch)?.name,
        l.ref,
        l.name,
        x.start + ' – ' + x.end,
        usage(l),
        money(l.cost),
        money(l.value),
        money(l.taxable),
      ];
    })
  );
  return (
    <Stack spacing={2}>
      <Typography variant="subtitle2">
        Nilai manfaat {sum('value')} · Bagian kena pajak {sum('taxable')}
      </Typography>
      <DataTable
        headers={[
          'Pegawai',
          'Cabang',
          'ID',
          'Komponen',
          'Periode',
          'Pemakaian',
          'Biaya lembaga',
          'Nilai manfaat',
          'Kena pajak',
        ]}
        rows={rows}
        alignFrom={6}
        empty="Belum ada rincian manfaat yang disetujui dan masih berlaku."
      />
    </Stack>
  );
}
