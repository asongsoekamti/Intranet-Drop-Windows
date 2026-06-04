# Intranet Drop

> **Idea and script by Andreas Hagi — [instagram.com/hagiandreas](https://instagram.com/hagiandreas)**

Hub transfer file ringan untuk jaringan lokal (intranet/LAN). Buka lewat browser, **drag & drop**, **tanpa batas ukuran**, **tanpa password** — mirip konsep file hub seperti CasaOS, tapi super ringan: **pure Node.js, tanpa dependency, tanpa `npm install`**.

Dilengkapi upload **multi-koneksi ala IDM**, **resume**, **antrian**, dan **progress per-chunk**.

![Node](https://img.shields.io/badge/Node.js-%E2%89%A518-3fb950)
![Deps](https://img.shields.io/badge/dependencies-0-238636)
![License](https://img.shields.io/badge/license-MIT-blue)

---

## Daftar isi

- [Fitur](#fitur)
- [Persyaratan](#persyaratan)
- [Instalasi cepat](#instalasi-cepat)
- [Instalasi di laptop baru (fresh install, Windows)](#instalasi-di-laptop-baru-fresh-install-windows)
- [Menjalankan](#menjalankan)
- [Cara pengoperasian](#cara-pengoperasian)
- [Control panel (port & penyimpanan)](#control-panel-port--penyimpanan)
- [Akses dari perangkat lain](#akses-dari-perangkat-lain)
- [Konfigurasi & variabel lingkungan](#konfigurasi--variabel-lingkungan)
- [Cara kerja (teknis)](#cara-kerja-teknis)
- [Pemecahan masalah](#pemecahan-masalah)
- [Struktur proyek](#struktur-proyek)
- [Keamanan](#keamanan)
- [Lisensi](#lisensi)

---

## Fitur

| Fitur | Keterangan |
|--------|------------|
| Tanpa batas ukuran | File ditulis langsung ke disk; batas hanya ruang disk |
| Semua jenis file | Tidak ada filter tipe/MIME |
| Multi-koneksi (IDM-style) | File dipecah jadi chunk 4 MB & dikirim **paralel** (sampai 32 koneksi/file) |
| Resume | Upload yang putus bisa **dilanjutkan**, chunk yang sudah masuk tidak diulang |
| Antrian | Banyak file otomatis antre; atur jumlah file sekaligus |
| Progress per-chunk | Bar bersegmen ala IDM (kuning = kirim, hijau = selesai) |
| Control panel | Ubah **port** & **folder penyimpanan** lewat web, tanpa edit file |
| Index of files | Halaman daftar direktori klasik (`/index-of`) |
| Passwordless | Tanpa login — untuk LAN tepercaya |
| Zero dependency | Hanya butuh Node.js |

---

## Persyaratan

- **Node.js 18+** ([unduh](https://nodejs.org/))
- Windows, macOS, atau Linux
- Perangkat lain berada di **jaringan/WiFi yang sama**

Cek Node:

```bash
node -v
```

---

## Instalasi cepat

```bash
git clone https://github.com/hagiandreas/intranet-drop.git
cd intranet-drop
npm start          # atau: node server.js
```

Buka **http://127.0.0.1:8080**

> Tidak ada dependency yang diunduh — `npm start` hanya menjalankan `node server.js`.

**Windows:** cukup double-click `start.bat`.
**Linux/macOS:** `chmod +x start.sh && ./start.sh`.

---

## Instalasi di laptop baru (fresh install, Windows)

Untuk PC yang akan menjadi **server** (penyimpan file) dan belum pernah memakai aplikasi ini.

### 1. Salin folder proyek
Copy seluruh folder `intranet-drop` ke PC, mis. `C:\Users\NamaAnda\intranet-drop`. Pastikan **semua file** ikut.

### 2. Install Node.js
Unduh versi **LTS** dari [nodejs.org](https://nodejs.org/), install dengan opsi default, lalu buka **Command Prompt** baru dan cek `node -v`.

### 3. Izinkan firewall (agar perangkat lain bisa connect)
Klik kanan **`allow-firewall.bat`** → **Run as administrator** → tunggu pesan **OK**.
*(Opsional)* jika WiFi berprofil *Public*: klik kanan **`set-network-private.bat`** → Run as administrator.

### 4. Jalankan
Double-click **`start.bat`**. Jendela terminal akan terbuka (jangan ditutup) dan browser otomatis membuka halaman.

### 5. (Opsional) Atur port & folder
Buka **http://127.0.0.1:8080/admin** untuk mengatur port dan folder penyimpanan.

---

## Menjalankan

| Sistem | Cara |
|--------|------|
| Windows | Double-click `start.bat` (atau `restart.bat` untuk start ulang bersih) |
| Linux/macOS | `./start.sh` |
| Semua | `node server.js` atau `npm start` |

- **Jangan tutup** jendela terminal selama dipakai (menutupnya menghentikan server).
- Hentikan dengan `Ctrl+C` atau menutup jendela.
- Cek server hidup (Windows): `check-server.bat`.

---

## Cara pengoperasian

### Halaman utama — `http://IP:PORT/`

| Aksi | Cara |
|------|------|
| Upload | Seret file ke area, atau klik untuk memilih (banyak file sekaligus) |
| **Koneksi/file** | Jumlah koneksi paralel per file (1–32, default 16) |
| **File sekaligus** | Berapa file diproses bersamaan (default 1) |
| Progress per-chunk | Bar bersegmen: abu = menunggu, kuning = dikirim, hijau = selesai |
| Batalkan | Tombol **✕** per file, atau **Batalkan semua** (membuang progress) |
| **Lanjutkan (resume)** | Pada file gagal/putus, klik **Lanjutkan** — hanya sisa yang diulang |
| Bersihkan selesai | Hapus baris yang sudah selesai/batal |
| Buka folder | Klik ikon folder |
| Download | Klik file (atau tombol ↓) |
| Hapus | Tombol **×** saat hover kartu |
| Buat folder | **+ Folder** |

### Index of files — `http://IP:PORT/index-of`
Tampilan daftar direktori klasik (nama, tanggal, ukuran) dari folder penyimpanan aktif.

---

## Control panel (port & penyimpanan)

Buka **http://IP:PORT/admin**:

- **Port server** — ubah port (1024–65535), diterapkan langsung, browser admin diarahkan ke URL baru.
- **Folder penyimpanan** — arahkan ke folder lain (mis. `D:\Share\Drop`). File lama tetap di folder lama.

Semua tersimpan di **`config.json`**. Setelah ganti port, jalankan lagi `allow-firewall.bat` (Admin).

---

## Akses dari perangkat lain

1. Pastikan server jalan & firewall sudah diizinkan.
2. Cari IP PC server: `ipconfig` (Windows) / `ip a` (Linux) → catat **IPv4**, mis. `192.168.1.26`.
3. Di perangkat lain buka: **`http://192.168.1.26:PORT`**.

> Jangan pakai `127.0.0.1` di perangkat lain — itu mengarah ke perangkat itu sendiri.

---

## Konfigurasi & variabel lingkungan

`config.json` (dibuat otomatis; contoh ada di `config.example.json`):

```json
{
  "port": 8080,
  "storage": "C:\\Users\\NamaAnda\\IntranetDrop\\storage"
}
```

Prioritas: **variabel lingkungan > `config.json` > default.**

| Variabel | Default | Fungsi |
|----------|---------|--------|
| `PORT` | `8080` | Port web |
| `HOST` | `0.0.0.0` | Interface listen (semua interface LAN) |
| `STORAGE` | `./storage` | Folder penyimpanan |

Contoh:

```bash
PORT=9000 STORAGE=/data/drop node server.js
```

---

## Cara kerja (teknis)

- **Upload chunk:** klien memecah file jadi potongan 4 MB dan mengirim banyak chunk **paralel** lewat `PUT /api/upload/chunk`. Server menulis tiap chunk pada **offset byte** yang tepat di satu file `*.intranetpart`.
- **Resume:** server menyimpan manifest (`*.intranetpart.json`) berisi chunk yang sudah diterima. Saat upload dimulai ulang untuk file sama, server mengembalikan daftar chunk yang ada sehingga klien hanya mengirim sisanya.
- **Finalisasi:** setelah semua chunk lengkap, file `*.intranetpart` di-rename ke nama final dan manifest dihapus.
- File sementara (`*.intranetpart`, `*.intranetpart.json`) otomatis disembunyikan dari daftar dan dibersihkan saat selesai/batal.
- Tidak ada limit body & timeout dimatikan agar transfer besar/lama aman.

### Ringkasan API

| Endpoint | Fungsi |
|----------|--------|
| `GET /api/info` / `GET /api/settings` | Info & pengaturan |
| `POST /api/settings` | Ubah port/folder |
| `GET /api/list?path=` | Daftar isi folder |
| `POST /api/mkdir` · `POST /api/delete` | Buat / hapus |
| `POST /api/upload/begin` | Mulai sesi chunk (dapat daftar chunk untuk resume) |
| `PUT /api/upload/chunk?id=&index=` | Kirim satu chunk |
| `POST /api/upload/finish` · `POST /api/upload/abort` | Selesaikan / batalkan |
| `GET /api/download?path=` | Unduh file |

---

## Pemecahan masalah

<details>
<summary><b>Tidak bisa dibuka di browser</b></summary>

- Jalankan `start.bat` dan biarkan jendela terbuka; cek dengan `check-server.bat`.
- Buka URL dengan **port yang benar** (lihat `config.json` / startup log) — bukan asal 8080.
- `start.bat` membuka browser otomatis ke port yang benar.
</details>

<details>
<summary><b>Perangkat lain tidak bisa connect</b></summary>

1. Pakai **IP server**, bukan `127.0.0.1`.
2. Jalankan `allow-firewall.bat` sebagai Administrator (ulangi setelah ganti port).
3. (Opsional) `set-network-private.bat` agar WiFi menjadi Private.
4. Pastikan satu jaringan; matikan **AP/client isolation** di router.
</details>

<details>
<summary><b>Resume upload yang putus</b></summary>

- File gagal → klik **Lanjutkan**; hanya sisa chunk yang diulang.
- Jika halaman di-reload, progress tetap di server — **pilih file yang sama lagi**, otomatis lanjut.
- **✕ / Batalkan** membuang progress (file part dihapus).
</details>

<details>
<summary><b>Upload terasa lambat</b></summary>

- Naikkan **Koneksi/file** ke 16–32. Untuk WiFi lemah, 4–8 kadang lebih stabil.
</details>

<details>
<summary><b><code>node</code> tidak dikenali</b></summary>

Install Node.js, lalu buka terminal baru / restart.
</details>

---

## Struktur proyek

```
intranet-drop/
├── server.js               # Server HTTP (Node.js, zero-deps)
├── read-port.js            # Baca port dari config (dipakai launcher)
├── package.json            # Metadata & script (start, check)
├── config.json             # Port & folder (otomatis; di-gitignore)
├── config.example.json     # Contoh konfigurasi
├── start.bat               # Launcher Windows (+ auto-buka browser)
├── restart.bat             # Start ulang bersih (Windows)
├── check-server.bat        # Cek server hidup (Windows)
├── allow-firewall.bat      # Buka port di Windows Firewall (Admin)
├── set-network-private.bat # Ubah WiFi ke Private (Admin, opsional)
├── start.sh                # Launcher Linux/macOS
├── LICENSE                 # MIT
├── .gitignore
├── .github/workflows/ci.yml
├── storage/                # Folder default file upload (isi di-gitignore)
└── public/
    ├── index.html          # Halaman upload/download + antrian + chunk
    ├── index-of.html       # Index of / (daftar file)
    └── admin.html          # Control panel
```

---

## Keamanan

Intranet Drop **passwordless**: siapa pun di jaringan yang sama dapat mengunggah, mengunduh, menghapus, dan mengubah pengaturan.

- ✅ Cocok: rumah, kantor kecil, lab, WiFi tepercaya.
- ❌ Hindari: internet publik, port-forwarding tanpa proteksi, jaringan tamu.

Untuk akses publik, gunakan VPN + reverse proxy + HTTPS + autentikasi (di luar cakupan proyek ini).

---

## Lisensi

[MIT](LICENSE) © 2026 **Andreas Hagi** — [instagram.com/hagiandreas](https://instagram.com/hagiandreas)

Idea and script by Andreas Hagi.
