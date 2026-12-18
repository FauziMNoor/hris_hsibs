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

const blank = () => ({
  code: '',
  date: '',
  ref: '',
  assignment: '',
  purpose: '',
  vendor: '',
  actual: '',
  eligible: '',
  advance: '',
  advanceRef: '',
  note: '',
});
export function initialRefund(old) {
  return { lines: old?.lines ?? [blank()], verified: false, none: false };
}
export function RefundGuide() {
  return (
    <Box component="details" sx={{ typography: 'body2' }}>
      <summary style={{ cursor: 'pointer' }}>Panduan bukti dan pertanggungjawaban panjar</summary>
      <Stack spacing={1} mt={1}>
        <div>
          Gunakan master Penggantian biaya untuk transportasi, penginapan atau belanja operasional
          sekolah dan asrama sesuai kebijakan HSIBS. Pilih bulan rencana penggantian.
        </div>
        <div>
          Satu baris untuk setiap bukti. Catat nomor register unik HSIBS yang merujuk ke dokumen
          asli. Pastikan biaya belum dibayar langsung oleh lembaga atau diklaim melalui komponen
          lain.
        </div>
        <div>
          Alokasikan panjar sekali per bagian biaya. Penggantian dihitung per bukti dari biaya yang
          diakui dikurangi panjar. TU menindaklanjuti sisa panjar secara terpisah. Tidak ada
          pemotongan gaji atau transfer otomatis.
        </div>
      </Stack>
    </Box>
  );
}
export function RefundInputs({ input, change, busy, data }) {
  const { lines } = input;
  const setLines = (next) => change({ lines: next, none: false, verified: false });
  return (
    <>
      {!data.catalog.length && (
        <Alert severity="warning">
          Simpan komponen Penggantian biaya di Master Komponen Payroll untuk bulan ini.
        </Alert>
      )}
      {lines.map((x, i) => {
        const set = (patch) =>
          setLines(lines.map((row, j) => (i === j ? { ...row, ...patch } : row)));
        const master = data.catalog.find((c) => c.code === x.code);
        const field = (key, label, mode = 'text', required = true) => (
          <TextField
            fullWidth
            required={required}
            disabled={busy}
            type={mode === 'numeric' ? 'text' : mode}
            label={label}
            value={x[key] ?? ''}
            slotProps={{
              inputLabel: { shrink: true },
              htmlInput: {
                name: key,
                maxLength: mode === 'numeric' ? 12 : key === 'ref' ? 80 : 250,
                inputMode: mode === 'numeric' ? 'numeric' : undefined,
              },
            }}
            onChange={(e) =>
              set({
                [key]: e.target.value,
                ...(key === 'advance' && !Number(e.target.value) ? { advanceRef: '' } : {}),
              })
            }
          />
        );
        return (
          <Stack
            spacing={2}
            key={i}
            sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 2 }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography variant="subtitle2">Bukti {i + 1}</Typography>
              <Button
                color="error"
                disabled={busy}
                onClick={() => setLines(lines.filter((_, j) => j !== i))}
              >
                Hapus bukti
              </Button>
            </Box>
            <TextField
              required
              select
              disabled={busy}
              label="Komponen master"
              value={master ? x.code : ''}
              onChange={(e) => set({ code: e.target.value })}
            >
              {data.catalog.map((c) => (
                <MenuItem value={c.code} key={c.code} sx={{ whiteSpace: 'normal' }}>
                  {c.name} · {c.code} · v{c.revision}
                </MenuItem>
              ))}
            </TextField>
            {x.code && !master && (
              <Alert severity="warning">
                Master {x.code} tidak tersedia. Periksa kembali komponen.
              </Alert>
            )}
            {master && [master.eligibility, master.source, master.effective].some(Boolean) && (
              <Typography variant="caption">
                {[
                  master.eligibility,
                  master.source,
                  master.effective && 'Berlaku ' + master.effective,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Typography>
            )}
            {field('ref', 'Nomor register bukti HSIBS')}
            {field('date', 'Tanggal bukti', 'date')}
            {field('assignment', 'Rujukan penugasan atau izin belanja')}
            {field('purpose', 'Keperluan dan lokasi kegiatan')}
            {field('vendor', 'Penyedia atau penerbit bukti')}
            <Box sx={grid}>
              {field('actual', 'Nilai bukti (Rp)', 'numeric')}
              {field('eligible', 'Biaya diakui (Rp)', 'numeric')}
            </Box>
            {field('advance', 'Alokasi panjar (Rp), isi 0 bila nihil', 'numeric')}
            {Number(x.advance) > 0 && field('advanceRef', 'Referensi panjar dinas')}
            {field(
              'note',
              'Alasan selisih atau catatan',
              'text',
              Number(x.actual) !== Number(x.eligible)
            )}
          </Stack>
        );
      })}
      <Button
        variant="outlined"
        disabled={busy || !data.catalog.length}
        onClick={() => setLines([...lines, blank()])}
      >
        Tambah bukti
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
          label="Nihil penggantian biaya bulan ini"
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
        label="Saya sudah memeriksa bukti, kebijakan, alokasi panjar dan kemungkinan klaim ganda."
      />
    </>
  );
}
export function RefundDetails({ items }) {
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle1">Penggantian di luar THP · {money(items.total)}</Typography>
      {items.input.none ? (
        <div>Nihil penggantian biaya</div>
      ) : (
        <Alert severity="info">
          Nilai bukti {money(items.actual)} · Diakui {money(items.eligible)} · Panjar{' '}
          {money(items.advance)}
        </Alert>
      )}
      {items.excess > 0 && (
        <Alert severity="warning">
          Sisa panjar {money(items.excess)} perlu ditindaklanjuti TU secara terpisah.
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
              {x.date} · {x.vendor} · {x.assignment}
            </div>
            <div>{x.purpose}</div>
            <div>
              Bukti {money(x.actual)} · Diakui {money(x.eligible)} · Panjar {money(x.advance)}{' '}
              {x.advanceRef}
            </div>
            <div>
              Penggantian {money(l.amount)} · Sisa panjar {money(l.excess)}
            </div>
            {x.note && <div>Catatan · {x.note}</div>}
            <Typography variant="caption">
              {[
                l.eligibility,
                l.source,
                l.tax && 'Objek PPh 21 menurut master · ' + decisions[l.tax],
              ]
                .filter(Boolean)
                .join(' · ')}
            </Typography>
          </Box>
        );
      })}
    </Stack>
  );
}
export function RefundTable({ approved, branches, view }) {
  const rows = approved.flatMap((r) =>
    r.items.lines.map((l, i) => {
      const x = r.items.input.lines[i];
      return [
        <Button key={r.id} onClick={() => view(r)}>
          {r.name}
        </Button>,
        branches.get(r.branch)?.name,
        l.ref,
        x.date,
        l.name,
        x.assignment,
        money(x.actual),
        money(x.eligible),
        money(x.advance),
        money(l.amount),
        money(l.excess),
      ];
    })
  );
  return (
    <DataTable
      headers={[
        'Pegawai',
        'Cabang',
        'Bukti',
        'Tanggal',
        'Komponen',
        'Penugasan',
        'Nilai bukti',
        'Diakui',
        'Panjar',
        'Penggantian',
        'Sisa panjar',
      ]}
      rows={rows}
      alignFrom={6}
      empty="Belum ada bukti disetujui yang masih berlaku."
    />
  );
}
