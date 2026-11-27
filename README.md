# SIMALUMNI — Sistem Informasi Alumni MTS FT UJB

Sistem pengelolaan data alumni Program Studi Magister Teknik Sipil, Fakultas Teknik Universitas Janabadra.
Arsitekturnya sama dengan SIMTESIS:

| Bagian | Teknologi | Isi |
|---|---|---|
| Database | **Google Sheet** milik akun prodi | sheet `Users`, `Profil`, `Pekerjaan`, `Sertifikasi`, `Prestasi`, `Log` |
| Server / API | **Google Apps Script** (`apps-script/Code.gs`) | login, validasi, hak akses, email |
| Website | **GitHub Pages** (`index.html`, `config.js`, `assets/`) | tampilan untuk alumni, admin, dan publik |
| Foto alumni | **Google Drive** | folder *Foto Alumni MTS FTUJB* |

Biaya: gratis. Data tetap berada di Google Drive prodi dan bisa dibuka langsung sebagai spreadsheet.

---

## 1. Fitur

### Alumni (mengisi mandiri)
- **Daftar sendiri** dengan NIM dan email, atau masuk memakai akun yang dibuat admin lewat impor.
- **Formulir 6 bagian** dengan penanda kelengkapan (%). Setiap bagian bisa disimpan terpisah, dan pindah bagian otomatis menyimpan isian.
  1. **Data Pribadi**: **foto diri (wajib)**, nama & gelar, jenis kelamin, tanggal lahir, kontak, domisili, LinkedIn/Scholar, dan deskripsi diri. Foto diunggah ke Google Drive prodi dan otomatis diperkecil.
  2. **Akademik**: angkatan, bulan lulus, konsentrasi (MK / SDA / Transportasi), judul tesis, pembimbing, IPK, riwayat S1.
  3. **Pekerjaan & Jabatan**: status (bekerja / wiraswasta / studi lanjut / mencari kerja), waktu tunggu kerja, dampak S2 terhadap karier, kontak atasan untuk survei pengguna lulusan, serta **riwayat pekerjaan** berisi instansi, jenis instansi, jabatan, tingkat jabatan, periode, lokasi, kesesuaian bidang, penghasilan, dan lingkup kerja. Setiap kenaikan jabatan bisa dicatat sebagai entri baru.
  4. **Kompetensi**: 8 kompetensi, masing-masing dinilai dua kali: *saat lulus* dan *dibutuhkan di pekerjaan* (pola tracer study), ditambah keahlian utama, perangkat lunak, bahasa asing, dan minat.
  5. **Sertifikasi & Prestasi** (opsional): SKK/SKA, IPM PII, BNSP, penghargaan.
  6. **Masukan untuk Prodi**: kepuasan, relevansi kurikulum, kesediaan merekomendasikan, saran, kesediaan berkontribusi (dosen tamu, kuliah lapangan, narasumber kurikulum, mentor), dan persetujuan penggunaan data.
- **Direktori Alumni**: alumni bisa mencari rekan berdasarkan nama, instansi, kota, atau keahlian. Yang tampil hanya alumni yang mengizinkan, dan kontak hanya muncul bila diizinkan.
- Ganti password dan lupa password (tautan reset dikirim ke email, berlaku 1 jam).

### Dashboard Alumni publik (tanpa login)
- Alamat: `https://<akun>.github.io/simalumni/#/alumni`. Bisa dipasang di situs prodi atau dibagikan ke calon mahasiswa dan mitra. Tombolnya juga ada di halaman masuk.
- Isinya **angka agregat**: jumlah alumni, % bekerja, jumlah instansi, alumni bersertifikat, jenis instansi, tingkat jabatan, sebaran provinsi, konsentrasi, tahun lulus, dan keahlian terbanyak.
- **Galeri profil alumni** berisi foto, nama dan gelar, jabatan, tempat kerja, konsentrasi, tahun lulus, keahlian, perangkat lunak, dan sertifikasi kompetensi. Galeri bisa dicari dan disaring.
- Profil hanya tampil bila alumni memilih **Ya** pada isian *Tampilkan … di Dashboard Alumni publik* (bagian Masukan untuk Prodi) **dan** akunnya sudah diverifikasi admin. Alumni yang belum mengisi tidak ditampilkan.
- Data rahasia tidak pernah dikirim ke halaman ini: email, HP, alamat, tanggal lahir, penghasilan, status kerja per orang, penilaian kompetensi per orang, masukan, dan catatan admin.
- Data disimpan sementara (cache) maksimal 5 menit, dan langsung disegarkan setiap ada perubahan data.

### Admin prodi (memantau)
- **Dashboard** dengan filter tahun lulus, konsentrasi, dan status verifikasi:
  - angka ringkas: jumlah alumni, kelengkapan rata-rata, % bekerja, rata-rata waktu tunggu kerja (dan % ≤ 6 bulan), % pekerjaan sesuai bidang, kepuasan, relevansi kurikulum, % rekomendasi, jumlah yang menunggu verifikasi;
  - grafik: status, jenis instansi, tingkat jabatan, kesesuaian bidang, dampak S2, penghasilan, lingkup, sebaran provinsi, konsentrasi, alumni per tahun lulus, sertifikasi, kesediaan berkontribusi;
  - **kesenjangan kompetensi** (saat lulus vs dibutuhkan), diurutkan dari kesenjangan terbesar, sebagai bahan peninjauan kurikulum.
- **Data Alumni**: cari dan saring per konsentrasi, tahun lulus, status, verifikasi, dan kelengkapan (termasuk "belum pernah memperbarui" dan "tidak diperbarui > 12 bulan").
- **Detail alumni**: seluruh isian, catatan internal admin, dan riwayat aktivitas. Admin bisa memverifikasi atau menolak akun, **mengubah data atas nama alumni**, me-reset password, atau menghapus data.
- **Unduh CSV**: profil lengkap (termasuk pekerjaan saat ini) dan riwayat pekerjaan. File bisa langsung dibuka di Excel.
- **Kirim pengingat email** ke alumni yang datanya belum lengkap atau sudah lama tidak diperbarui. Email memuat persentase kelengkapan dan daftar bagian yang belum diisi.
- **Impor massal**: tempel tabel dari Excel, Google Sheet, atau SIMTESIS untuk membuat akun alumni sekaligus, dengan opsi kirim email undangan.
- Kelola akun admin (misalnya kaprodi, sekretaris prodi, staf).

### Keamanan
- Password disimpan sebagai hash (HMAC-SHA256 dengan *salt* dan kunci rahasia skrip).
- Hak akses dicek di server. Alumni hanya bisa membaca dan mengubah datanya sendiri.
- Ada pembatasan percobaan login, sesi berakhir otomatis (14 hari), dan mengganti password memutus sesi lama.
- Isian yang diawali `=`, `+`, `-`, `@` disimpan sebagai teks, sehingga tidak bisa menjadi rumus di Sheet.

---

## 2. Instalasi (± 20 menit)

> Gunakan **akun Google prodi yang sama dengan SIMTESIS** (atau akun khusus prodi). Seluruh data tersimpan di Drive akun ini.
> Jika akun **@janabadra.ac.id** tidak bisa memilih akses "Siapa saja", gunakan akun Gmail biasa milik prodi.

### Langkah A — Google Sheet & Apps Script
1. Buka <https://sheets.new>, lalu beri nama misalnya **Database SIMALUMNI MTS**.
2. Pilih **Ekstensi → Apps Script**.
3. Hapus isi `Code.gs` bawaan, lalu **tempel seluruh isi** `apps-script/Code.gs`. Klik 💾 Simpan.
4. (Disarankan) Buka ⚙️ **Setelan Project**, centang *Tampilkan file manifes "appsscript.json"*, lalu ganti isinya dengan `apps-script/appsscript.json`. Langkah ini mengatur zona waktu ke Asia/Jakarta.
5. Di bagian atas `Code.gs`, isi pengaturan `APP`:
   - `URL_WEBSITE`: alamat GitHub Pages (diisi setelah Langkah C, lalu simpan dan deploy versi baru). Wajib diisi agar tautan reset password dan pengingat berfungsi.
   - `EMAIL_ADMIN`: (opsional) email yang diberi tahu setiap ada pendaftaran baru.
   - `VERIFIKASI_WAJIB`: `false` (bawaan) berarti alumni baru langsung bisa mengisi; `true` berarti harus diverifikasi admin dulu.
6. Pilih fungsi **`setup`** lalu klik **▶ Jalankan**. Setujui izin: **Tinjau izin → Lanjutan → Buka (tidak aman) → Izinkan**. Peringatan ini normal karena skripnya milik Anda sendiri.
   - Sheet `Users`, `Profil`, `Pekerjaan`, `Sertifikasi`, `Prestasi`, dan `Log` akan terbentuk.
   - Akun admin pertama: **username `admin`, password `admin12345`**. **Segera ganti** lewat menu *Akun*.

### Langkah B — Deploy sebagai Web App
1. Klik **Deploy → Deployment baru → ⚙️ → Aplikasi web**.
2. Isi **Jalankan sebagai: Saya** dan **Yang memiliki akses: Siapa saja**.
3. Klik **Deploy** dan salin URL yang berakhiran `/exec`.
4. Uji di **jendela Incognito**. Jika muncul `{"ok":true,"app":"SIMALUMNI",...}`, API sudah berjalan.

### Langkah C — Website di GitHub Pages
1. Di GitHub, buat repository baru, misalnya `simalumni` (**Public**).
2. Unggah `index.html`, `config.js`, folder `assets/` (berisi `style.css` dan `app.js`), dan `README.md`.
3. Edit `config.js` dan tempel URL dari Langkah B:
   ```js
   window.SIMALUMNI_CONFIG = { API_URL: 'https://script.google.com/macros/s/AKfycb..../exec' };
   ```
4. Buka **Settings → Pages → Source: Deploy from a branch → `main` / `(root)` → Save**.
5. Setelah 1–2 menit, website tersedia di `https://<akun>.github.io/simalumni/`.
6. Salin alamat ini ke `APP.URL_WEBSITE` di Code.gs, simpan, lalu **deploy versi baru** (bagian 4).

---

## 3. Penggunaan awal yang disarankan
1. Masuk sebagai `admin`, ganti password, lalu tambahkan akun admin lain di menu **Admin**.
2. Menu **Impor**: salin daftar lulusan (dari SIMTESIS sheet `Tesis`/`Users` yang statusnya selesai, atau dari data yudisium) dengan kolom `NIM`, `Nama`, `Email`, `Lulus`, `Konsentrasi`, `Judul tesis`. Klik **Pratinjau → Impor**, lalu centang *kirim email undangan* bila alamat email tersedia.
3. Bagikan alamat website di grup WhatsApp alumni. Alumni yang belum diimpor bisa **mendaftar sendiri**; verifikasi mereka di **Dashboard → Menunggu verifikasi**.
4. Secara berkala (misalnya tiap semester), buka **Data Alumni → Kirim pengingat**.
5. Untuk laporan akreditasi atau tracer study, gunakan **Unduh CSV** atau buka spreadsheet langsung.

**Kuota email:** Gmail biasa ± 100 email/hari, Google Workspace ± 1.500/hari. Jika kuota habis, sisa pengingat bisa dikirim keesokan harinya.

---

## 4. Memperbarui kode
- **Code.gs berubah:** tempel kode baru, Simpan, lalu **Deploy → Kelola deployment → ✏️ Edit → Versi: Versi baru → Deploy**. URL `/exec` tetap sama. Jika ada kolom baru, jalankan `setup` sekali lagi. Fungsi ini aman diulang: data tidak terhapus, hanya kolom yang kurang yang ditambahkan.
- **Website berubah:** unggah ulang file ke GitHub, lalu tekan Ctrl+F5.

## 5. Menyesuaikan formulir
Seluruh pilihan dan pertanyaan diatur di bagian atas `Code.gs`, dan website membacanya otomatis:
- `OPSI`: daftar pilihan (konsentrasi, jenis instansi, tingkat jabatan, kisaran penghasilan, dll.).
- `KOMPETENSI`: butir penilaian diri.
- `FORM` dan `SUBFORM`: urutan bagian, label, isian wajib (`req: 1`), dan isian bersyarat (`jika`).

Label boleh diubah kapan saja. Untuk menambah butir baru, beri kunci `k` yang unik, simpan, jalankan `setup`, lalu deploy versi baru. Kolomnya otomatis ditambahkan di sheet.

## 6. Kendala umum
| Gejala | Penyebab / solusi |
|---|---|
| "URL API belum diatur" | `config.js` belum diisi URL `/exec`. |
| "Respons server tidak valid" | Akses deployment belum **Siapa saja**, atau URL yang dipakai berakhiran `/dev`. |
| Membuka URL `/exec` menampilkan "Maaf, tidak dapat membuka file" | Browser login ke beberapa akun Google. Uji di Incognito (lihat catatan SIMTESIS). |
| "Sheet … belum ada" | Jalankan fungsi `setup`. |
| Tautan reset password tidak terkirim | `APP.URL_WEBSITE` belum diisi, atau email masuk folder spam. |
| Foto tidak tampil | Akun Workspace kampus mungkin melarang berbagi "siapa saja yang memiliki link". Gunakan akun Gmail prodi. |
| Perubahan Code.gs tidak berpengaruh | Belum deploy **versi baru**. |
