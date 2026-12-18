import { Box, Stack, MenuItem, TextField, Typography } from '@mui/material';

import { awardNames, awardTotals, bonusSources } from 'src/lib/hris/bonuses';

import { Row, grid, money } from './ssu-shared';

const noteLimit = { htmlInput: { maxLength: 250 } };
export function BonusGuide() {
  return (
    <Box
      component="details"
      sx={{ typography: 'body2', '& summary': { fontWeight: 600, cursor: 'pointer' } }}
    >
      <summary>Panduan insentif dan bonus</summary>
      <Stack spacing={1} sx={{ mt: 1 }}>
        <div>
          Gunakan insentif untuk jabatan atau pekerjaan tertentu sesuai kebijakan HSIBS. Contohnya,
          program mutu pembinaan asrama atau layanan TU. Cantumkan indikator, hasil verifikasi dan
          rujukan rekap tanpa data pribadi santri.
        </div>
        <div>
          Untuk bonus atas keuntungan, pastikan ketentuannya berlaku bagi lembaga dan penerima.
          Periksa perjanjian kerja, peraturan perusahaan atau perjanjian kerja bersama serta dokumen
          keuangan. THR dicatat terpisah.
        </div>
        <div>
          Pilih bulan hak, lalu isi periode penilaian dan tanggal acuan. Gunakan satu kode per
          program dan rujukan yang konsisten lintas cabang. Komponen bulanan dicatat sekali per
          bulan, tahunan sekali per tahun kalender, dan sekali bayar per referensi unik.
        </div>
        <div>
          Periksa pembayaran lain untuk tugas yang sama, termasuk honorarium dan lembur. Penetapan
          tidak mengambil nilai OKR atau menjalankan pembayaran. Lihat{' '}
          <a
            href="https://jdih.kemnaker.go.id/peraturan/baca_digital/1724"
            target="_blank"
            rel="noreferrer"
          >
            PP 36/2021 Pasal 8, 10 dan 11
          </a>
          .
        </div>
      </Stack>
    </Box>
  );
}

export function AwardFields({ line, update }) {
  const isBonus = line.award === 'bonus';
  const field = (key) => ({
    value: line[key] ?? '',
    onChange: (e) => update({ [key]: e.target.value }),
  });
  return (
    <>
      <TextField
        select
        required
        label="Jenis penghasilan"
        value={line.award || ''}
        onChange={(e) =>
          update({
            award: e.target.value,
            sourceType: e.target.value === 'incentive' ? 'policy' : '',
            event: '',
            task: '',
            evidence: '',
          })
        }
      >
        {Object.entries(awardNames).map(([key, label]) => (
          <MenuItem key={key} value={key}>
            {label}
          </MenuItem>
        ))}
      </TextField>
      <Box sx={grid}>
        <TextField
          required
          type="date"
          label="Awal penilaian"
          {...field('periodFrom')}
          slotProps={{
            inputLabel: { shrink: true },
            htmlInput: { max: line.periodTo || line.date },
          }}
        />
        <TextField
          required
          type="date"
          label="Akhir penilaian"
          {...field('periodTo')}
          slotProps={{
            inputLabel: { shrink: true },
            htmlInput: { min: line.periodFrom, max: line.date },
          }}
        />
      </Box>
      {isBonus && (
        <TextField select required label="Dasar pemberian bonus" {...field('sourceType')}>
          {Object.entries(bonusSources).map(([key, label]) => (
            <MenuItem key={key} value={key}>
              {label}
            </MenuItem>
          ))}
        </TextField>
      )}
      <TextField
        required
        label="Referensi program"
        {...field('event')}
        slotProps={{ htmlInput: { maxLength: 100 } }}
        helperText={
          isBonus
            ? 'Nomor dan pasal dokumen serta referensi keputusan bonus.'
            : 'Nomor kebijakan atau SK program. Gunakan rujukan yang sama di semua cabang.'
        }
      />
      <TextField
        required
        multiline
        label="Kriteria dan hasil verifikasi"
        {...field('task')}
        slotProps={noteLimit}
        helperText={
          isBonus
            ? 'Jelaskan syarat penerima dan hasil pemeriksaan.'
            : 'Jelaskan jabatan atau pekerjaan, indikator dan capaian yang diverifikasi.'
        }
      />
      <TextField
        required
        multiline
        label={isBonus ? 'Bukti dasar keuntungan' : 'Bukti capaian'}
        {...field('evidence')}
        slotProps={noteLimit}
        helperText={
          isBonus
            ? 'Rujukan dokumen keuangan yang disahkan dan periode terkait.'
            : 'Rujukan rekap atau berita acara tanpa nama santri.'
        }
      />
    </>
  );
}

export function AwardDetail({ item: x }) {
  return (
    <Stack spacing={0.5}>
      <Typography variant="subtitle2">
        {awardNames[x.award]} · {x.periodFrom} – {x.periodTo}
      </Typography>
      <Typography variant="body2">
        {bonusSources[x.sourceType] || 'Kebijakan lembaga'} · {x.event}
      </Typography>
      <Typography variant="body2">Verifikasi · {x.task}</Typography>
      <Typography variant="body2">
        {x.award === 'bonus' ? 'Bukti dasar keuntungan' : 'Bukti capaian'} · {x.evidence}
      </Typography>
      {x.component?.eligibility && (
        <Typography variant="body2">Syarat master · {x.component.eligibility}</Typography>
      )}
      {x.component?.source && (
        <Typography variant="body2">Dasar master · {x.component.source}</Typography>
      )}
    </Stack>
  );
}

export function AwardSummary({ rows }) {
  return (
    <Box sx={grid}>
      {awardTotals(rows).map((g) => (
        <Row
          key={g.kind}
          sx={{
            justifyContent: 'space-between',
            p: 2,
            bgcolor: 'background.neutral',
            borderRadius: 1.5,
          }}
        >
          <Typography variant="body2">{g.label}</Typography>
          <Typography variant="subtitle1">{money(g.amount)}</Typography>
        </Row>
      ))}
    </Box>
  );
}
