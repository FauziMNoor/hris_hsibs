import {
  Box,
  Card,
  Chip,
  Stack,
  Table,
  Button,
  MenuItem,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
  TextField,
  Typography,
  TableContainer,
} from '@mui/material';

import { edu, sum, areas } from 'src/lib/hris/calc/ssu';

import { Iconify } from 'src/components/iconify';

const decimal = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
export const fmt = (n) => decimal.format(n);
export const money = (n) => (n == null ? '—' : 'Rp' + fmt(n));
export const percent = (value, total) => (total ? fmt((value / total) * 100) + '%' : '—');
export const grid = {
  display: 'grid',
  gridTemplateColumns: { xs: '1fr', sm: 'repeat(2,minmax(0,1fr))' },
  gap: 2,
};
export const wide = { gridColumn: '1 / -1' };

export function Row({ children, sx }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap', ...sx }}>
      {children}
    </Box>
  );
}
export function Panel({ title, subtitle, action, children, sx }) {
  return (
    <Card sx={{ p: { xs: 2, sm: 2.5 }, minWidth: 0, ...sx }}>
      <Row sx={{ mb: 2, justifyContent: 'space-between' }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h6" component="h2">
            {title}
          </Typography>
          {subtitle && (
            <Typography variant="body2" color="text.secondary">
              {subtitle}
            </Typography>
          )}
        </Box>
        {action && <Row>{action}</Row>}
      </Row>
      {children}
    </Card>
  );
}
export function DataTable({
  headers,
  rows,
  empty = 'Belum ada data.',
  alignFrom = 1,
  sticky = false,
  sx,
}) {
  const columns = headers.map((header, i) =>
    typeof header === 'string'
      ? { label: header, align: i >= alignFrom ? 'right' : 'left' }
      : header
  );

  return (
    <TableContainer
      sx={{
        overflowX: 'auto',
        maxHeight: sticky ? 560 : undefined,
        '@media print': { maxHeight: 'none', overflow: 'visible' },
      }}
    >
      <Table
        size="small"
        stickyHeader={sticky}
        sx={[
          {
            whiteSpace: 'nowrap',
            fontVariantNumeric: 'tabular-nums',
            '& td, & th': { px: 1.5, py: 1.4 },
            '& td:first-of-type': { fontWeight: 600 },
            '& tr:last-of-type td': { borderBottom: 0 },
            '@media print': { '& td,& th': { px: 0.5, whiteSpace: 'normal', fontSize: 10 } },
          },
          sx,
        ]}
      >
        <TableHead>
          <TableRow>
            {columns.map(({ label, align, width }, i) => (
              <TableCell key={i} align={align} sx={{ width }}>
                {label}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((cells, r) => (
            <TableRow hover key={r}>
              {cells.map((v, i) => (
                <TableCell key={i} align={columns[i].align}>
                  {v}
                </TableCell>
              ))}
            </TableRow>
          ))}
          {!rows.length && (
            <TableRow>
              <TableCell colSpan={headers.length} align="center">
                {empty}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
export function Select({ label, items, value, onChange, sx, ...other }) {
  return (
    <TextField
      size="small"
      select
      label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      sx={{ minWidth: 140, ...sx }}
      {...other}
    >
      {items.map((item, i) => (
        <MenuItem key={i} value={i}>
          {item}
        </MenuItem>
      ))}
    </TextField>
  );
}
export function Filters({ view, d, grade = false, education = false }) {
  return (
    <>
      <Select
        label="Wilayah"
        items={areas}
        value={view.area}
        onChange={view.setArea}
        sx={{ minWidth: 175 }}
      />
      {grade && (
        <Select
          label="Grade"
          items={d.bounds.map((_, i) => 'G' + (i + 1))}
          value={view.g}
          onChange={view.setG}
          sx={{ minWidth: 92 }}
        />
      )}
      {education && <Select label="Pendidikan" items={edu} value={view.ed} onChange={view.setEd} />}
    </>
  );
}
export function Tag({ children, color = 'default' }) {
  return <Chip size="small" color={color} variant="soft" label={children} />;
}
export function LinkButton({ children, onClick }) {
  return (
    <Button
      size="small"
      color="primary"
      onClick={onClick}
      endIcon={<Iconify icon="eva:arrow-forward-fill" />}
    >
      {children}
    </Button>
  );
}
export function Metrics({ d, rows }) {
  const pay = sum(rows, 'pay'),
    extra = sum(rows, 'extra');
  const cells = !d.source.canRead
    ? [
        [
          'Pegawai aktif',
          rows.length + ' orang',
          'Unik di seluruh cakupan',
          'solar:users-group-rounded-bold',
          'info',
        ],
        ['Jabatan HIBRO', d.jobs.length, 'Dalam cakupan akun', 'solar:bill-list-bold', 'secondary'],
        [
          'Cabang',
          d.source.branches.length,
          'Sesuai mandat',
          'solar:chart-square-outline',
          'primary',
        ],
        [
          'Lintas cabang',
          rows.filter((x) => x.branches.length > 1).length + ' orang',
          'Dihitung satu kali',
          'solar:user-id-bold',
          'warning',
        ],
      ]
    : [
        [
          'Pegawai',
          rows.length + ' orang',
          d.jobs.length + ' jabatan · ' + d.source.branches.length + ' cabang',
          'solar:users-group-rounded-bold',
          'info',
        ],
        [
          'Pokok disetujui',
          money(pay),
          rows.filter((x) => x.pay != null).length + ' dari ' + rows.length + ' pegawai',
          'solar:wad-of-money-bold',
          'secondary',
        ],
        [
          'Usulan pokok',
          money(sum(rows, 'newpay')),
          extra == null ? 'Belum lengkap' : 'Per bulan',
          'solar:bill-list-bold',
          'primary',
        ],
        [
          'Tambahan bulanan',
          money(extra),
          extra == null
            ? 'Belum lengkap'
            : (pay ? '+' + percent(extra, pay) + ' · ' : '') +
              rows.filter((x) => x.extra).length +
              ' pegawai',
          'eva:trending-up-fill',
          'warning',
        ],
      ];
  return (
    <Box
      sx={{
        ...grid,
        gap: 1.75,
        gridTemplateColumns: { xs: 'repeat(2,minmax(0,1fr))', md: 'repeat(4,minmax(0,1fr))' },
      }}
    >
      {cells.map(([title, value, note, icon, color]) => (
        <Card key={title} sx={{ p: { xs: 1.5, sm: 2.25 }, minWidth: 0 }}>
          <Row sx={{ gap: 1, mb: 1 }}>
            <Box
              sx={{
                bgcolor: color + '.lighter',
                color: color + '.dark',
                borderRadius: 1.25,
                p: 0.8,
                display: 'flex',
              }}
            >
              <Iconify icon={icon} width={19} />
            </Box>
            <Typography variant="subtitle2" color="text.secondary">
              {title}
            </Typography>
          </Row>
          <Typography
            sx={{
              fontSize: { xs: 'clamp(14px,3.8vw,20px)', md: 'clamp(17px,1.5vw,25px)' },
              lineHeight: 1.6,
              fontWeight: 750,
              overflowWrap: 'anywhere',
            }}
          >
            {value}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {note}
          </Typography>
        </Card>
      ))}
    </Box>
  );
}
export function PersonCode({ person, d }) {
  return (
    <Stack>
      <b>{person.name}</b>
      <Typography variant="caption" color="text.secondary">
        {d.jobs[person.j]?.n ?? 'Jabatan belum terpetakan'}
      </Typography>
    </Stack>
  );
}
