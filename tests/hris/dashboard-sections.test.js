import test from 'node:test';
import assert from 'node:assert/strict';
import { paths } from '../../src/routes/paths.js';
import {
  activeSection,
  sectionHref,
  wageSections,
  staffingSections,
} from '../../src/routes/dashboard-sections.js';

test('Submenu upah termasuk persetujuan dapat dibuka lewat URL dan Ringkasan menjadi bawaan', () => {
  const path = paths.dashboard.wageScale;
  const links = wageSections.map(({ id }) => sectionHref(path, wageSections, id));
  assert.equal(new Set(links).size, 10);
  assert.ok(!links.includes(path + '?tab=career'));
  assert.equal(activeSection(wageSections, '?tab=career').id, 'parameters');
  assert.ok(!links.includes(path + '?tab=readiness'));
  assert.equal(activeSection(wageSections, '?tab=readiness').id, 'summary');
  assert.ok(links.includes(path + '?tab=guide'));
  assert.ok(links.includes(path + '?tab=policy'));
  assert.ok(links.includes(path + '?tab=approval'));
  assert.equal(links[0], path);
  links.forEach((link, i) =>
    assert.equal(
      activeSection(wageSections, new URL(link, 'https://localhost').search).id,
      wageSections[i].id
    )
  );
  assert.equal(activeSection(wageSections, '?tab=unknown').id, 'summary');
});

test('Sidebar mempertahankan periode manpower dan membuang filter yang tidak terkait', () => {
  const { wageScale, staffingMap } = paths.dashboard;
  const current = { pathname: staffingMap, search: '?tahun=2026&bulan=12&tab=usulan' };
  assert.equal(
    sectionHref(staffingMap, staffingSections, 'kandidat', current),
    staffingMap + '?tahun=2026&bulan=12&tab=kandidat'
  );
  assert.equal(
    sectionHref(staffingMap, staffingSections, 'ringkasan', current),
    staffingMap + '?tahun=2026&bulan=12'
  );
  assert.equal(
    sectionHref(wageScale, wageSections, 'parameters', current),
    wageScale + '?tab=parameters'
  );
  assert.equal(
    sectionHref(wageScale, wageSections, 'budget', {
      pathname: wageScale,
      search: '?tab=roster&cek=umk',
    }),
    wageScale + '?tab=budget'
  );
});
