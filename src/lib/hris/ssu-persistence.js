import { check, validateParameters } from './calc/ssu.js';
import { loadSsu, applyBackup, parameterBackup } from './ssu-source.js';

export function serializeSsu(d) {
  validateParameters(d);
  return {
    parameters: parameterBackup(d),
    evaluations: Object.fromEntries(d.jobs.map((j) => [j.id, j.l])),
  };
}

export function hydrateSsu(master, config) {
  if (!config) return master;
  const d = applyBackup(master, { version: 2, parameters: config.parameters });
  return {
    ...d,
    jobs: d.jobs.map((j) => {
      const levels = config.evaluations[j.id] ?? j.l;
      check(
        Array.isArray(levels) &&
          levels.length === d.factors.length &&
          levels.every((v) => v === null || (Number.isInteger(v) && v >= 1 && v <= 5)),
        'Evaluasi jabatan di HRIS tidak valid.'
      );
      return { ...j, l: levels };
    }),
  };
}

export async function loadSsuState(rpc) {
  const [master, state] = await Promise.all([
    loadSsu(rpc),
    rpc('hris_get_ssu_state').catch((error) => {
      if (error.cause?.code !== 'PGRST202') throw error;
      return { missing: true, canManage: false, canRead: false, scenarios: [] };
    }),
  ]);
  check(
    state && Array.isArray(state.scenarios) && (!state.revision || state.config),
    'Konfigurasi SSU tidak lengkap. Muat ulang HRIS.'
  );
  const config = state.canRead ? state.config : null;
  return {
    d: hydrateSsu(master, config),
    state: { ...state, config, scenarios: config ? state.scenarios : [] },
  };
}

export async function saveSsu(rpc, state, d, name = null, archive = null, minimums = []) {
  check(state.canManage, 'Perlu mandat policy.manage tingkat lembaga.');
  const official = minimums.length > 0;
  check(!official || (name == null && archive == null), 'Skenario tidak dapat mengubah UMK resmi.');
  const result = await rpc(official ? 'hris_save_ssu_parameters' : 'hris_save_ssu_state', {
    p_revision: state.revision,
    p_config: archive ? null : serializeSsu(d),
    ...(official ? { p_minimums: minimums } : { p_name: name, p_archive: archive }),
  });
  check(
    result?.revision === state.revision + 1 && result.config,
    'Revisi belum terkonfirmasi. Muat ulang halaman.'
  );
  return result;
}
