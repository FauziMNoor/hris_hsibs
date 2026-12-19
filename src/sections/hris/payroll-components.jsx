import { useState, useEffect } from 'react';

import {
  Box,
  Card,
  Chip,
  Stack,
  Alert,
  Table,
  Button,
  Dialog,
  MenuItem,
  TableRow,
  TableBody,
  TableCell,
  TableHead,
  TextField,
  IconButton,
  Typography,
  DialogTitle,
  DialogContent,
  DialogActions,
  TableContainer,
} from '@mui/material';

import { hrisRpc } from 'src/lib/supabase';
import { DashboardContent } from 'src/layouts/dashboard';
import {
  kinds,
  groups,
  methods,
  reviews,
  groupOf,
  examples,
  decisions,
  frequencies,
  componentError,
  blankDefinition,
  latestComponents,
} from 'src/lib/hris/payroll-components';

import { Iconify } from 'src/components/iconify';
import { LoadingScreen } from 'src/components/loading-screen';

const ruleHelp = {
  tax: 'Apakah nilai komponen ini termasuk penghasilan yang dikenai PPh 21? Jika hanya sebagian yang kena pajak atau perlu diperiksa per pegawai, pilih “Perlu ditinjau”.',
  health: 'Apakah nilai komponen ini ikut dihitung saat menentukan iuran BPJS Kesehatan?',
  employment:
    'Apakah nilai komponen ini ikut dihitung saat menentukan iuran BPJS Ketenagakerjaan? Jika ketentuannya berbeda antarprogram, pilih “Perlu ditinjau”.',
  thr: 'Apakah nilai komponen ini ikut dijumlahkan saat menentukan besarnya THR pegawai?',
  overtime: 'Apakah nilai komponen ini ikut dihitung saat menentukan tarif lembur per jam?',
  prorate:
    'Jika pegawai hanya berhak atas komponen ini selama sebagian bulan, apakah nilainya disesuaikan dengan jumlah hari yang menjadi haknya?',
  stack:
    'Bolehkah satu pegawai menerima komponen dengan kode yang sama lebih dari sekali dalam satu periode?',
};

function Choice({ options, ...props }) {
  return (
    <TextField fullWidth select {...props}>
      {Object.entries(options).map(([value, label]) => (
        <MenuItem key={value} value={value}>
          {label}
        </MenuItem>
      ))}
    </TextField>
  );
}
const columns = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } };

function Editor({ item, onSubmit, onError, usedCodes }) {
  const [code, setCode] = useState(item?.code ?? '');
  const [draft, setDraft] = useState(item?.definition ?? {});
  const [help, setHelp] = useState(null);
  // Simpan hanya isian pengguna agar pergantian kategori hanya mengganti nilai bawaan.
  const form = item ? draft : { ...blankDefinition(draft.kind), ...draft };
  const available = examples.filter((example) => !usedCodes.has(example.code));
  const field = (key) => ({
    value: form[key],
    onChange: (e) => setDraft({ ...draft, [key]: e.target.value }),
  });
  function submit(e) {
    e.preventDefault();
    const definition = {
      ...form,
      name: form.name.trim(),
      eligibility: form.eligibility.trim(),
      source: form.source.trim(),
    };
    const issue =
      !item && usedCodes.has(code)
        ? 'Kode sudah ada di katalog atau arsip. Gunakan kode lain.'
        : componentError(code, definition);
    onError(issue);
    if (!issue) onSubmit(code, definition);
  }
  return (
    <Stack component="form" id="component-form" spacing={2.5} onSubmit={submit} sx={{ pt: 1 }}>
      {!item &&
        !code &&
        !form.name &&
        !form.kind &&
        !form.frequency &&
        !form.method &&
        available.length > 0 && (
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Mulai dari contoh atau isi sendiri
            </Typography>
            <Stack direction="row" useFlexGap flexWrap="wrap" spacing={1}>
              {available.map(({ code: exampleCode, ...example }) => (
                <Chip
                  key={exampleCode}
                  label={example.name}
                  variant="outlined"
                  onClick={() => {
                    setCode(exampleCode);
                    setDraft({ ...draft, ...example });
                  }}
                />
              ))}
            </Stack>
            <Typography variant="caption" color="text.secondary">
              Sesuaikan contoh dengan kebijakan HSIBS sebelum menyimpan.
            </Typography>
          </Box>
        )}
      <Box sx={columns}>
        <TextField
          required
          disabled={!!item}
          label="Kode"
          placeholder="T_WALI"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          helperText="Kode permanen dan unik"
          slotProps={{ htmlInput: { maxLength: 30 } }}
        />
        <TextField
          required
          label="Nama komponen"
          placeholder="Tunjangan wali kelas"
          {...field('name')}
          slotProps={{ htmlInput: { maxLength: 100 } }}
        />
        <Choice
          required
          label="Kategori"
          options={kinds}
          {...field('kind')}
          helperText={form.kind ? groups[groupOf(form.kind)] : ''}
        />
        <Choice required label="Frekuensi" options={frequencies} {...field('frequency')} />
      </Box>
      <Choice required label="Cara hitung" options={methods} {...field('method')} />
      {form.kind === 'benefit' && (
        <Alert severity="info">
          Untuk Fasilitas &amp; Manfaat Nonkas pilih Bulanan atau Sekali bayar. Gunakan Nominal, Per
          hari, Per kegiatan atau Aturan khusus. TU memasukkan total biaya periode sesuai bukti dan
          memeriksa bagian kena pajak.
        </Alert>
      )}
      {form.kind === 'refund' && (
        <Alert severity="info">
          Untuk Penggantian Biaya Dinas pilih Sekali bayar atau Bulanan dengan metode Nominal, Per
          kegiatan atau Aturan khusus. TU memeriksa biaya per bukti dan panjar.
        </Alert>
      )}
      {form.kind === 'deduction' && (
        <Alert severity="info">
          Untuk Potongan Lain gunakan Nominal atau Aturan khusus. Pilih Bulanan untuk angsuran dan
          kuasa berulang. Pilih Sekali bayar untuk potongan satu bulan.
        </Alert>
      )}
      {form.kind === 'fixed' && (
        <Alert severity="info">
          Periksa kedua isian Dasar BPJS sebelum menetapkan tunjangan. Untuk skema PPU standar semua
          tunjangan tetap harus ditandai Ya pada dasar terkait.
        </Alert>
      )}
      {['employee', 'employer'].includes(form.kind) && (
        <Alert severity="info">
          Untuk BPJS, pertahankan kode contoh, kategori penanggung, frekuensi Bulanan dan Aturan
          khusus. Tarif dihitung oleh modul BPJS.
        </Alert>
      )}
      {form.frequency === 'monthly' &&
        ['fixed', 'variable', 'honor', 'bonus'].includes(form.kind) && (
          <Alert severity="info">
            Pilih Ya pada Dihitung prorata hanya bila kebijakan HSIBS mengizinkan pembagian hak
            bulanan menurut hari. Modul Prorata, Rapel & Koreksi mengikuti versi master pada
            keputusan asal.
          </Alert>
        )}
      {form.kind === 'bonus' && (
        <Alert severity="info">
          Gunakan kode berbeda untuk tiap program insentif atau bonus. Cantumkan syarat penerima dan
          dasar kebijakan. Komponen tahunan berlaku sekali per pegawai per tahun hak.
        </Alert>
      )}
      {form.kind === 'thr' && (
        <Alert severity="info">
          Gunakan frekuensi Tahunan. Modul THR menghitung hak berdasarkan masa kerja dan upah
          sebulan, termasuk tambahan yang lebih menguntungkan sesuai dokumen lembaga.
        </Alert>
      )}
      {form.kind === 'overtime' && (
        <Alert severity="info">
          Modul Lembur memakai komponen bulanan atau sekali bayar dengan metode Per jam atau Aturan
          khusus. Keduanya memakai pengali sesuai jenis hari dan dasar upah dari HRIS.
        </Alert>
      )}
      <TextField
        label="Syarat penerima dan cakupan"
        placeholder="Misalnya, wali kelas selama penugasan aktif"
        multiline
        minRows={2}
        {...field('eligibility')}
        slotProps={{ htmlInput: { maxLength: 400 } }}
        helperText="Tuliskan kriteria umum tanpa nama pegawai atau nominal."
      />
      <Box sx={columns}>
        <TextField
          label="Rujukan kebijakan"
          {...field('source')}
          slotProps={{ htmlInput: { maxLength: 250 } }}
        />
        <TextField
          type="date"
          label="Tanggal berlaku kebijakan"
          {...field('effective')}
          slotProps={{ inputLabel: { shrink: true } }}
          helperText="Dicatat sesuai dokumen acuan."
        />
      </Box>
      <Box>
        <Typography variant="subtitle1">Aturan komponen</Typography>
        <Typography variant="body2" color="text.secondary">
          {!item &&
            form.kind === 'benefit' &&
            'Untuk fasilitas nonkas, sistem mengisi awal kedua dasar BPJS, THR, dan lembur dengan “Tidak”. Pilihan manual tetap dipertahankan. '}
          Sesuaikan dengan kebijakan lembaga. Pilih “Perlu ditinjau” jika belum pasti atau “Tidak
          relevan” jika aturan tidak berlaku.
        </Typography>
      </Box>
      <Box sx={columns}>
        {Object.entries(reviews).map(([key, label]) => (
          <Box key={key} sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={0.5} alignItems="center">
              <Choice label={label} options={decisions} {...field(key)} />
              <IconButton
                type="button"
                aria-label={`Penjelasan ${label}`}
                aria-expanded={help === key}
                aria-controls={help === key ? `rule-help-${key}` : undefined}
                color={help === key ? 'primary' : 'default'}
                onClick={() => setHelp(help === key ? null : key)}
              >
                <Iconify icon="eva:info-outline" width={20} />
              </IconButton>
            </Stack>
            {help === key && (
              <Typography
                id={`rule-help-${key}`}
                variant="body2"
                color="text.secondary"
                sx={{ mt: 1 }}
              >
                {ruleHelp[key]}
              </Typography>
            )}
          </Box>
        ))}
      </Box>
    </Stack>
  );
}

function History({ items }) {
  return (
    <Stack spacing={2} sx={{ wordBreak: 'break-word' }}>
      {items.map(({ id, revision, definition: d, recorded_at: date, archived }) => (
        <Box key={id} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 2 }}>
          <Typography variant="caption" color="text.secondary">
            Versi {revision} · {archived ? 'Diarsipkan' : 'Dalam katalog'} ·{' '}
            {new Date(date).toLocaleString('id-ID')}
          </Typography>
          <Typography variant="subtitle1">{d.name}</Typography>
          <Typography variant="body2">
            {kinds[d.kind]} · {frequencies[d.frequency]} · {methods[d.method]}
          </Typography>
          <Typography variant="body2" sx={{ my: 1 }}>
            Cakupan — {d.eligibility || 'Belum diisi'}
            <br />
            Rujukan — {d.source || 'Belum diisi'}
            <br />
            Berlaku sesuai dokumen —{' '}
            {d.effective ? d.effective.split('-').reverse().join('/') : 'Belum diisi'}
          </Typography>
          {Object.entries(reviews).map(([key, label]) => (
            <Stack key={key} direction="row" justifyContent="space-between">
              <Typography variant="body2">{label}</Typography>
              <Typography variant="subtitle2">{decisions[d[key]]}</Typography>
            </Stack>
          ))}
        </Box>
      ))}
    </Stack>
  );
}

export default function PayrollComponents() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(null);
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('all');
  const [status, setStatus] = useState('current');
  async function load() {
    setLoading(true);
    setMessage(null);
    try {
      setData(await hrisRpc('hris_payroll_catalog'));
    } catch (e) {
      setData(null);
      setMessage({
        severity: 'error',
        text:
          e.cause?.code === 'PGRST202'
            ? 'Master Komponen Payroll belum tersedia. Periksa pemasangan migrasi 39 di Supabase.'
            : e.message,
      });
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, []);
  const { action, item } = modal ?? {};
  function open(next, row) {
    setError('');
    setModal({ action: next, item: row });
  }
  function reset() {
    setGroup('all');
    setSearch('');
    setStatus('current');
  }
  async function save(code, definition) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await hrisRpc('hris_save_payroll_component', {
        p_code: code,
        p_revision: item?.revision ?? 0,
        p_action: action,
        p_definition: definition,
      });
      setData(result);
      setModal(null);
      reset();
      setMessage({
        severity: 'success',
        text:
          code +
          ' berhasil ' +
          { save: 'disimpan', archive: 'diarsipkan', restore: 'dipulihkan' }[action] +
          '.',
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <LoadingScreen />;
  const all = latestComponents(data?.items ?? []);
  const rows = all.filter(
    ({ code, definition: d, archived }) =>
      archived === (status === 'archive') &&
      (group === 'all' || group === groupOf(d.kind)) &&
      [code, d.name, kinds[d.kind]].join(' ').toLowerCase().includes(search.toLowerCase().trim())
  );
  const close = () => {
    if (!busy) setModal(null);
  };
  return (
    <DashboardContent>
      <Stack spacing={3}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={2}
          justifyContent="space-between"
          alignItems={{ sm: 'center' }}
        >
          <Box>
            <Typography variant="h4" component="h1">
              Master Komponen Payroll
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Kelola definisi komponen untuk seluruh cabang. Nominal dan hak pegawai ditetapkan
              terpisah.
            </Typography>
          </Box>
          {data?.manage ? (
            <Button variant="contained" onClick={() => open('save')} sx={{ flexShrink: 0 }}>
              Tambah komponen
            </Button>
          ) : (
            data && <Chip label="Hanya lihat" />
          )}
        </Stack>
        {message && (
          <Alert
            severity={message.severity}
            action={
              !data ? (
                <Button color="inherit" onClick={load}>
                  Coba lagi
                </Button>
              ) : null
            }
          >
            {message.text}
          </Alert>
        )}
        {data && (
          <Card>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ p: 2.5 }}>
              <TextField
                fullWidth
                size="small"
                label="Cari nama, kode, atau kategori"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Choice
                size="small"
                label="Kelompok"
                options={{ all: 'Semua kelompok', ...groups }}
                value={group}
                onChange={(e) => setGroup(e.target.value)}
                sx={{ maxWidth: { md: 240 } }}
              />
              <Choice
                size="small"
                label="Status"
                options={{ current: 'Dalam katalog', archive: 'Diarsipkan' }}
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                sx={{ maxWidth: { md: 190 } }}
              />
              <Button onClick={load} sx={{ flexShrink: 0 }}>
                Muat ulang
              </Button>
            </Stack>
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    {['Komponen', 'Kategori', 'Frekuensi', 'Cara hitung', 'Aturan', 'Tindakan'].map(
                      (x) => (
                        <TableCell key={x}>{x}</TableCell>
                      )
                    )}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((row) => {
                    const { code, definition: d } = row;
                    const pending = Object.keys(reviews).filter((k) => d[k] === 'review').length;
                    return (
                      <TableRow key={code} hover>
                        <TableCell
                          sx={{ minWidth: 180, maxWidth: 300, wordBreak: 'break-word', py: 2 }}
                        >
                          <Typography variant="subtitle2">{d.name}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            {code} · v{row.revision}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          {kinds[d.kind]}
                          <Typography display="block" variant="caption" color="text.secondary">
                            {groups[groupOf(d.kind)]}
                          </Typography>
                        </TableCell>
                        <TableCell>{frequencies[d.frequency]}</TableCell>
                        <TableCell>{methods[d.method]}</TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            color={pending ? 'warning' : 'success'}
                            label={pending ? pending + ' perlu ditinjau' : 'Terisi'}
                          />
                        </TableCell>
                        <TableCell>
                          <Stack direction="row">
                            <Button size="small" onClick={() => open('history', row)}>
                              Rincian
                            </Button>
                            {data.manage && (
                              <>
                                {!row.archived && (
                                  <Button size="small" onClick={() => open('save', row)}>
                                    Ubah
                                  </Button>
                                )}
                                <Button
                                  size="small"
                                  color={row.archived ? 'primary' : 'warning'}
                                  onClick={() => open(row.archived ? 'restore' : 'archive', row)}
                                >
                                  {row.archived ? 'Pulihkan' : 'Arsipkan'}
                                </Button>
                              </>
                            )}
                          </Stack>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
            {!rows.length ? (
              <Box sx={{ p: 5, textAlign: 'center' }}>
                <Typography variant="subtitle1">
                  {all.length ? 'Tidak ada komponen yang cocok' : 'Katalog masih kosong'}
                </Typography>
                {all.length ? (
                  <Button onClick={reset}>Tampilkan katalog</Button>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    {data.manage
                      ? 'Mulai dengan komponen yang sudah dikenal di HSIBS, misalnya tunjangan wali kelas.'
                      : 'Pengelola kebijakan belum menambahkan komponen.'}
                  </Typography>
                )}
              </Box>
            ) : (
              <Typography component="div" variant="caption" sx={{ p: 2 }}>
                {rows.length} komponen
              </Typography>
            )}
          </Card>
        )}
      </Stack>
      <Dialog open={!!modal} onClose={close} maxWidth="sm" fullWidth scroll="paper">
        {modal && (
          <>
            <DialogTitle sx={{ wordBreak: 'break-word' }}>
              {
                {
                  save: item ? 'Ubah komponen' : 'Tambah komponen',
                  history: 'Rincian dan riwayat · ' + item?.code,
                  archive: 'Arsipkan komponen?',
                  restore: 'Pulihkan komponen?',
                }[action]
              }
            </DialogTitle>
            <DialogContent dividers>
              {action === 'save' ? (
                <Editor
                  item={item}
                  onSubmit={save}
                  onError={setError}
                  usedCodes={new Set(all.map((row) => row.code))}
                />
              ) : action === 'history' ? (
                <History items={data.items.filter((r) => r.code === item.code)} />
              ) : (
                <Typography sx={{ wordBreak: 'break-word' }}>
                  {item.definition.name} akan{' '}
                  {action === 'archive' ? 'dipindahkan ke arsip' : 'kembali ke katalog'}. Riwayat
                  versi tetap tersimpan.
                </Typography>
              )}
            </DialogContent>
            {error && <Alert severity="error">{error}</Alert>}
            <DialogActions>
              <Button onClick={close} disabled={busy}>
                {action === 'history' ? 'Tutup' : 'Batal'}
              </Button>
              {action === 'save' ? (
                <Button variant="contained" type="submit" form="component-form" disabled={busy}>
                  Simpan
                </Button>
              ) : (
                action !== 'history' && (
                  <Button variant="contained" disabled={busy} onClick={() => save(item.code, null)}>
                    {action === 'archive' ? 'Arsipkan' : 'Pulihkan'}
                  </Button>
                )
              )}
            </DialogActions>
          </>
        )}
      </Dialog>
    </DashboardContent>
  );
}
