import { useState } from 'react';
import { createPortal } from 'react-dom';

import { Alert, Button, Dialog, DialogTitle, DialogContent, DialogActions } from '@mui/material';

import header from 'src/assets/kop-resmi/header.png';
import footer from 'src/assets/kop-resmi/footer.png';

import { fmt } from './ssu-shared';

// Gambar asli DOCX memiliki latar transparan hingga tepi kertas.
const style = `
.hris-paper {position:relative;width:210mm;min-height:296mm;margin:auto;background:white;color:#141c2d;font:9pt/1.35 Arial,sans-serif;box-sizing:border-box;padding:0 20mm}
.hris-paper img {position:absolute;left:0;width:210mm;height:auto;max-width:none}
.hris-paper img:first-child {top:0}
.hris-paper img:nth-child(2) {bottom:0}
.hris-paper table {width:100%;border-spacing:0;position:relative;table-layout:fixed;font:inherit;color:inherit}
.hris-paper th,.hris-paper td {padding:2mm 1mm;text-align:right;overflow-wrap:anywhere;border-bottom:1px solid #c7cfdb}
.hris-paper th:first-child,.hris-paper td:first-child {text-align:left}
.hris-paper thead tr:first-child th {padding:42mm 0 4mm;text-align:center;border:0}
.hris-paper h1 {font:bold 15pt/1.3 Arial,sans-serif;margin:0 0 2mm}
.hris-paper thead tr:last-child th,.hris-paper .total td {border-block:1px solid #263852;font-weight:bold}
.hris-paper tbody,.hris-paper tr {break-inside:avoid}
.hris-paper .person td {border:0;padding-bottom:1mm}
.hris-paper .detail td {padding-top:0;font-size:8pt;color:#36475e;text-align:left}
.hris-paper tfoot td {border:none;padding:3mm 0 22mm;text-align:left;font-size:8pt}
#hris-report-print {display:none}
@media print {
  @page {size:A4 portrait;margin:0}
  body > :not(#hris-report-print) {display:none!important}
  html,body {margin:0!important;padding:0!important;height:auto!important;overflow:visible!important;background:white!important}
  #hris-report-print {display:block}
  .hris-paper {min-height:0}
  .hris-paper img {position:fixed}
  .hris-paper thead {display:table-header-group;break-inside:avoid}
  .hris-paper tfoot {display:table-footer-group;break-inside:avoid}
}`;

function Figures({ row }) {
  return (
    <>
      <td>{fmt(row.gross)}</td>
      <td>{fmt(row.cuts)}</td>
      <td>{fmt(row.taxReturn)}</td>
      <td>
        <strong>{fmt(row.thp)}</strong>
      </td>
      <td>{fmt(row.cost)}</td>
    </>
  );
}

export function OfficialSheet({ report: r, onLoad, onError }) {
  const month = new Date(r.month + 'T00:00:00Z').toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return (
    <div className="hris-paper">
      <img src={header} alt="" onLoad={onLoad} onError={onError} />
      <img src={footer} alt="" onLoad={onLoad} onError={onError} />
      <table>
        <colgroup>
          <col style={{ width: '25%' }} />
          <col />
          <col />
          <col style={{ width: '13%' }} />
          <col />
          <col />
        </colgroup>
        <thead>
          <tr>
            <th colSpan={6}>
              <h1>Laporan Rincian Proyeksi Payroll</h1>
              {r.name} · {month} · {r.rows.length} pegawai · Dalam rupiah
            </th>
          </tr>
          <tr>
            <th>Pegawai</th>
            <th>Bruto tunai</th>
            <th>Potongan</th>
            <th>PPh 21 kembali</th>
            <th>THP bersih</th>
            <th>Biaya lembaga</th>
          </tr>
        </thead>
        {r.rows.map((x, i) => (
          <tbody key={x.employee}>
            <tr className="person">
              <td>
                <strong>
                  {i + 1}. {x.name}
                </strong>
              </td>
              <Figures row={x} />
            </tr>
            <tr className="detail">
              <td colSpan={6}>
                Pokok dan tetap {fmt(x.fixed)} · Penghasilan lain {fmt(x.extra)} · Tunjangan pajak{' '}
                {fmt(x.allowance)} · Penyesuaian {fmt(x.adjustment)}
                <br />
                BPJS pegawai {fmt(x.bpjs)} · PPh 21 {fmt(x.tax)} · Potongan lain {fmt(x.other)} ·
                Penggantian dinas di luar THP {fmt(x.refund)}
                <br />
                BPJS lembaga {fmt(x.employer)} · Fasilitas nonkas {fmt(x.facilities)}
              </td>
            </tr>
          </tbody>
        ))}
        <tbody>
          <tr className="total">
            <td>Total cabang</td>
            <Figures row={r} />
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={6}>
              Rahasia · Proyeksi ini bukan bukti pembayaran. Referensi penguncian {r.lockId}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export default function ReportPrint({ report, onClose }) {
  const [loaded, setLoaded] = useState(0);
  const [failed, setFailed] = useState(false);
  const page = (
    <OfficialSheet
      report={report}
      onLoad={() => setLoaded((n) => n + 1)}
      onError={() => setFailed(true)}
    />
  );
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>Pratinjau laporan resmi · {report.name}</DialogTitle>
      <DialogContent dividers>
        <style>{style}</style>
        {failed && <Alert severity="error">Kop resmi gagal dimuat. Tutup dan coba kembali.</Alert>}
        {page}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Tutup</Button>
        <Button disabled={failed || loaded < 4} variant="contained" onClick={() => window.print()}>
          Cetak A4 / PDF
        </Button>
      </DialogActions>
      {createPortal(
        <div id="hris-report-print" aria-hidden="true">
          {page}
        </div>,
        document.body
      )}
    </Dialog>
  );
}
