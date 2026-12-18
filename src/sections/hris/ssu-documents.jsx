import { useState } from 'react';

import {
  Alert,
  Button,
  Dialog,
  Tooltip,
  IconButton,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';

import { hrisRpc } from 'src/lib/supabase';
import { todayJakarta } from 'src/lib/hris/ssu-source';
import { areas, bands, grade } from 'src/lib/hris/calc/ssu';

import { Iconify } from 'src/components/iconify';

import { money } from './ssu-shared';
import { governanceError } from './ssu-governance';

// Isolasi isi cetakan dari dasbor, nominal pegawai lain dan catatan konsultasi.
function printDocument(node) {
  const frame = document.createElement('iframe');
  frame.title = 'Cetak SSU';
  frame.style.cssText = 'position:fixed;top:0;left:-12000px;width:800px;height:1000px;border:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.title = 'HSIBS - Struktur dan Skala Upah';
  doc.documentElement.lang = 'id';
  const style = doc.createElement('style');
  style.textContent =
    '@page {size:A4;margin:17mm} body{font:11pt/1.45 Arial;color:#162930;margin:0;overflow-wrap:anywhere} h2,h3{break-after:avoid} tr,footer{break-inside:avoid} table{border-collapse:collapse;width:100%;font-size:10pt} td,th{border:1px solid #75868b;padding:5px;text-align:right} th:first-child,td:first-child{text-align:left} footer{margin-top:3em}';
  doc.head.appendChild(style);
  doc.body.appendChild(doc.importNode(node, true));
  const w = frame.contentWindow;
  w.onafterprint = () => frame.remove();
  window.setTimeout(() => frame.remove(), 120000);
  w.focus();
  w.print();
}

function Sheet({ children, close }) {
  return (
    <Dialog open onClose={close} fullWidth maxWidth="md">
      <DialogTitle>Pratinjau dokumen SSU</DialogTitle>
      <DialogContent dividers>
        <article id="ssu-print-content">
          <strong>HSI Boarding School</strong>
          {children}
          <footer>
            Direktur HSI Boarding School
            <br />
            <br />
            <br />
            _______________________________
            <br />
            Nama dan tanda tangan
          </footer>
        </article>
      </DialogContent>
      <DialogActions>
        <Button onClick={close}>Tutup</Button>
        <Button
          variant="contained"
          onClick={() => printDocument(document.getElementById('ssu-print-content'))}
        >
          Cetak / Simpan PDF
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function Ranges({ rows }) {
  return (
    <table style={{ width: '100%', textAlign: 'right' }}>
      <thead>
        <tr>
          <th>Grade</th>
          <th>Minimum</th>
          <th>Tengah</th>
          <th>Maksimum</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.grade}>
            <td>{r.grade}</td>
            <td>{money(r.min)}</td>
            <td>{money(r.mid)}</td>
            <td>{money(r.max)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Appendix({ item }) {
  const [open, setOpen] = useState(false);
  const p = item.config.parameters;
  return (
    <>
      <Button variant="outlined" onClick={() => setOpen(true)}>
        Cetak lampiran PP / PKB
      </Button>
      {open && (
        <Sheet close={() => setOpen(false)}>
          <h2>Lampiran struktur dan skala upah</h2>
          <p>Peraturan Perusahaan / Perjanjian Kerja Bersama · Nomor __________________</p>
          <p>
            {item.name} · Versi {item.version} · Revisi {item.revision} · Berlaku sejak{' '}
            {item.effective} · Dicetak {todayJakarta()} WIB
          </p>
          <p>
            Rentang upah pokok bulanan menurut wilayah kerja dan grade jabatan. Nominal individu
            mengikuti keputusan tersendiri.
          </p>
          {areas.map((a, i) => (
            <section key={a}>
              <h3>{a}</h3>
              <Ranges rows={bands(p, i).map((x) => ({ ...x, grade: 'G' + (x.g + 1) }))} />
            </section>
          ))}
          <h3>Golongan jabatan</h3>
          <table style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>Jabatan</th>
                <th>Grade</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(item.jobs)
                .sort((a, b) => a[1].localeCompare(b[1], 'id'))
                .map(([id, name]) => (
                  <tr key={id}>
                    <td>{name}</td>
                    <td>G{grade({ l: item.config.evaluations[id] }, p) + 1}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          <p>
            Kenaikan {p.step}% dari minimum tiap {p.interval} tahun penuh hingga {p.limit} step
            termasuk posisi awal. Target setelah tambahan pendidikan dibatasi maksimum grade.
          </p>
        </Sheet>
      )}
    </>
  );
}

export function IndividualNotice({ employee, branch, iconOnly = false }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function open() {
    setBusy(true);
    setError('');
    try {
      const value = await hrisRpc('hris_ssu_notice', { p_employee: employee, p_branch: branch });
      if (!value?.grade) throw new Error('Skala aktif belum tersedia.');
      setData(value);
    } catch (err) {
      setError(governanceError(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {iconOnly ? (
        <Tooltip title="Surat pribadi">
          <IconButton
            size="small"
            color="primary"
            disabled={busy}
            onClick={open}
            aria-label="Surat pribadi"
            sx={{ p: 0.25 }}
          >
            <Iconify icon="solar:letter-outline" width={18} />
          </IconButton>
        </Tooltip>
      ) : (
        <Button
          size="small"
          disabled={busy}
          onClick={open}
          sx={{ minWidth: 0, px: 0.75, py: 0.25, fontSize: 12, lineHeight: 1.6 }}
        >
          Surat pribadi
        </Button>
      )}
      {error && (
        <Alert severity="warning" onClose={() => setError('')}>
          {error}
        </Alert>
      )}
      {data && (
        <Sheet close={() => setData(null)}>
          <h2>Pemberitahuan struktur dan skala upah</h2>
          <p>Pribadi dan rahasia · {data.date} WIB</p>
          <p>
            Yth. {data.employee}
            <br />
            {data.job} · {data.region}
          </p>
          <p>
            Berdasarkan kebijakan {data.name} versi {data.version} yang berlaku sejak{' '}
            {data.effective}, berikut rentang upah pokok bulanan untuk golongan jabatan Anda.
          </p>
          <Ranges
            rows={[{ grade: data.grade, min: data.minimum, mid: data.midpoint, max: data.maximum }]}
          />
          <p>
            Nominal gaji Anda mengikuti keputusan tersendiri. Untuk penjelasan mengenai golongan
            atau wilayah kerja, silakan hubungi TU dan Kepegawaian.
          </p>
          <p>Tanda terima dan tanggal __________________________</p>
        </Sheet>
      )}
    </>
  );
}
