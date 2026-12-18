// Format .xlsx sederhana dari simulator HSIBS. Teks ditulis sebagai inlineStr, tanpa formula.
import {
  edu,
  sum,
  areas,
  score,
  grade,
  scale,
  bands,
  check,
  ranges,
  states,
  validate,
  calculate,
  compare30,
  projections,
  ceilingBudget,
} from './calc/ssu.js';

const E = (value) => String(value ?? '—').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const enc = new TextEncoder(),
  dec = new TextDecoder(),
  cols = ['Kode', 'Jabatan', 'Wilayah', 'Pendidikan', 'Tanggal masuk', 'Pokok', 'Tunjangan tetap'];
function zip(files) {
  let out = [],
    cd = [],
    at = 0,
    len = 0;
  function pack(spec, ...values) {
    let a = new Uint8Array([...spec].reduce((s, k) => s + +k, 0)),
      v = new DataView(a.buffer),
      p = 0;
    [...spec].forEach((k, i) => {
      v['setUint' + 8 * k](p, values[i], true);
      p += +k;
    });
    return a;
  }
  for (const [name, txt] of Object.entries(files)) {
    let n = enc.encode(name),
      a = enc.encode(txt),
      c = -1; // CRC-32 untuk arsip ZIP tanpa kompresi.
    /* eslint-disable no-bitwise */
    for (let b of a) {
      c ^= b;
      for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
    const common = pack('2222244422', 20, 0, 0, 0, 33, ~c, a.length, a.length, n.length, 0);
    /* eslint-enable no-bitwise */
    out.push(pack('4', 0x04034b50), common, n, a);
    cd.push(pack('42', 0x02014b50, 20), common, pack('22244', 0, 0, 0, 0, at), n);
    len += 46 + n.length;
    at += 30 + n.length + a.length;
  }
  return new Blob([
    ...out,
    ...cd,
    pack('42222442', 0x06054b50, 0, 0, cd.length / 4, cd.length / 4, len, at, 0),
  ]);
}
export function workbook(d, template = false, scenarios = []) {
  check(d.bounds.length && d.factors.length, 'Parameter HRIS belum tersedia.');
  const compare = compare30(d, scenarios).map(
    ({ label, policy: p, audit: r, initial, final, breach }) => [
      label,
      p.step,
      p.interval,
      p.limit,
      p.width,
      r.first,
      r.last,
      r.pass + '/' + r.n,
      initial,
      final,
      breach,
    ]
  );
  let a = calculate(d),
    sheets = {
      Pegawai: [
        cols,
        ...(template
          ? []
          : a.map((x) => [x.id, d.jobs[x.j]?.n, areas[x.a], edu[x.e], x.start, x.pay, x.fixed])),
      ],
      Referensi: [
        ['Jabatan', 'Wilayah', 'Pendidikan', 'Petunjuk'],
        ...Array.from({ length: Math.max(5, d.jobs.length) }, (_, i) => [
          d.jobs[i]?.n || '',
          areas[i] || '',
          edu[i] || '',
          d.source
            ? ([
                'Master HIBRO sesuai mandat',
                'Nominal dari keputusan HRIS',
                '— berarti belum tersedia',
                'Kode adalah nomor urut laporan',
              ][i] ?? '')
            : [
                'Pilih tiap kolom secara independen',
                'Isi tanggal sebagai YYYY-MM-DD',
                'Nilai rupiah bulat, tanpa Rp',
                'Kolom tunjangan tetap diisi 0 jika tidak ada',
                'Impor mengganti daftar pegawai',
              ][i] || '',
        ]),
      ],
    };
  if (!template) {
    sheets.Uji30 = [
      [
        'Skenario',
        'Kenaikan (%)',
        'Interval tahun',
        'Jumlah step',
        'Rentang (%)',
        'Terakhir paling awal',
        'Terakhir paling akhir',
        'Lolos (kombinasi)',
        'Pokok bulanan awal',
        'Pokok bulanan +5 th',
        'Plafon terlewati',
      ],
      ...compare.map((r) => r.map((v, i) => (i === 7 ? 'Lolos ' + v : v))),
    ];
    sheets.Hasil = [
      [
        'Kode',
        'Grade',
        'Step',
        'Tahun penuh',
        'Minimum',
        'Tengah',
        'Maksimum',
        'Target',
        'Pokok disetujui',
        'Tambahan',
        'Usulan',
        'Posisi',
        'Cek UMK',
        'Cek porsi',
      ],
      ...a.map((x) => [
        x.id,
        x.g == null ? null : x.g + 1,
        x.t == null ? null : x.t + 1,
        x.years,
        x.min,
        x.mid,
        x.max,
        x.target,
        x.pay,
        x.extra,
        x.newpay,
        states[x.status] ?? x.missing.join(' · '),
        x.under == null ? '—' : x.under ? 'Ya' : 'Tidak',
        x.ratio == null ? '—' : x.ratio ? 'Ya' : 'Tidak',
      ]),
    ];
    sheets.Jabatan = [
      ['Jabatan', ...d.factors.map((f) => f.n + ' ' + f.w + '%'), 'Skor', 'Grade'],
      ...d.jobs.map((j) => [
        j.n,
        ...j.l,
        score(j, d),
        grade(j, d) == null ? null : grade(j, d) + 1,
      ]),
    ];
    sheets.Matriks = [
      ['Wilayah', 'Pendidikan', 'Step', 'Tahun', ...d.bounds.map((_, i) => 'G' + (i + 1))],
      ...areas.flatMap((n, i) =>
        edu.flatMap((e, k) =>
          Array.from({ length: d.limit }, (_, t) => [
            n,
            e,
            t + 1,
            t * d.interval,
            ...bands(d, i).map((b) => scale(d, b, t, k).target),
          ])
        )
      ),
    ];
    sheets.Anggaran = [
      ['Tahun', 'Usulan bulanan', 'Tahunan', 'Sisa / bulan', 'Plafon bulanan'],
      ...projections(d).map((v, i) => [
        ...v.map((x) => x ?? '—'),
        d.budget ? ceilingBudget(d, i) : '—',
      ]),
    ];
    sheets.Asumsi = [
      ['Parameter', 'Nilai'],
      ['Jenis', d.source ? 'HIBRO · Simulasi parameter' : 'Simulasi'],
      ['Tanggal', d.date],
      ['Pokok disetujui', sum(a, 'pay')],
      ['Tambahan', sum(a, 'extra')],
      ['Usulan', sum(a, 'newpay')],
      ['Plafon', d.budget],
      ['Ambang porsi pokok (%)', d.minBaseShare ?? 'Belum ditetapkan'],
      ['Pertumbuhan plafon (%)', d.budgetGrowth],
      ['Jumlah step', d.limit],
      ...areas.map((n, i) => [n, d.umk[i]]),
      ...ranges.map(([k, n]) => [n + ' (%)', d[k]]),
      ['Tahun per step', d.interval],
      ['Kenaikan acuan (%)', d.growth],
      ['Pembulatan', d.unit],
      ...edu.map((n, i) => [n + ' (%)', d.bonus[i]]),
    ];
  }
  let root = 'http://schemas.openxmlformats.org/',
    ns = root + 'spreadsheetml/2006/main',
    r = root + 'officeDocument/2006/relationships',
    rel = root + 'package/2006/relationships',
    names = Object.keys(sheets),
    each = (f) => names.map((n, i) => f(n, i + 1)).join(''),
    files = {
      '[Content_Types].xml':
        '<Types xmlns="' +
        root +
        'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        each(
          (n, i) =>
            '<Override PartName="/xl/worksheets/sheet' +
            i +
            '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
        ) +
        '</Types>',
      '_rels/.rels':
        '<Relationships xmlns="' +
        rel +
        '"><Relationship Id="r1" Type="' +
        r +
        '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      'xl/workbook.xml':
        '<workbook xmlns="' +
        ns +
        '" xmlns:r="' +
        r +
        '"><sheets>' +
        each((n, i) => '<sheet name="' + n + '" sheetId="' + i + '" r:id="r' + i + '"/>') +
        '</sheets></workbook>',
      'xl/_rels/workbook.xml.rels':
        '<Relationships xmlns="' +
        rel +
        '">' +
        each(
          (n, i) =>
            '<Relationship Id="r' +
            i +
            '" Type="' +
            r +
            '/worksheet" Target="worksheets/sheet' +
            i +
            '.xml"/>'
        ) +
        '</Relationships>',
    };
  names.forEach((n, i) => {
    files['xl/worksheets/sheet' + (i + 1) + '.xml'] =
      '<worksheet xmlns="' +
      ns +
      '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="26" width="24" customWidth="1"/></cols><sheetData>' +
      sheets[n]
        .map(
          (row, j) =>
            '<row r="' +
            (j + 1) +
            '">' +
            row
              .map(
                (v, k) =>
                  '<c r="' +
                  String.fromCharCode(65 + k) +
                  (j + 1) +
                  '" ' +
                  (typeof v === 'number'
                    ? 't="n"><v>' + v + '</v>'
                    : 't="inlineStr"><is><t>' + E(v) + '</t></is>') +
                  '</c>'
              )
              .join('') +
            '</row>'
        )
        .join('') +
      '</sheetData><autoFilter ref="A1:' +
      String.fromCharCode(64 + sheets[n][0].length) +
      sheets[n].length +
      '"/></worksheet>';
  });
  return zip(files);
}
async function unzip(f) {
  let a = new Uint8Array(await f.arrayBuffer()),
    v = new DataView(a.buffer),
    u = (i) => v.getUint16(i, true),
    l = (i) => v.getUint32(i, true),
    end = a.length - 22;
  while (end >= 0 && l(end) !== 0x06054b50) end--;
  check(end >= 0, 'Pilih .xlsx dari template.');
  let p = l(end + 16),
    out = {};
  for (let i = 0; i < u(end + 10); i++) {
    let n = dec.decode(a.slice(p + 46, p + 46 + u(p + 28)));
    if (['xl/sharedStrings.xml', 'xl/worksheets/sheet1.xml'].includes(n)) {
      check(!out[n] && [0, 8].includes(u(p + 10)), 'Lembar rusak atau terenkripsi.');
      let h = l(p + 42),
        t = h + 30 + u(h + 26) + u(h + 28),
        z = a.slice(t, t + l(p + 20));
      check(l(p + 24) < 15000000, 'Lembar terlalu besar.');
      if (u(p + 10) === 8) {
        let reader = new Blob([z])
            .stream()
            .pipeThrough(new DecompressionStream('deflate-raw'))
            .getReader(),
          parts = [],
          size = 0;
        for (;;) {
          let { done, value } = await reader.read();
          if (done) break;
          size += value.length;
          check(size <= 15000000);
          parts.push(value);
        }
        z = new Uint8Array(await new Blob(parts).arrayBuffer());
      }
      const xml = dec.decode(z);
      check(!/<!DOCTYPE/i.test(xml), 'Format XML tidak didukung.');
      out[n] = new DOMParser().parseFromString(xml, 'application/xml');
      check(!out[n].querySelector('parsererror'), 'Lembar Excel tidak valid.');
    }
    p += 46 + u(p + 28) + u(p + 30) + u(p + 32);
  }
  return out;
}
export async function readWorkbook(f, d) {
  let a = await unzip(f),
    ss = Array.from(a['xl/sharedStrings.xml']?.querySelectorAll('si') || [], (x) => x.textContent),
    s = a['xl/worksheets/sheet1.xml'];
  check(s, 'Gunakan lembar pertama dari template.');
  let rows = [...s.querySelectorAll('sheetData row')]
    .map((r) => {
      let vals = [];
      r.querySelectorAll('c').forEach((c) => {
        if (!/^[A-G]\d+$/.test(c.getAttribute('r'))) return;
        check(!c.querySelector('f'), 'Gunakan nilai langsung tanpa rumus.');
        let t = c.getAttribute('t'),
          v = c.querySelector('v')?.textContent;
        vals[c.getAttribute('r').charCodeAt(0) - 65] = String(
          t === 's'
            ? ss[+v]
            : t === 'inlineStr'
              ? c.querySelector('is')?.textContent || ''
              : v || ''
        ).trim();
      });
      return vals;
    })
    .filter((r) => r.some((x) => x));
  check(
    rows.length > 1 && cols.every((h, k) => h === rows[0][k]),
    'Gunakan template dari menu Skenario & data.'
  );
  const o = { ...d };
  o.staff = rows.slice(1).map(([id, n, w, e, t, p, b], i) => {
    check(
      id && n && w && e && t && p && b,
      'Data baris ' + (i + 2) + ' belum lengkap. Isi tunjangan tetap dengan 0 jika kosong.'
    );
    return {
      id,
      j: o.jobs.findIndex((j) => j.n === n),
      a: areas.indexOf(w),
      e: edu.indexOf(e),
      start: /^\d{4,5}$/.test(t) ? new Date((+t - 25569) * 864e5).toISOString().slice(0, 10) : t,
      pay: +p,
      fixed: +b,
    };
  });
  o.custom = true;
  validate(o);
  return o;
}
export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
