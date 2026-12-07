import { useState, useEffect } from 'react';

import { supabase } from 'src/lib/supabase';
import { resolveGdriveImageUrl } from 'src/lib/gdrive-image';

// ----------------------------------------------------------------------
// Hook profil user untuk layout HRIS (mengikuti pola HIBRO).
// Semua akses bersifat READ-ONLY ke project Supabase HIBRO:
// - auth.getUser()  : identitas sesi (id, email)
// - users_hibro     : role utama + nama_lengkap (konteks HIBRO, bukan izin HRIS)
// - get_user_role_keys (RPC baca) : semua role user (utama + rangkap)
// - kepegawaian     : nama_lengkap, jabatan, foto (via kepegawaian.user_id)
//
// Foto pegawai disimpan sebagai URL Google Drive — dirender lewat edge
// function gdrive-image-proxy (baca saja). Tanpa foto: avatar cadangan
// sesuai jenis kelamin (pola HIBRO: avatar-5 perempuan / avatar-25 laki-laki).
//
// Izin HRIS yang sah tetap mandat berbasis auth.uid() di RPC (fail-closed);
// data di sini hanya untuk tampilan (sidebar, akun) dan penyaringan menu UI.
// ----------------------------------------------------------------------

// Avatar cadangan bawaan template Minimal (bukan data pribadi)
const FALLBACK_AVATAR_FEMALE = '/assets/images/mock/avatar/avatar-5.webp';
const FALLBACK_AVATAR_MALE = '/assets/images/mock/avatar/avatar-25.webp';

export function useMockedUser() {
  const [photoURL, setPhotoURL] = useState(null);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [jabatan, setJabatan] = useState('');
  const [role, setRole] = useState('');
  const [roles, setRoles] = useState([]);
  const [userId, setUserId] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadUserProfile = async () => {
      try {
        setLoading(true);

        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();

        if (!authUser) {
          setLoading(false);
          return;
        }

        // Identitas dasar dari sesi auth
        setEmail(authUser.email || '');
        setUserId(authUser.id);

        // Role utama + nama dari users_hibro (read-only)
        const { data: userHibro } = await supabase
          .from('users_hibro')
          .select('role, nama_lengkap')
          .eq('id', authUser.id)
          .single();

        if (userHibro) {
          setRole(userHibro.role || '');
          if (userHibro.nama_lengkap) {
            setDisplayName(userHibro.nama_lengkap);
          }
        }

        // Semua role user (utama + rangkap jabatan) via RPC baca
        const { data: roleKeys } = await supabase.rpc('get_user_role_keys', {
          user_id_param: authUser.id,
        });

        if (Array.isArray(roleKeys) && roleKeys.length > 0) {
          setRoles(roleKeys);
        } else {
          setRoles(userHibro?.role ? [userHibro.role] : []);
        }

        // Nama, jabatan, dan foto pegawai via tautan kepegawaian.user_id (read-only)
        const { data: kepegawaianData } = await supabase
          .from('kepegawaian')
          .select('nama_lengkap, jabatan, foto_url, jenis_kelamin')
          .eq('user_id', authUser.id)
          .maybeSingle();

        if (kepegawaianData) {
          if (kepegawaianData.nama_lengkap) {
            setDisplayName(kepegawaianData.nama_lengkap);
          }
          if (kepegawaianData.jabatan) {
            setJabatan(kepegawaianData.jabatan);
          }

          if (kepegawaianData.foto_url) {
            // URL Google Drive tidak bisa di-hotlink — lewat proxy dengan token sesi
            const {
              data: { session },
            } = await supabase.auth.getSession();
            setPhotoURL(resolveGdriveImageUrl(kepegawaianData.foto_url, session?.access_token || null));
          } else {
            // Avatar cadangan sesuai jenis kelamin (pola HIBRO)
            setPhotoURL(
              kepegawaianData.jenis_kelamin === 'Perempuan' ? FALLBACK_AVATAR_FEMALE : FALLBACK_AVATAR_MALE
            );
          }
        }
      } catch {
        // Gagal memuat profil: biarkan data kosong, UI tetap berjalan
      } finally {
        setLoading(false);
      }
    };

    loadUserProfile();

    return () => {};
  }, []);

  const user = {
    id: userId,
    displayName,
    email,
    photoURL,
    jabatan,
    role,
    roles: roles.length > 0 ? roles : role ? [role] : [],
  };

  return { user, loading };
}
