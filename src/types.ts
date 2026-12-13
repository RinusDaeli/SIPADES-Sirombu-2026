export type UserRole = 'super_admin' | 'admin_kecamatan' | 'admin_desa' | 'inspektorat';

export interface User {
  id: string;
  email: string;
  password: string;
  name: string;
  role: UserRole;
  desaId?: string;
  desaName?: string;
  nip?: string;
  phone?: string;
  fotoPetugas?: string;
  createdAt: string;
}

export interface Desa {
  id: string;
  name: string;
  code: string;
  kepalaDesa: string;
  nipKepalaDesa?: string;
  alamatDesa?: string;
  emailDesa?: string;
  nomorHp?: string;
  kodePos?: string;
  kaurAset?: string;
  sekdes?: string;
  sekretarisDesa?: string;
  kontak?: string;
}

export type KlasAset =
  | 'Tanah'
  | 'Peralatan, Mesin, dan Alat Berat'
  | 'Kendaraan'
  | 'Gedung dan Bangunan'
  | 'Jalan'
  | 'Jembatan'
  | 'Irigasi/Embung/Air Sungai/Drainase'
  | 'Jaringan/Instalasi'
  | 'Aset Tetap Lainnya'
  | 'Konstruksi dalam Pengerjaan';

export type SumberDana = 'DDS' | 'ADD' | 'PBH' | 'DLL';

export type KondisiAset = 'Baik' | 'Rusak Ringan' | 'Rusak Sedang' | 'Rusak Berat';

export interface BuktiKepemilikan {
  jenis: string; // e.g. HGB, Sertifikat Hak Pakai, BPKB, IMB/PBG, Kwitansi/BAST, dll.
  nomor: string;
  tanggal: string;
}

export type StatusAset = 'aktif' | 'mutasi_diajukan' | 'terhapus_diajukan' | 'terhapus';

export interface RiwayatPerubahanStatusAset {
  id: string;
  tanggalPerubahan: string;
  kondisiSebelumnya: KondisiAset;
  kondisiBaru: KondisiAset;
  nomorKeputusanKades: string; // Wajib: Nomor Keputusan Kepala Desa
  fotoKeputusanMusdes: string; // Wajib: Foto Keputusan Rapat Musyawarah Desa tentang perubahan aset desa
  fotoTerkiniAset?: string; // Wajib: Foto terkini kondisi fisik aset desa
  catatan?: string;
  diubahOleh: string;
}

export interface Aset {
  id: string;
  desaId: string;
  desaName: string;
  klasifikasi: KlasAset;
  namaAset: string;
  kodeAset: string;
  nomorRegister?: string; // 4-digit sequence register according to Permendagri No. 20/2018 (e.g. 0001)
  bukti: BuktiKepemilikan;
  tahunPerolehan: number;
  nilaiPerolehan: number;
  kondisi: KondisiAset;
  sumberDana: SumberDana;
  volume?: string; // e.g. Luas 2200 m2, 1 Unit, 800m
  lokasi?: string;
  merk?: string; // Merk barang/aset (e.g. Honda, Epson, Asus)
  tipe?: string; // Tipe/Model (e.g. Vario 125, L3110)
  nomorSeri?: string; // Nomor Seri / Pabrik / Rangka / Mesin
  keterangan: string;
  fotoAset?: string[]; // Foto fisik aset
  fotoBast?: string; // Foto BAST Aset kepada pengguna / Berita Acara Serah Terima
  riwayatPerubahanStatus?: RiwayatPerubahanStatusAset[]; // Riwayat perubahan kondisi/status setelah aset disahkan
  status: StatusAset;
  statusVerifikasi?: 'sudah_diverifikasi' | 'sedang_diproses' | 'belum_diverifikasi' | 'perlu_perbaikan';
  diverifikasiOleh?: string;
  tanggalVerifikasi?: string;
  catatanVerifikasi?: string;
  nomorSKVerifikasi?: string;
  createdAt: string;
  updatedAt: string;
}

export type TipeVerifikasi = 'mutasi' | 'penghapusan';
export type StatusVerifikasi = 'menunggu_verifikasi' | 'disetujui' | 'ditolak';

export interface PermohonanVerifikasi {
  id: string;
  asetId: string;
  desaId: string;
  desaName: string;
  tipe: TipeVerifikasi;
  asetSnapshot: Aset;
  tanggalPengajuan: string;
  alasan: string;
  nomorSuratDesa: string;
  dokumenPendukung: string; // e.g. Berita Acara Musyawarah Desa No. ...
  tujuanMutasi?: string; // e.g. Hibah ke BUMDes / Pemkab Nias Barat
  status: StatusVerifikasi;
  tanggalDiproses?: string;
  diverifikasiOleh?: string;
  catatanKecamatan?: string;
  nomorSKKecamatan?: string;
}

export interface PengesahanLaporan {
  id: string;
  desaId: string;
  desaName: string;
  tahun: number;
  status: 'draft' | 'diajukan' | 'disetujui' | 'perlu_perbaikan';
  catatanKecamatan?: string;
  diajukanPada?: string;
  disetujuiPada?: string;
  disetujuiOleh?: string;
}

export interface KecamatanProfile {
  namaKecamatan: string;
  kabupaten: string;
  namaCamat: string;
  pangkatCamat: string;
  nipCamat: string;
  jabatanCamat?: string;
  alamatKantor: string;
  kodePos: string;
  emailKantor: string;
  teleponKantor: string;
  tempatSurat: string;
}

export interface SystemAnnouncement {
  id: string;
  title: string;
  message: string;
  senderName: string;
  createdAt: string;
  priority: 'normal' | 'urgent' | 'warning';
  active: boolean;
  targetAudience?: string; // 'all' | 'desa_all' | 'kecamatan' | desaId
}

