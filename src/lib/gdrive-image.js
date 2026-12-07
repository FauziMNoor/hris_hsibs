/**
 * Resolve URL foto profil Google Drive agar bisa dirender browser.
 * (Port ringkas dari resolveGdriveImageUrl HIBRO — hanya bagian baca.)
 *
 * URL Google Drive (https://drive.google.com/uc?id=...) TIDAK bisa dirender
 * langsung oleh browser (Google membalas redirect/HTML interstitial/403 saat
 * di-hotlink). File disajikan lewat edge function `gdrive-image-proxy` milik
 * project Supabase HIBRO — HRIS memanggil endpoint ini secara baca saja,
 * sama seperti memanggil RPC baca; tidak ada perubahan di sisi HIBRO.
 */

/**
 * Ekstrak Google Drive file ID dari berbagai format URL,
 * atau kembalikan input apa adanya jika sudah berupa file ID mentah.
 *
 * Mendukung:
 *   - https://drive.google.com/uc?id=FILE_ID
 *   - https://drive.google.com/file/d/FILE_ID/view
 *   - https://drive.google.com/open?id=FILE_ID
 *   - FILE_ID mentah
 *
 * @param {string} urlOrFileId - URL atau file ID
 * @returns {string|null} file ID atau null
 */
export function extractGdriveFileId(urlOrFileId) {
  if (!urlOrFileId) return null;
  const str = String(urlOrFileId).trim();

  // Sudah berupa file ID mentah (tidak mengandung slash / tanda tanya)
  if (!/[/?:]/.test(str)) return str;

  // ...?id=FILE_ID
  const idMatch = str.match(/[?&]id=([^&#]+)/);
  if (idMatch) return idMatch[1];

  // /file/d/FILE_ID/
  const dMatch = str.match(/\/file\/d\/([^/]+)/);
  if (dMatch) return dMatch[1];

  return null;
}

/**
 * Bangun URL preview via edge function gdrive-image-proxy (mode authenticated).
 *
 * @param {string} fileId - Google Drive file ID
 * @param {string|null} [sessionToken] - Supabase access token
 * @returns {string|null} URL proxy, atau null kalau tidak bisa dibangun
 */
export function getGdriveFileProxyUrl(fileId, sessionToken = null) {
  if (!fileId) return null;
  if (!sessionToken) return null;

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;

  return `${supabaseUrl}/functions/v1/gdrive-image-proxy?id=${fileId}&token=${sessionToken}`;
}

/**
 * Resolve URL foto agar siap dipakai sebagai <img src>.
 *
 * URL Google Drive diproxy lewat edge function; URL lain
 * (Supabase Storage, blob:, data:, dll) dikembalikan apa adanya.
 *
 * @param {string|null} url - URL foto dari DB (bisa Drive / Supabase / null)
 * @param {string|null} [sessionToken] - Supabase access token (wajib untuk URL Drive)
 * @returns {string|null} URL yang bisa dirender, atau null
 */
export function resolveGdriveImageUrl(url, sessionToken = null) {
  if (!url || typeof url !== 'string') return url || null;

  // Sudah berupa URL proxy — pakai langsung
  if (url.includes('/functions/v1/gdrive-image-proxy')) return url;

  // Hanya URL Google Drive yang perlu diproxy
  if (!url.includes('drive.google.com')) return url;

  const fileId = extractGdriveFileId(url);
  if (!fileId) return url;

  return getGdriveFileProxyUrl(fileId, sessionToken) || url;
}
