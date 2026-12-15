import { createClient } from '@supabase/supabase-js';

import { CONFIG } from 'src/global-config';

const { url, key } = CONFIG.supabase;

export const supabase = url && key ? createClient(url, key) : null;

export async function hrisRpc(name, args) {
  if (!supabase) throw new Error('Koneksi Supabase HRIS belum dikonfigurasi.');

  const { data, error } = await supabase.schema('hris').rpc(name, args);
  if (error) {
    if (error.code === 'PGRST106' || error.code === 'PGRST202') {
      throw new Error(
        'API database HRIS belum tersedia di Supabase yang terhubung.',
        { cause: error }
      );
    }
    if (error.code === '42501') throw new Error('Mandat HRIS tidak mengizinkan tindakan ini.');
    if (error.message?.startsWith('hris:')) throw new Error(error.message.slice(6));
    throw new Error('Layanan HRIS gagal merespons. Coba lagi atau hubungi pengelola.');
  }
  return data;
}
