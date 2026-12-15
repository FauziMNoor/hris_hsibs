# Deploy ke Coolify

Aplikasi ini adalah SPA Vite statis (browser router, tanp server API sendiri).
Deploy memakai **Dockerfile**: build `dist/` dengan Node, lalu sajikan lewat
Nginx. Nginx diperlukan karena rute seperti `/dashboard/struktur-upah` harus
jatuh ke `index.html` saat di-refresh.

Berkas terkait:

| Berkas | Fungsi |
|---|---|
| `Dockerfile` | Build Vite + image Nginx, menerima `VITE_*` sebagai build arg |
| `deploy/nginx.conf` | SPA fallback, cache aset, gzip |
| `deploy/nginx-security-headers.conf` | Header keamanan dasar |
| `.dockerignore` | Kecualikan `node_modules`, `dist`, `.env`, `db`, `tests` |

## Prasyarat

- Server Coolify yang sudah jalan dengan domain/IP publik.
- Repo `git@github.com:FauziMNoor/hris_hsibs.git` (privat) → Coolify butuh
  akses baca (GitHub App atau deploy key).
- Record DNS `A` untuk domain aplikasi, mis. `hris.contoh.sch.id` → IP server.
- Proyek Supabase sumber auth (HIBRO) beserta **anon key**.

## Langkah

### 1. DNS

Buat `A` record `hris.contoh.sch.id` → IP server Coolify. Tunggu propagasi
sebelum minta sertifikat, supaya Let's Encrypt tidak gagal validasi.

### 2. Beri Coolify akses ke repo

**Sources → + Add → GitHub App** (paling mudah untuk repo privat): ikuti
instalasi, pilih organisasi/akun `FauziMNoor`, izinkan repo `hris_hsibs`.

Alternatif tanpa GitHub App: **Sources → + Add → Deploy Key**, salin public
key ke GitHub → repo → *Settings → Deploy keys*, lalu pakai URL SSH repo.

### 3. Buat resource aplikasi

**Project → + New → Application → Git based**:

- Repository: `hris_hsibs`, branch `main`
- Build Pack: **Dockerfile**
- Dockerfile location: `/Dockerfile`
- Base directory: `/`
- Ports Exposes: **80** (port Nginx di dalam image)

Jangan pilih build pack Nixpacks/Static: keduanya tidak memberi SPA fallback
tanpa konfigurasi tambahan, sedangkan `deploy/nginx.conf` sudah menanganinya.

### 4. Isi environment variable

Di tab **Environment Variables** aplikasi, tambahkan dua variabel dan
**aktifkan opsi build-time** pada keduanya (di Coolify berupa toggle
"Build Variable?" / "Available at buildtime"):

```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
```

Ini wajib: Vite meng-*inline* `VITE_*` ke bundle saat `npm run build`. Kalau
variabel hanya tersedia saat runtime, hasil build tetap kosong dan login akan
menampilkan "Koneksi Supabase HRIS belum dikonfigurasi." Nama variabel harus
sama dengan `ARG` di `Dockerfile`; Coolify mengirimkannya sebagai `--build-arg`.

`VITE_SUPABASE_ANON_KEY` memang publik (ada di bundle). Jangan pernah memakai
`service_role` key di sini.

### 5. Domain dan SSL

Tab **Domains**: isi `https://hris.contoh.sch.id`, aktifkan **Generate SSL**
(Let's Encrypt). Traefik Coolify akan meneruskan ke port 80 container.

### 6. Healthcheck (opsional)

Path `/`, port `80`, expected `200`. `index.html` selalu ada, jadi cukup.

### 7. Deploy

Klik **Deploy**. Build pertama mengunduh dependency lalu `vite build`
(±1–3 menit). Kalau server hanya 1 GB RAM, siapkan swap 1–2 GB atau naikkan
RAM; `npm ci` + Vite bisa kehabisan memori.

### 8. Sesuaikan Supabase

- Supabase → **Authentication → URL Configuration**: set *Site URL* ke domain
  baru dan tambahkan domain itu di *Redirect URLs*. Login saat ini memakai
  email+password + MFA, tetapi ini mencegah tautan auth/reset yang salah arah.
- Pastikan schema `hris` ada di **API → Exposed schemas** (sudah jadi syarat
  uji lokal; tanpa ini RPC HRIS membalas `PGRST106`).
- Edge function `gdrive-image-proxy` (foto pegawai dari Google Drive) memakai
  origin aplikasi; kalau CORS-nya dibatasi, tambahkan domain baru di sisi
  fungsi tersebut. Ini bagian HIBRO — jangan diubah dari repo ini tanpa
  persetujuan pemilik.

### 9. Verifikasi

1. Buka `https://hris.contoh.sch.id` → halaman login tampil.
2. Login akun Supabase, lalu pastikan `/dashboard` terbuka.
3. Refresh di rute dalam, mis. `/dashboard/perencanaan-pegawai?tab=kebutuhan`
   → harus tetap 200 dan halaman termuat (bukan 404).
4. Buka DevTools → Network: `index.html` `Cache-Control: no-store`, berkas
   `/assets/*` `immutable`.

### 10. Update berikutnya

Push ke `main` → Coolify otomatis deploy (webhook dari GitHub App), atau
**Deploy** manual. Karena `index.html` tidak di-cache, pengguna langsung dapat
versi baru pada refresh biasa.

## Troubleshooting

| Gejala | Sebab | Tindakan |
|---|---|---|
| Login: "Koneksi Supabase HRIS belum dikonfigurasi" | `VITE_*` tidak ikut build | Tandai build-time, lalu **Redeploy** (bukan restart) |
| Refresh rute dalam → 404 | Fallback SPA tidak aktif | Pastikan build pack Dockerfile dan `deploy/nginx.conf` terpakai |
| RPC membalas "API database HRIS belum tersedia" | `hris` belum di-exposed | Tambah di Supabase API settings |
| Build gagal / killed | RAM kurang | Tambah swap atau memori server |
| Halaman putih tanpa error login | Bundle lama ter-cache | Hard refresh; cek `no-store` pada `index.html` |
| Foto pegawai tidak tampil | CORS/otentikasi edge function | Periksa `gdrive-image-proxy` di proyek HIBRO |

## Alternatif tanpa Docker

Kalau server sudah punya Nginx sendiri: `npm ci && npm run build`, salin
`dist/` ke document root, dan pakai `deploy/nginx.conf` sebagai server block.
Cara ini mengharuskan env build diisi manual saat build.
