import { isActiveLink } from 'minimal-shared/utils';

// ----------------------------------------------------------------------

/**
 * Cek apakah subtree menu (item beserta seluruh children-nya) aktif untuk pathname saat ini.
 * (Port dari HIBRO.)
 *
 * PENTING: self-match item HANYA exact match (deep = false), BUKAN prefix/deep match.
 * Deep match `isActiveLink(pathname, path, true)` memakai substring `includes`, sehingga
 * path prefix seperti `/dashboard/upah` akan ikut aktif untuk SEMUA route di bawahnya
 * meskipun route tersebut adalah menu terpisah yang bukan anak dari item ini.
 *
 * Item grup tetap aktif bila:
 * - path-nya sama persis dengan pathname, atau
 * - salah satu children (rekursif) match exact.
 */
export function isNavSubtreeActive(pathname, item) {
  if (item.path && isActiveLink(pathname, item.path, false)) return true;
  if (item.children) return item.children.some((child) => isNavSubtreeActive(pathname, child));
  return false;
}
