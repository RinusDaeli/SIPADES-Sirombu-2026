import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { Aset, KlasAset, KondisiAset, SumberDana } from '../types';
import {
  KLASIFIKASI_LIST,
  formatRupiah,
  formatNumber,
  formatTanggalIndonesia,
  formatTanggalWaktuIndonesia,
  generateAutoKodeAset,
  generateSequentialKodeAset,
  distributeTotalPrice,
  ensureUniqueRegisterOnUpdate,
  findDuplicateRegisters,
} from '../utils/reportGenerator';
import { BarcodeModal } from './BarcodeModal';
import { AsetDetailModal } from './AsetDetailModal';
import { SyncDevicesModal } from './SyncDevicesModal';
import { BackupRestoreModal } from './BackupRestoreModal';
import { FirestoreQuotaModal } from './FirestoreQuotaModal';
import { CPanelMigrationModal } from './CPanelMigrationModal';
import { AnnouncementReaderModal } from './AnnouncementReaderModal';
import { ClearDesaAsetsModal } from './ClearDesaAsetsModal';
import { IndonesianDatePicker } from './IndonesianDatePicker';
import { syncManager } from '../utils/cloudSyncService';
import { fileToCompressedDataUrl } from '../utils/imageCompressor';
import {
  getAsetVerificationStatus,
  AsetVerificationBadge,
  isAsetLockedByVerification,
} from '../utils/verificationHelper';
import { getPhotoUrl, handlePhotoError } from '../utils/photoUrl';
import {
  Plus,
  Search,
  Filter,
  Edit2,
  Trash2,
  ArrowRightLeft,
  FileMinus,
  CheckCircle,
  AlertCircle,
  Clock,
  Layers,
  FileText,
  X,
  Building,
  HelpCircle,
  Download,
  Boxes,
  Camera,
  Eye,
  QrCode,
  FileCheck2,
  RefreshCw,
  Sparkles,
  Hash,
  Info,
  ChevronDown,
  ChevronUp,
  Tag,
  Calendar,
  Database,
  Bell,
  Loader2,
  ShieldCheck,
  Server,
  RotateCcw,
  Lock,
  Unlock,
  SlidersHorizontal,
} from 'lucide-react';

export const AsetManagementView: React.FC = () => {
  const {
    asets,
    verifikasiList,
    pengesahanList,
    desas,
    currentUser,
    setActiveTab,
    addAset,
    addAsetBatch,
    updateAset,
    ubahStatusAsetDisahkan,
    deleteAset,
    ajukanMutasi,
    ajukanPenghapusan,
    selectedYear,
    isServerConnected,
    isSyncing,
    pendingSyncCount,
    refreshServerData,
    firestoreQuotaStatus,
    visibleAnnouncements,
    unreadAnnouncementCount,
    verifikasiAset,
    verifikasiSemuaAsetPending,
    batalkanVerifikasiAset,
    pendingVerificationCount,
    pendingAsetVerificationCount,
    perbaikiSemuaNomorRegister,
  } = useApp();

  const [showSyncModal, setShowSyncModal] = useState(false);
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [showQuotaModal, setShowQuotaModal] = useState(false);
  const [showCPanelModal, setShowCPanelModal] = useState(false);
  const [showAnnounceModal, setShowAnnounceModal] = useState(false);
  const [showClearDesaModal, setShowClearDesaModal] = useState(false);
  const [clearDesaTargetId, setClearDesaTargetId] = useState<string | undefined>(undefined);
  const [peerCount, setPeerCount] = useState<number>(() => syncManager.getConnectedCount());

  useEffect(() => {
    return syncManager.onPeerCountChange((count) => {
      setPeerCount(count);
    });
  }, []);

  const isDesaUser = currentUser?.role === 'admin_desa';
  const isInspektorat = currentUser?.role === 'inspektorat';
  const isAdminOrSuper = currentUser?.role === 'super_admin' || currentUser?.role === 'admin_kecamatan';
  const defaultDesaId = isDesaUser ? currentUser.desaId || 'desa-21' : 'all';

  // Filters
  const [filterDesa, setFilterDesa] = useState<string>(defaultDesaId);
  const [filterKlasifikasi, setFilterKlasifikasi] = useState<string>('all');
  const [filterSumberDana, setFilterSumberDana] = useState<string>('all');
  const [filterKondisi, setFilterKondisi] = useState<string>('all');
  const [filterTahun, setFilterTahun] = useState<number | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modals state
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [showEditModal, setShowEditModal] = useState<boolean>(false);
  const [showMutasiModal, setShowMutasiModal] = useState<boolean>(false);
  const [showHapusModal, setShowHapusModal] = useState<boolean>(false);
  const [selectedAset, setSelectedAset] = useState<Aset | null>(null);

  // Detail & Barcode Modals
  const [detailAset, setDetailAset] = useState<Aset | null>(null);
  const [showDetailModal, setShowDetailModal] = useState<boolean>(false);
  const [barcodeAset, setBarcodeAset] = useState<Aset | null>(null);
  const [showBarcodeModal, setShowBarcodeModal] = useState<boolean>(false);

  // Batalkan Pengesahan & Hapus Langsung Modals
  const [batalModalAset, setBatalModalAset] = useState<Aset | null>(null);
  const [isSubmittingBatal, setIsSubmittingBatal] = useState<boolean>(false);
  const [deleteDirectTarget, setDeleteDirectTarget] = useState<{ id: string; name: string } | null>(null);
  const [confirmUnlockInEdit, setConfirmUnlockInEdit] = useState<boolean>(false);
  const [isUnlockingInEdit, setIsUnlockingInEdit] = useState<boolean>(false);

  const liveSelectedAset = useMemo(() => {
    if (!selectedAset) return null;
    return asets.find((a) => a.id === selectedAset.id) || selectedAset;
  }, [selectedAset, asets]);

  const isEditingLockedAsset = useMemo(() => {
    if (!liveSelectedAset) return false;
    return isAsetLockedByVerification(liveSelectedAset, verifikasiList, pengesahanList);
  }, [liveSelectedAset, verifikasiList, pengesahanList]);

  // Form states
  const [formData, setFormData] = useState({
    desaId: isDesaUser ? currentUser.desaId || 'desa-21' : 'desa-21',
    klasifikasi: 'Tanah' as KlasAset,
    namaAset: '',
    kodeAset: '',
    buktiJenis: 'Kwitansi / BAST',
    buktiNomor: '',
    buktiTanggal: formatTanggalIndonesia(new Date()),
    tahunPerolehan: new Date().getFullYear(),
    nilaiPerolehan: 0,
    kondisi: 'Baik' as KondisiAset,
    sumberDana: 'DDS' as SumberDana,
    volume: '',
    lokasi: '',
    merk: '',
    tipe: '',
    nomorSeri: '',
    keterangan: '',
    fotoAset: ['', '', '', '', ''] as string[],
    fotoBast: '' as string,
  });
  const [photoError, setPhotoError] = useState<string>('');

  // Multi-unit purchase and auto sequential registration state
  const [jumlahUnit, setJumlahUnit] = useState<number>(1);
  const [tipeHarga, setTipeHarga] = useState<'satuan' | 'total'>('satuan');
  const [showPreviewRegister, setShowPreviewRegister] = useState<boolean>(true);
  const [isRepairingRegisters, setIsRepairingRegisters] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const duplicateRegisterGroups = useMemo(() => findDuplicateRegisters(asets), [asets]);

  // Accordion state for admin grouped villages (collapsed by default)
  const [expandedAdminDesas, setExpandedAdminDesas] = useState<Record<string, boolean>>({});

  const toggleAdminDesa = (desaId: string) => {
    setExpandedAdminDesas((prev) => ({
      ...prev,
      [desaId]: !prev[desaId],
    }));
  };

  const expandAllAdminDesas = () => {
    const allExp: Record<string, boolean> = {};
    desas.forEach((d) => {
      allExp[d.id] = true;
    });
    setExpandedAdminDesas(allExp);
  };

  const collapseAllAdminDesas = () => {
    setExpandedAdminDesas({});
  };

  const openedDesasCount = useMemo(
    () => Object.values(expandedAdminDesas).filter(Boolean).length,
    [expandedAdminDesas]
  );

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 6000);
  };

  // Compute real-time sequential codes for the current selection and quantity (terkunci anti-duplikat)
  const sequentialCodes = useMemo(() => {
    const count = Math.max(1, jumlahUnit);
    const year = Number(formData.tahunPerolehan) || new Date().getFullYear();
    return generateSequentialKodeAset(
      formData.desaId,
      formData.klasifikasi,
      count,
      asets,
      desas,
      undefined,
      year
    );
  }, [formData.desaId, formData.klasifikasi, formData.tahunPerolehan, jumlahUnit, asets, desas]);

  const autoKodeAwal = sequentialCodes[0]?.kodeAset || '';
  const autoKodeAkhir = sequentialCodes[sequentialCodes.length - 1]?.kodeAset || '';

  // Value calculation for multi-unit
  const inputNilai = Number(formData.nilaiPerolehan) || 0;
  const priceDistribution = useMemo(() => {
    const safeCount = Math.max(1, jumlahUnit);
    if (safeCount <= 1 || tipeHarga === 'satuan') {
      const unitVal = Math.max(0, Math.round(inputNilai));
      return {
        prices: Array.from({ length: safeCount }, () => unitVal),
        basePrice: unitVal,
        adjustedPrice: unitVal,
        baseCount: safeCount,
        adjustedCount: 0,
        remainder: 0,
        totalRounded: unitVal * safeCount,
      };
    }
    return distributeTotalPrice(inputNilai, safeCount);
  }, [inputNilai, jumlahUnit, tipeHarga]);

  const hargaPerUnit = priceDistribution.basePrice;
  const hargaTotal = priceDistribution.totalRounded;

  // Photo handlers with HD loading state
  const [uploadingSlot, setUploadingSlot] = useState<number | null>(null);
  const [uploadingBast, setUploadingBast] = useState<boolean>(false);

  const handlePhotoUpload = async (index: number, file: File) => {
    try {
      setUploadingSlot(index);
      const compressed = await fileToCompressedDataUrl(file);
      setFormData((prev) => {
        const updated = [...prev.fotoAset];
        updated[index] = compressed;
        return { ...prev, fotoAset: updated };
      });
      setPhotoError('');
    } catch (err) {
      console.error(err);
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleRemovePhoto = (index: number) => {
    setFormData((prev) => {
      const updated = [...prev.fotoAset];
      updated[index] = '';
      return { ...prev, fotoAset: updated };
    });
  };

  const handleBastUpload = async (file: File) => {
    try {
      setUploadingBast(true);
      const compressed = await fileToCompressedDataUrl(file);
      setFormData((prev) => ({ ...prev, fotoBast: compressed }));
    } catch (err) {
      console.error(err);
    } finally {
      setUploadingBast(false);
    }
  };

  const handleRemoveBast = () => {
    setFormData((prev) => ({ ...prev, fotoBast: '' }));
  };

  const handleOpenDetail = (item: Aset) => {
    setDetailAset(item);
    setShowDetailModal(true);
  };

  const handleOpenBarcode = (item: Aset) => {
    setBarcodeAset(item);
    setShowBarcodeModal(true);
  };

  // Mutasi / Penghapusan form states
  const [mutasiForm, setMutasiForm] = useState({
    alasan: '',
    nomorSuratDesa: '',
    dokumenPendukung: '',
    tujuanMutasi: '',
  });

  const [hapusForm, setHapusForm] = useState({
    alasan: '',
    nomorSuratDesa: '',
    dokumenPendukung: '',
  });

  // Perubahan Status Aset Setelah Disahkan (Wajib No. Kep. Kades + Foto Keputusan Rapat Musdes + Foto Terkini Aset)
  const [statusChangeTarget, setStatusChangeTarget] = useState<Aset | null>(null);
  const [statusChangeForm, setStatusChangeForm] = useState<{
    kondisiBaru: KondisiAset;
    nomorKeputusanKades: string;
    fotoKeputusanMusdes: string;
    fotoTerkiniAset: string;
    catatan: string;
  }>({
    kondisiBaru: 'Rusak Ringan',
    nomorKeputusanKades: '',
    fotoKeputusanMusdes: '',
    fotoTerkiniAset: '',
    catatan: '',
  });
  const [uploadingMusdesFoto, setUploadingMusdesFoto] = useState(false);
  const [uploadingTerkiniFoto, setUploadingTerkiniFoto] = useState(false);
  const [statusChangeError, setStatusChangeError] = useState('');
  const [isSubmittingStatusChange, setIsSubmittingStatusChange] = useState(false);

  const handleOpenStatusChange = (item: Aset) => {
    if (isInspektorat) return;
    if (!isAsetLockedByVerification(item, verifikasiList, pengesahanList)) {
      showToast('Fitur Perubahan Status Khusus Aset yang Sudah Disahkan. Untuk aset belum disahkan, gunakan tombol Edit Data.');
      return;
    }
    const defaultNext: KondisiAset = item.kondisi === 'Baik' ? 'Rusak Ringan' : item.kondisi === 'Rusak Ringan' ? 'Rusak Sedang' : 'Baik';
    setStatusChangeTarget(item);
    setStatusChangeForm({
      kondisiBaru: defaultNext,
      nomorKeputusanKades: '',
      fotoKeputusanMusdes: '',
      fotoTerkiniAset: '',
      catatan: '',
    });
    setStatusChangeError('');
  };

  const handleMusdesFotoUpload = async (file: File) => {
    try {
      setUploadingMusdesFoto(true);
      setStatusChangeError('');
      const compressed = await fileToCompressedDataUrl(file);
      setStatusChangeForm((prev) => ({ ...prev, fotoKeputusanMusdes: compressed }));
    } catch (err) {
      console.error(err);
      setStatusChangeError('Gagal memproses file foto Musdes. Silakan pilih file gambar JPG/PNG yang valid.');
    } finally {
      setUploadingMusdesFoto(false);
    }
  };

  const handleTerkiniFotoUpload = async (file: File) => {
    try {
      setUploadingTerkiniFoto(true);
      setStatusChangeError('');
      const compressed = await fileToCompressedDataUrl(file);
      setStatusChangeForm((prev) => ({ ...prev, fotoTerkiniAset: compressed }));
    } catch (err) {
      console.error(err);
      setStatusChangeError('Gagal memproses file foto terkini aset. Silakan pilih file gambar JPG/PNG yang valid.');
    } finally {
      setUploadingTerkiniFoto(false);
    }
  };

  const handleSaveStatusChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isInspektorat || !statusChangeTarget) return;

    const nomor = statusChangeForm.nomorKeputusanKades.trim();
    const foto = statusChangeForm.fotoKeputusanMusdes.trim();
    const fotoTerkini = statusChangeForm.fotoTerkiniAset.trim();
    if (statusChangeForm.kondisiBaru === statusChangeTarget.kondisi) {
      setStatusChangeError(`Kondisi aset saat ini sudah "${statusChangeTarget.kondisi}". Pilih kondisi baru yang berbeda.`);
      return;
    }
    if (!nomor) {
      setStatusChangeError('Wajib mengisi Nomor Keputusan Kepala Desa.');
      return;
    }
    if (!foto) {
      setStatusChangeError('Wajib mengunggah Foto Keputusan Rapat Musyawarah Desa tentang perubahan aset desa.');
      return;
    }
    if (!fotoTerkini) {
      setStatusChangeError('Wajib mengunggah Foto Terkini Aset sebagai bukti kondisi fisik aset terbaru.');
      return;
    }

    setIsSubmittingStatusChange(true);
    setStatusChangeError('');
    try {
      const res = await ubahStatusAsetDisahkan(statusChangeTarget.id, {
        kondisiBaru: statusChangeForm.kondisiBaru,
        nomorKeputusanKades: nomor,
        fotoKeputusanMusdes: foto,
        fotoTerkiniAset: fotoTerkini,
        catatan: statusChangeForm.catatan,
      });
      if (!res.success) {
        setStatusChangeError(res.message);
        return;
      }
      setStatusChangeTarget(null);
      showToast(res.message);
    } finally {
      setIsSubmittingStatusChange(false);
    }
  };

  // Filtered dataset
  const filteredList = useMemo(() => {
    return asets.filter((item) => {
      const matchDesa = isDesaUser
        ? item.desaId === currentUser.desaId
        : filterDesa === 'all'
        ? true
        : item.desaId === filterDesa;

      const matchKlas =
        filterKlasifikasi === 'all'
          ? true
          : (item.klasifikasi || '').replace(/^[I|V|X]+\.\s*/, '') === filterKlasifikasi;
      const matchDana = filterSumberDana === 'all' ? true : item.sumberDana === filterSumberDana;
      const matchKondisi = filterKondisi === 'all' ? true : item.kondisi === filterKondisi;
      const matchTahun = filterTahun === 'all' ? true : item.tahunPerolehan === filterTahun;

      const query = searchQuery.toLowerCase().trim();
      const matchSearch =
        !query ||
        item.namaAset.toLowerCase().includes(query) ||
        item.kodeAset.toLowerCase().includes(query) ||
        item.desaName.toLowerCase().includes(query) ||
        (item.bukti?.nomor && item.bukti.nomor.toLowerCase().includes(query)) ||
        (item.merk && item.merk.toLowerCase().includes(query)) ||
        (item.tipe && item.tipe.toLowerCase().includes(query)) ||
        (item.nomorSeri && item.nomorSeri.toLowerCase().includes(query)) ||
        (item.keterangan && item.keterangan.toLowerCase().includes(query));

      return matchDesa && matchKlas && matchDana && matchKondisi && matchTahun && matchSearch;
    });
  }, [asets, isDesaUser, currentUser, filterDesa, filterKlasifikasi, filterSumberDana, filterKondisi, filterTahun, searchQuery]);

  // PENGELOMPOKKAN SESUAI PERMINTAAN USER:
  // 1. Akun Desa: Kelompokkan data aset sesuai tahun baru (descending) kemudian sesuai nomor registrasi aset
  const groupedDesaAsets = useMemo(() => {
    if (!isDesaUser) return [];
    const yearsMap = new Map<number, Aset[]>();
    filteredList.forEach((item) => {
      const yr = item.tahunPerolehan || 0;
      if (!yearsMap.has(yr)) yearsMap.set(yr, []);
      yearsMap.get(yr)!.push(item);
    });

    const sortedYears = Array.from(yearsMap.keys()).sort((a, b) => b - a);

    return sortedYears.map((yr) => {
      const rawItems = yearsMap.get(yr)!;
      const sortedItems = [...rawItems].sort((a, b) => {
        const regA = parseInt(a.nomorRegister || '0', 10) || 0;
        const regB = parseInt(b.nomorRegister || '0', 10) || 0;
        if (regA !== regB) return regA - regB;
        return (a.kodeAset || '').localeCompare(b.kodeAset || '');
      });
      const totalNilai = sortedItems.reduce((sum, it) => sum + (it.nilaiPerolehan || 0), 0);
      return {
        year: yr,
        items: sortedItems,
        totalNilai,
      };
    });
  }, [filteredList, isDesaUser]);

  // 2. Akun Admin / Super Admin: Kelompokkan data aset per desa, sesuai tahun kemudian sesuai nomor registrasi aset
  const groupedAdminAsets = useMemo(() => {
    if (isDesaUser) return [];
    const desaMap = new Map<string, Aset[]>();
    filteredList.forEach((item) => {
      const dId = item.desaId || 'unknown';
      if (!desaMap.has(dId)) desaMap.set(dId, []);
      desaMap.get(dId)!.push(item);
    });

    const sortedDesaIds = Array.from(desaMap.keys()).sort((a, b) => {
      const desaA = desas.find((d) => d.id === a);
      const desaB = desas.find((d) => d.id === b);
      return (desaA?.name || a).localeCompare(desaB?.name || b);
    });

    return sortedDesaIds.map((dId) => {
      const dItems = desaMap.get(dId)!;
      const desaObj = desas.find((d) => d.id === dId);

      const yearMap = new Map<number, Aset[]>();
      dItems.forEach((item) => {
        const yr = item.tahunPerolehan || 0;
        if (!yearMap.has(yr)) yearMap.set(yr, []);
        yearMap.get(yr)!.push(item);
      });

      const sortedYears = Array.from(yearMap.keys()).sort((a, b) => b - a);

      const yearGroups = sortedYears.map((yr) => {
        const rawItems = yearMap.get(yr)!;
        const sortedItems = [...rawItems].sort((a, b) => {
          const regA = parseInt(a.nomorRegister || '0', 10) || 0;
          const regB = parseInt(b.nomorRegister || '0', 10) || 0;
          if (regA !== regB) return regA - regB;
          return (a.kodeAset || '').localeCompare(b.kodeAset || '');
        });
        const totalNilai = sortedItems.reduce((sum, it) => sum + (it.nilaiPerolehan || 0), 0);
        return {
          year: yr,
          items: sortedItems,
          totalNilai,
        };
      });

      const totalNilai = dItems.reduce((sum, it) => sum + (it.nilaiPerolehan || 0), 0);

      return {
        desaId: dId,
        desaName: desaObj?.name || dItems[0]?.desaName || 'DESA',
        desaCode: desaObj?.code || '',
        yearGroups,
        totalNilai,
        totalItems: dItems.length,
      };
    });
  }, [filteredList, isDesaUser, desas]);

  // Open add modal
  const handleOpenAdd = () => {
    if (isInspektorat) return;
    setPhotoError('');
    setJumlahUnit(1);
    setTipeHarga('satuan');
    setShowPreviewRegister(true);

    const targetDesaId = isDesaUser ? currentUser.desaId || 'desa-21' : desas[0]?.id || 'desa-01';
    const targetKlas: KlasAset = 'Peralatan, Mesin, dan Alat Berat';
    const currentYear = new Date().getFullYear();
    const initialCodes = generateSequentialKodeAset(targetDesaId, targetKlas, 1, asets, desas, undefined, currentYear);
    const autoKode = initialCodes[0]?.kodeAset || '';

    setFormData({
      desaId: targetDesaId,
      klasifikasi: targetKlas,
      namaAset: '',
      kodeAset: autoKode,
      buktiJenis: 'Kwitansi / BAST',
      buktiNomor: '',
      buktiTanggal: formatTanggalIndonesia(new Date()),
      tahunPerolehan: currentYear,
      nilaiPerolehan: 0,
      kondisi: 'Baik',
      sumberDana: 'DDS',
      volume: '1 Unit',
      lokasi: '',
      merk: '',
      tipe: '',
      nomorSeri: '',
      keterangan: '',
      fotoAset: ['', '', '', '', ''],
      fotoBast: '',
    });
    setShowAddModal(true);
  };

  // Open edit modal
  const handleOpenEdit = (item: Aset) => {
    if (isInspektorat) return;
    setSelectedAset(item);
    setPhotoError('');
    setConfirmUnlockInEdit(false);
    const existingPhotos = item.fotoAset ? [...item.fotoAset] : [];
    while (existingPhotos.length < 5) {
      existingPhotos.push('');
    }
    setFormData({
      desaId: item.desaId,
      klasifikasi: item.klasifikasi,
      namaAset: item.namaAset,
      kodeAset: item.kodeAset,
      buktiJenis: item.bukti?.jenis || 'Kwitansi / BAST',
      buktiNomor: item.bukti?.nomor || '',
      buktiTanggal: item.bukti?.tanggal || '',
      tahunPerolehan: item.tahunPerolehan,
      nilaiPerolehan: item.nilaiPerolehan,
      kondisi: item.kondisi,
      sumberDana: item.sumberDana,
      volume: item.volume || '',
      lokasi: item.lokasi || '',
      merk: item.merk || '',
      tipe: item.tipe || '',
      nomorSeri: item.nomorSeri || '',
      keterangan: item.keterangan || '',
      fotoAset: existingPhotos.slice(0, 5),
      fotoBast: item.fotoBast || '',
    });
    setShowEditModal(true);
  };

  // Handle submit add
  const handleSaveAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isInspektorat) return;
    const validPhotos = formData.fotoAset.filter((p) => p && p.trim().length > 0);
    if (validPhotos.length === 0) {
      setPhotoError('Wajib mengunggah minimal 1 Foto Fisik Aset!');
      return;
    }

    if (!formData.merk || !formData.merk.trim()) {
      showToast('Merk barang wajib diisi!');
      return;
    }
    if (!formData.tipe || !formData.tipe.trim()) {
      showToast('Type / Model barang wajib diisi!');
      return;
    }
    if (!formData.nomorSeri || !formData.nomorSeri.trim()) {
      showToast('Nomor Seri / Pabrik / Rangka wajib diisi!');
      return;
    }

    const desa = desas.find((d) => d && d.id === formData.desaId);
    let count = Math.max(1, jumlahUnit);
    // Jika aset yang diisi lebih dari 1 (melalui stepper atau kolom volume), langsung gandakan otomatis
    if (count === 1 && formData.volume) {
      const volNumMatch = formData.volume.trim().match(/^(\d+)/);
      if (volNumMatch) {
        const parsed = parseInt(volNumMatch[1], 10);
        if (parsed > 1 && parsed <= 500) {
          count = parsed;
        }
      }
    }

    const targetYear = Number(formData.tahunPerolehan) || new Date().getFullYear();

    // Compute fresh sequential codes for all units (terkunci otomatis & anti-duplikat)
    const freshCodes = generateSequentialKodeAset(
      formData.desaId,
      formData.klasifikasi,
      count,
      asets,
      desas,
      undefined,
      targetYear
    );

    if (count === 1) {
      const singleCode = freshCodes[0];
      const addRes = await addAset({
        desaId: formData.desaId,
        desaName: desa?.name || 'DESA',
        klasifikasi: formData.klasifikasi,
        namaAset: formData.namaAset,
        kodeAset: singleCode.kodeAset,
        nomorRegister: singleCode.nomorRegister,
        bukti: {
          jenis: formData.buktiJenis,
          nomor: formData.buktiNomor,
          tanggal: formData.buktiTanggal,
        },
        tahunPerolehan: Number(formData.tahunPerolehan),
        nilaiPerolehan: Number(formData.nilaiPerolehan),
        kondisi: formData.kondisi,
        sumberDana: formData.sumberDana,
        volume: formData.volume || '1 Unit',
        lokasi: formData.lokasi,
        merk: formData.merk?.trim() || undefined,
        tipe: formData.tipe?.trim() || undefined,
        nomorSeri: formData.nomorSeri?.trim() || undefined,
        keterangan: formData.keterangan,
        fotoAset: validPhotos,
        fotoBast: formData.fotoBast || undefined,
      });
      if (addRes && !addRes.cpanelSynced) {
        showToast(`⚠️ Aset ${formData.namaAset} tersimpan di perangkat ini, namun belum tersinkron ke server cPanel (periksa jaringan lalu klik Sinkronkan).`);
      } else {
        showToast(`Berhasil menambahkan 1 unit aset: ${formData.namaAset} (${singleCode.kodeAset} • No. Reg: ${singleCode.nomorRegister})`);
      }
    } else {
      // Multiple units purchase: ciptakan data barang yang sama persis, cuma kode asetnya yang berbeda (otomatis)
      // Jika total dibagi jumlah unit menghasilkan koma, selisihnya ditambahkan (+Rp 1) pada unit-unit terakhir
      const batchPriceDist =
        tipeHarga === 'total'
          ? distributeTotalPrice(inputNilai, count)
          : null;

      const batchItems = freshCodes.map((codeInfo, idx) => {
        const itemPrice = batchPriceDist
          ? batchPriceDist.prices[idx]
          : Math.max(0, Math.round(inputNilai));

        return {
          desaId: formData.desaId,
          desaName: desa?.name || 'DESA',
          klasifikasi: formData.klasifikasi,
          namaAset: formData.namaAset, // Data barang sama persis
          kodeAset: codeInfo.kodeAset, // Cuma kode aset yang berbeda (otomatis)
          nomorRegister: codeInfo.nomorRegister, // Nomor urut register berurutan
          bukti: {
            jenis: formData.buktiJenis,
            nomor: formData.buktiNomor,
            tanggal: formData.buktiTanggal,
          },
          tahunPerolehan: Number(formData.tahunPerolehan),
          nilaiPerolehan: itemPrice,
          kondisi: formData.kondisi,
          sumberDana: formData.sumberDana,
          volume: formData.volume || '1 Unit',
          lokasi: formData.lokasi,
          merk: formData.merk?.trim() || undefined,
          tipe: formData.tipe?.trim() || undefined,
          nomorSeri: formData.nomorSeri?.trim() || undefined,
          keterangan: formData.keterangan,
          fotoAset: validPhotos,
          fotoBast: formData.fotoBast || undefined,
        };
      });

      const batchRes = await addAsetBatch(batchItems);
      const priceSummaryToast =
        batchPriceDist && batchPriceDist.remainder > 0
          ? ` (${batchPriceDist.baseCount} unit @ ${formatRupiah(batchPriceDist.basePrice)} & ${batchPriceDist.adjustedCount} unit terakhir @ ${formatRupiah(batchPriceDist.adjustedPrice)})`
          : '';
      if (batchRes && !batchRes.cpanelSynced) {
        showToast(
          `⚠️ ${count} unit "${formData.namaAset}" tersimpan di perangkat ini, namun belum seluruhnya tersinkron ke server cPanel. Pastikan internet stabil lalu klik tombol Sinkronkan.`
        );
      } else {
        showToast(
          `Berhasil mendaftarkan ${count} unit barang "${formData.namaAset}"${priceSummaryToast} dengan kode aset urut otomatis: ${freshCodes[0].kodeAset} s/d ${freshCodes[count - 1].kodeAset}`
        );
      }
    }

    // Auto expand accordion desa dan reset filter agar aset yang baru diinput langsung terlihat jelas di layar
    setExpandedAdminDesas((prev) => ({ ...prev, [formData.desaId]: true }));
    setFilterDesa('all');
    setFilterTahun('all');
    setSearchQuery('');

    setShowAddModal(false);
  };

  // Handle submit edit
  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isInspektorat) return;
    const targetAset = liveSelectedAset || selectedAset;
    if (!targetAset) return;

    const validPhotos = formData.fotoAset.filter((p) => p && p.trim().length > 0);

    // Jika aset sudah diverifikasi/disahkan -> KUNCI data pokok, hanya izinkan simpan perubahan foto aset & BAST
    if (isAsetLockedByVerification(targetAset, verifikasiList, pengesahanList)) {
      if (validPhotos.length === 0) {
        setPhotoError('Wajib mempertahankan minimal 1 Foto Fisik Aset!');
        return;
      }
      const res = updateAset(targetAset.id, {
        fotoAset: validPhotos,
        fotoBast: formData.fotoBast || '',
      });
      if (!res.success) {
        showToast(res.message || 'Gagal memperbarui foto aset.');
        return;
      }
      showToast(`Foto aset "${targetAset.namaAset}" berhasil diperbarui (data pokok tetap terkunci & sah).`);
      setShowEditModal(false);
      return;
    }

    if (!formData.merk || !formData.merk.trim()) {
      showToast('Merk barang wajib diisi!');
      return;
    }
    if (!formData.tipe || !formData.tipe.trim()) {
      showToast('Type / Model barang wajib diisi!');
      return;
    }
    if (!formData.nomorSeri || !formData.nomorSeri.trim()) {
      showToast('Nomor Seri / Pabrik / Rangka wajib diisi!');
      return;
    }

    const desa = desas.find((d) => d.id === formData.desaId);
    const rawVal = String(formData.nilaiPerolehan ?? '0').replace(/[^0-9]/g, '');
    const nilaiClean = parseInt(rawVal, 10) || 0;
    const tahunClean = Number(formData.tahunPerolehan) || new Date().getFullYear();
    const lockedEdit = ensureUniqueRegisterOnUpdate(
      {
        ...targetAset,
        desaId: formData.desaId,
        klasifikasi: formData.klasifikasi,
        tahunPerolehan: tahunClean,
        kodeAset: formData.kodeAset,
        nomorRegister: targetAset.tahunPerolehan === tahunClean && targetAset.desaId === formData.desaId
          ? targetAset.nomorRegister
          : undefined,
      },
      asets,
      desas
    );

    const res = updateAset(targetAset.id, {
      desaId: formData.desaId,
      desaName: desa?.name || targetAset.desaName,
      klasifikasi: formData.klasifikasi,
      namaAset: formData.namaAset,
      kodeAset: lockedEdit.kodeAset,
      nomorRegister: lockedEdit.nomorRegister,
      bukti: {
        jenis: formData.buktiJenis,
        nomor: formData.buktiNomor,
        tanggal: formData.buktiTanggal,
      },
      tahunPerolehan: tahunClean,
      nilaiPerolehan: nilaiClean,
      kondisi: formData.kondisi,
      sumberDana: formData.sumberDana,
      volume: formData.volume,
      lokasi: formData.lokasi,
      merk: formData.merk?.trim() || undefined,
      tipe: formData.tipe?.trim() || undefined,
      nomorSeri: formData.nomorSeri?.trim() || undefined,
      keterangan: formData.keterangan,
      fotoAset: validPhotos,
      fotoBast: formData.fotoBast || '',
    });
    if (!res.success) {
      showToast(res.message || 'Gagal memperbarui data aset.');
      return;
    }
    showToast(`Data aset berhasil diperbarui (${lockedEdit.kodeAset} • No. Reg: ${lockedEdit.nomorRegister})!`);
    setShowEditModal(false);
  };

  // Handle open Mutasi Modal
  const handleOpenMutasi = (item: Aset) => {
    if (isInspektorat) return;
    setSelectedAset(item);
    const cleanDesa = (item.desaName || '').replace('DESA ', '') || 'DESA';
    setMutasiForm({
      alasan: '',
      nomorSuratDesa: `141/${Math.floor(Math.random() * 900 + 100)}/DS-${cleanDesa}/2024`,
      dokumenPendukung: 'Berita Acara Musyawarah Desa & SK Pemindahtanganan',
      tujuanMutasi: 'BUMDes / Pemerintah Kabupaten Nias Barat',
    });
    setShowMutasiModal(true);
  };

  // Submit Mutasi
  const handleSaveMutasi = (e: React.FormEvent) => {
    e.preventDefault();
    if (isInspektorat || !selectedAset) return;
    ajukanMutasi(
      selectedAset.id,
      mutasiForm.alasan,
      mutasiForm.nomorSuratDesa,
      mutasiForm.dokumenPendukung,
      mutasiForm.tujuanMutasi
    );
    setShowMutasiModal(false);
  };

  // Handle open Penghapusan Modal
  const handleOpenHapus = (item: Aset) => {
    if (isInspektorat) return;
    setSelectedAset(item);
    const cleanDesa = (item.desaName || '').replace('DESA ', '') || 'DESA';
    setHapusForm({
      alasan: item.kondisi === 'Rusak Berat' ? 'Aset mengalami kerusakan berat dan biaya perbaikan melebihi nilai ekonomis.' : '',
      nomorSuratDesa: `141/${Math.floor(Math.random() * 900 + 100)}/DS-${cleanDesa}/2024`,
      dokumenPendukung: 'Berita Acara Musyawarah Desa Tentang Penghapusan Aset',
    });
    setShowHapusModal(true);
  };

  // Submit Penghapusan
  const handleSaveHapus = (e: React.FormEvent) => {
    e.preventDefault();
    if (isInspektorat || !selectedAset) return;
    ajukanPenghapusan(
      selectedAset.id,
      hapusForm.alasan,
      hapusForm.nomorSuratDesa,
      hapusForm.dokumenPendukung
    );
    setShowHapusModal(false);
  };

  // Handle delete directly (Modal driven - No window.confirm)
  const handleDeleteDirect = (id: string, name: string) => {
    if (isInspektorat) return;
    const target = asets.find((a) => a.id === id);
    if (target && isAsetLockedByVerification(target, verifikasiList, pengesahanList)) {
      showToast(
        'Aset terkunci karena sudah diverifikasi/disahkan! Admin harus membatalkan pengesahan (ubah status) terlebih dahulu sebelum dapat menghapus aset ini.'
      );
      return;
    }
    setDeleteDirectTarget({ id, name });
  };

  const handleConfirmDeleteDirect = () => {
    if (isInspektorat || !deleteDirectTarget) return;
    const res = deleteAset(deleteDirectTarget.id);
    if (!res.success) {
      setToastMessage(res.message || 'Gagal menghapus aset');
    } else {
      setToastMessage(`Aset "${deleteDirectTarget.name}" berhasil dihapus.`);
    }
    setDeleteDirectTarget(null);
  };

  // Handle batalkan pengesahan (Single - Super Admin)
  const handleOpenBatalSah = (aset: Aset) => {
    if (!isAdminOrSuper) return;
    setBatalModalAset(aset);
  };

  const handleConfirmBatalSah = async () => {
    if (!batalModalAset) return;
    setIsSubmittingBatal(true);
    try {
      const res = await batalkanVerifikasiAset(batalModalAset.id);
      if (res.success) {
        setToastMessage(`Pengesahan untuk aset "${batalModalAset.namaAset}" berhasil dibatalkan.`);
        setBatalModalAset(null);
      } else {
        setToastMessage(res.message);
      }
    } finally {
      setIsSubmittingBatal(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="bg-emerald-950/90 border border-emerald-500/50 rounded-2xl p-4 shadow-xl flex items-center justify-between gap-3 text-emerald-200 text-xs animate-in fade-in duration-200">
          <div className="flex items-center gap-2.5">
            <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="font-semibold">{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-emerald-400 hover:text-white p-1 rounded-lg hover:bg-emerald-900/50 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header & Actions */}
      <div className="bg-[#0E1526] border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
              Modul Inventarisasi
            </span>
            {isInspektorat && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-950/80 text-cyan-300 border border-cyan-500/40">
                <Eye className="w-3 h-3" />
                Mode Inspektorat / Pemantau (Hanya Lihat)
              </span>
            )}
            <span className="text-xs text-slate-400">
              Kecamatan Sirombu • Nias Barat
            </span>
          </div>
          <h2 className="text-xl font-black text-white tracking-tight">
            {isDesaUser ? `Inventaris Aset ${currentUser.desaName}` : 'Data Seluruh Aset Desa se-Kecamatan'}
          </h2>
          <p className="text-xs text-slate-400">
            {isInspektorat
              ? 'Pantau seluruh rincian, foto, dan status verifikasi aset tetap 25 desa (akses hanya lihat — tidak dapat menginput, mengedit, menghapus, atau mengesahkan aset).'
              : 'Pencatatan rincian aset tetap desa menurut bukti kepemilikan, perolehan, kondisi, dan sumber dana.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-between md:justify-end">
          {/* Panel Status Sinkronisasi Real-Time Multi-Perangkat (Hanya untuk Admin / Super Admin) */}
          {isAdminOrSuper && (
            <button
              type="button"
              onClick={() => setShowSyncModal(true)}
              className="p-2 sm:px-3 sm:py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-emerald-500/40 hover:border-emerald-400 flex items-center justify-between gap-3 shadow-md transition-all cursor-pointer text-left group"
              title="Klik untuk melihat status sinkronisasi antar perangkat & kode transfer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${pendingSyncCount > 0 ? 'bg-amber-400 animate-ping' : peerCount > 0 || isServerConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                <div className="flex flex-col min-w-0">
                  <span className="font-bold text-white text-[11px] leading-tight truncate group-hover:text-emerald-300 transition-colors">
                    {pendingSyncCount > 0
                      ? `${pendingSyncCount} Aset Menunggu Sinkron`
                      : peerCount > 0
                      ? `Terhubung (${peerCount} Online)`
                      : isServerConnected
                      ? 'Terhubung Antar Laptop'
                      : 'Mode Offline / Terputus'}
                  </span>
                  <span className="text-[10px] text-emerald-400/90 truncate font-mono">
                    {isSyncing ? 'Menyinkronkan data...' : 'Sinkronisasi cPanel Aktif'}
                  </span>
                </div>
              </div>
              <div
                onClick={async (e) => {
                  e.stopPropagation();
                  const res = await refreshServerData(true);
                  if (res?.message) showToast(res.message);
                }}
                className="p-1 rounded-lg bg-emerald-950/80 hover:bg-emerald-800 text-emerald-300 hover:text-white transition-colors cursor-pointer shrink-0"
                title="Sinkronkan data sekarang"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              </div>
            </button>
          )}

          {/* Panel Backup & Restore Data (Dipindahkan ke bilah atas DATA ASET) */}
          {isAdminOrSuper && (
            <button
              type="button"
              onClick={() => setShowBackupModal(true)}
              className="p-2 sm:px-3 sm:py-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-emerald-500/40 hover:border-emerald-400 text-emerald-300 hover:text-white text-xs font-bold flex items-center gap-2 shadow-md transition-all cursor-pointer shrink-0"
              title="Backup & Restore data aset (JSON / Cloud)"
            >
              <Database className="w-4 h-4 text-emerald-400" />
              <span className="hidden sm:inline">Backup & Restore</span>
            </button>
          )}

          {/* Tombol Pintas Menu Verifikasi Aset (Khusus Admin / Super Admin) */}
          {isAdminOrSuper && (
            <button
              type="button"
              onClick={() => setActiveTab('verifikasi_aset')}
              className="p-2 sm:px-3 sm:py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/50 hover:border-amber-400 text-amber-300 hover:text-white text-xs font-bold flex items-center gap-2 shadow-md transition-all cursor-pointer shrink-0"
              title="Buka Menu Verifikasi Aset Masuk yang Diinput Desa"
            >
              <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="hidden sm:inline">Verifikasi Aset</span>
              {pendingAsetVerificationCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-slate-950 font-black text-[10px]">
                  {pendingAsetVerificationCount}
                </span>
              )}
            </button>
          )}

          {/* Tombol Lonceng Pesan Berkedip (Isi pesan tersembunyi sampai diklik) */}
          {visibleAnnouncements.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAnnounceModal(true)}
              className={`p-2 sm:px-3 sm:py-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 shadow-md transition-all cursor-pointer shrink-0 ${
                unreadAnnouncementCount > 0
                  ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-500/60 text-amber-300 shadow-amber-500/20'
                  : 'bg-slate-900/90 hover:bg-slate-800 border-slate-700 text-slate-300'
              }`}
              title="Klik gambar lonceng untuk membuka pesan pengumuman"
            >
              <div className="relative">
                <Bell className={`w-4 h-4 ${unreadAnnouncementCount > 0 ? 'text-amber-400 animate-bounce' : 'text-slate-400'}`} />
                {unreadAnnouncementCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-4 w-4 bg-red-600 text-[9px] font-black text-white items-center justify-center">
                      {unreadAnnouncementCount}
                    </span>
                  </span>
                )}
              </div>
              <span className="hidden sm:inline">
                {unreadAnnouncementCount > 0 ? `${unreadAnnouncementCount} Pesan Baru` : 'Pemberitahuan'}
              </span>
            </button>
          )}

          {/* Tombol Hosting cPanel (Bebas Batasan Kuota) */}
          {currentUser?.role === 'super_admin' && (
            <button
              type="button"
              onClick={() => setShowCPanelModal(true)}
              className="p-2 sm:px-3 sm:py-2.5 rounded-xl border border-indigo-500/50 bg-gradient-to-r from-blue-950/80 to-indigo-950/80 hover:from-blue-900 hover:to-indigo-900 text-xs font-bold flex items-center gap-2 shadow-md transition-all cursor-pointer shrink-0 text-indigo-200 hover:text-white"
              title="Status Server Hosting cPanel Sirombu (Bebas Batasan Kuota / Unlimited Storage)"
            >
              <Server className="w-4 h-4 text-indigo-400 shrink-0" />
              <span className="hidden sm:inline">Hosting cPanel</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold">
                Bebas Kuota
              </span>
            </button>
          )}

          {/* Tombol Kosongkan Aset 1 Desa (Khusus Super Admin) */}
          {currentUser?.role === 'super_admin' && (
            <button
              type="button"
              onClick={() => {
                setClearDesaTargetId(filterDesa !== 'all' ? filterDesa : undefined);
                setShowClearDesaModal(true);
              }}
              className="p-2 sm:px-3 sm:py-2.5 rounded-xl border border-red-500/50 bg-red-950/70 hover:bg-red-900/80 text-xs font-bold flex items-center gap-2 shadow-md transition-all cursor-pointer shrink-0 text-red-200 hover:text-white"
              title="Khusus Super Admin: Hapus dan kosongkan seluruh data aset dalam 1 desa sekaligus"
            >
              <Trash2 className="w-4 h-4 text-red-400 shrink-0" />
              <span className="hidden sm:inline">Kosongkan Aset Desa</span>
            </button>
          )}

          {!isInspektorat && (
            <button
              onClick={handleOpenAdd}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-xs flex items-center gap-2 shadow-lg shadow-amber-500/20 transition-all cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Aset Baru</span>
            </button>
          )}
        </div>
      </div>

      {/* Pemberitahuan Verifikasi Aset Masuk untuk Akun Admin / Super Admin */}
      {isAdminOrSuper && pendingVerificationCount > 0 && (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-amber-950/90 via-slate-900 to-emerald-950/80 border-2 border-amber-500/60 p-4 sm:p-5 shadow-2xl shadow-amber-950/50">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0 shadow-inner">
                <FileCheck2 className="w-6 h-6 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500 text-slate-950">
                    Pemberitahuan Admin
                  </span>
                  <span className="text-xs text-amber-300 font-semibold flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                    {pendingVerificationCount} Aset Baru Memerlukan Verifikasi
                  </span>
                </div>
                <h3 className="text-sm sm:text-base font-extrabold text-white mt-1">
                  Antrean Verifikasi Aset Baru dari Pemerintah Desa
                </h3>
                <p className="text-xs text-slate-300 mt-0.5 max-w-2xl leading-relaxed">
                  Data aset baru diinput berstatus <strong className="text-amber-300 font-bold">&quot;Sedang Diproses&quot;</strong>. Klik tombol verifikasi pada baris tabel atau sahkan seluruh aset sekaligus.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={async () => {
                const res = await verifikasiSemuaAsetPending();
                if (res.success) {
                  showToast(`Berhasil memverifikasi & mengesahkan ${res.count} aset desa.`);
                }
              }}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-emerald-950/60 cursor-pointer shrink-0 transition-all"
            >
              <CheckCircle className="w-4 h-4" />
              <span>Verifikasi Semua ({pendingVerificationCount})</span>
            </button>
          </div>
        </div>
      )}

      {/* Peringatan Otomatis Jika Terdeteksi Nomor Register Ganda */}
      {isAdminOrSuper && duplicateRegisterGroups.length > 0 && (
        <div className="rounded-2xl bg-red-950/60 border-2 border-red-500/60 p-4 sm:p-5 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/20 border border-red-500/40 flex items-center justify-center text-red-400 shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-white">
                Terdeteksi {duplicateRegisterGroups.length} Nomor Register Aset Ganda / Kosong
              </h3>
              <p className="text-xs text-red-200/90 mt-0.5">
                Klik tombol di sebelah kanan untuk menormalkan seluruh nomor register aset sekaligus dan menyimpannya ke database cPanel.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isRepairingRegisters}
            onClick={async () => {
              setIsRepairingRegisters(true);
              try {
                const res = await perbaikiSemuaNomorRegister();
                showToast(res.message);
              } finally {
                setIsRepairingRegisters(false);
              }
            }}
            className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white font-bold text-xs flex items-center gap-2 shadow-lg cursor-pointer shrink-0 transition-all"
          >
            <Lock className="w-4 h-4" />
            <span>{isRepairingRegisters ? 'Memperbaiki...' : 'Perbaiki & Kunci No. Register'}</span>
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-[#0E1526] border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* Search box */}
          <div className="relative sm:col-span-2 lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Cari nama aset, kode, bukti, lokasi..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700/80 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          {/* Desa Filter (if not locked to desa) */}
          {!isDesaUser ? (
            <div>
              <select
                value={filterDesa}
                onChange={(e) => setFilterDesa(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-400 cursor-pointer"
              >
                <option value="all">Semua Desa (25 Desa)</option>
                {desas.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="px-3 py-2 rounded-xl bg-slate-900/60 border border-slate-800 text-xs font-semibold text-emerald-400 flex items-center gap-1.5 truncate">
              <Building className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{desas.find((d) => d.id === currentUser?.desaId)?.name || 'Desa'}</span>
            </div>
          )}

          {/* Tahun Anggaran Filter */}
          <div>
            <select
              value={filterTahun}
              onChange={(e) => setFilterTahun(e.target.value === 'all' ? 'all' : Number(e.target.value))}
              className="w-full bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-400 cursor-pointer font-medium"
            >
              <option value="all">Semua Tahun Anggaran</option>
              <option value={2026}>Tahun Anggaran 2026</option>
              <option value={2025}>Tahun Anggaran 2025</option>
              <option value={2024}>Tahun Anggaran 2024</option>
              <option value={2023}>Tahun Anggaran 2023</option>
              <option value={2022}>Tahun Anggaran 2022</option>
              <option value={2021}>Tahun Anggaran 2021</option>
              <option value={2020}>Tahun Anggaran 2020</option>
            </select>
          </div>

          {/* Klasifikasi Filter */}
          <div>
            <select
              value={filterKlasifikasi}
              onChange={(e) => setFilterKlasifikasi(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-400 cursor-pointer"
            >
              <option value="all">Semua Klasifikasi</option>
              {KLASIFIKASI_LIST.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>

          {/* Sumber Dana Filter */}
          <div>
            <select
              value={filterSumberDana}
              onChange={(e) => setFilterSumberDana(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-400 cursor-pointer"
            >
              <option value="all">Semua Sumber Dana</option>
              <option value="DDS">Dana Desa (DDS)</option>
              <option value="ADD">Alokasi Dana Desa (ADD)</option>
              <option value="PBH">Bagi Hasil (PBH)</option>
              <option value="DLL">Pendapatan Lain-lain (DLL)</option>
            </select>
          </div>
        </div>

        {/* Second row tags */}
        <div className="flex flex-wrap items-center justify-between text-xs text-slate-400 pt-2 border-t border-slate-800 gap-2">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Tahun:</span>
              {(['all', 2026, 2025, 2024, 2023] as const).map((yr) => (
                <button
                  key={yr}
                  onClick={() => setFilterTahun(yr)}
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-medium transition-colors ${
                    filterTahun === yr
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {yr === 'all' ? 'Semua Tahun' : yr}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-slate-400">Kondisi:</span>
              {['all', 'Baik', 'Rusak Ringan', 'Rusak Sedang', 'Rusak Berat'].map((k) => (
                <button
                  key={k}
                  onClick={() => setFilterKondisi(k)}
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-medium transition-colors ${
                    filterKondisi === k
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {k === 'all' ? 'Semua' : k}
                </button>
              ))}
            </div>
          </div>

          <div className="font-semibold text-slate-300">
            Menampilkan <span className="text-amber-400 font-bold">{filteredList.length}</span> item aset
          </div>
        </div>
      </div>

      {/* Accordion Toolbar untuk Tampilan Banyak Desa */}
      {!isDesaUser && filterDesa === 'all' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl bg-slate-900/90 border border-slate-800 text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            <span className="p-1 rounded-lg bg-blue-500/20 text-blue-400">
              <Layers className="w-4 h-4" />
            </span>
            <span className="leading-relaxed">
              Daftar aset 25 desa disembunyikan secara default. Klik nama desa untuk memunculkan semua data asetnya.
              <span className="ml-2 px-2 py-0.5 rounded-full bg-slate-800 text-amber-300 font-mono text-[10px] font-bold border border-slate-700">
                {openedDesasCount} dari {desas.length} desa terbuka
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={expandAllAdminDesas}
              className="px-3 py-1.5 rounded-lg bg-blue-600/30 hover:bg-blue-600/50 text-blue-300 hover:text-white font-semibold text-xs border border-blue-500/40 flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Bentangkan dan munculkan semua data aset dari seluruh 25 desa"
            >
              <ChevronDown className="w-3.5 h-3.5" />
              Bentangkan Semua Desa
            </button>
            <button
              type="button"
              onClick={collapseAllAdminDesas}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-semibold text-xs border border-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Sembunyikan dan ciutkan semua desa (kembali ke default)"
            >
              <ChevronUp className="w-3.5 h-3.5" />
              Ciutkan Semua (Default)
            </button>
          </div>
        </div>
      )}

      {/* Assets Table */}
      <div className="bg-[#0E1526] border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-900/90 text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-800">
              <tr>
                <th className="py-2.5 px-2 text-center w-8">No</th>
                <th className="py-2.5 px-3 min-w-[200px] max-w-[260px]">Objek Aset Tetap</th>
                <th className="py-2.5 px-2 min-w-[120px] max-w-[150px]">Bukti Kepemilikan</th>
                <th className="py-2.5 px-2 min-w-[125px] max-w-[150px]">Kode & Register</th>
                <th className="py-2.5 px-2 min-w-[135px]">Nilai & Spesifikasi</th>
                <th className="py-2.5 px-2 text-center min-w-[110px]">Status</th>
                <th className="py-2.5 px-3 text-center sticky right-0 bg-slate-900 z-20 border-l border-slate-800 shadow-[-6px_0_12px_rgba(0,0,0,0.6)] min-w-[150px]">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-slate-500">
                    <Boxes className="w-10 h-10 mx-auto mb-2 text-slate-600 opacity-60" />
                    <p className="font-semibold text-slate-400">Belum ada data aset tercatat.</p>
                    {!isInspektorat && (
                      <p className="text-[11px] text-slate-500 mt-1">
                        Klik tombol <strong className="text-amber-400">&quot;Tambah Aset Baru&quot;</strong> di atas untuk mengentri data aset secara manual.
                      </p>
                    )}
                  </td>
                </tr>
              ) : isDesaUser ? (
                // MODE AKUN DESA: Kelompokkan data aset sesuai tahun baru (descending) kemudian sesuai nomor registrasi aset
                groupedDesaAsets.map((yearGroup) => (
                  <React.Fragment key={`desa-year-${yearGroup.year}`}>
                    {/* Header Grup Tahun Anggaran */}
                    <tr className="bg-gradient-to-r from-amber-500/20 via-slate-900 to-slate-950 border-t-2 border-b border-amber-500/40">
                      <td colSpan={7} className="py-2 px-3 font-bold text-amber-300">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-3.5 h-3.5 text-amber-400" />
                            <span className="text-xs uppercase tracking-wide">
                              TAHUN ANGGARAN {yearGroup.year}
                            </span>
                            <span className="text-[10px] px-2 py-0.2 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                              {yearGroup.items.length} Unit Aset
                            </span>
                          </div>
                          <div className="font-mono text-xs text-emerald-400">
                            Subtotal Tahun {yearGroup.year}: {formatRupiah(yearGroup.totalNilai)}
                          </div>
                        </div>
                      </td>
                    </tr>

                    {/* Daftar Aset dalam Tahun ini terurut berdasarkan Nomor Registrasi */}
                    {yearGroup.items.map((item, idx) => {
                      const isMutasiDiajukan = item.status === 'mutasi_diajukan';
                      const isHapusDiajukan = item.status === 'terhapus_diajukan';
                      const isTerhapus = item.status === 'terhapus';
                      const isVerifiedLocked = isAsetLockedByVerification(item, verifikasiList, pengesahanList);

                      return (
                        <tr
                          key={item.id}
                          className={`hover:bg-slate-800/40 transition-colors ${
                            isTerhapus ? 'opacity-50 line-through bg-slate-950/40' : ''
                          }`}
                        >
                          <td className="py-2 px-2 text-center text-slate-400 font-mono text-[11px] w-8">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3 min-w-[200px] max-w-[260px]">
                            <div className="flex items-start gap-2">
                              {/* Photo Thumbnail / Badge */}
                              <button
                                type="button"
                                onClick={() => handleOpenDetail(item)}
                                className="shrink-0 w-8 h-8 rounded-md overflow-hidden border border-slate-700 bg-slate-900 flex items-center justify-center relative group hover:border-amber-400 transition-all cursor-pointer shadow-sm"
                                title="Klik untuk Lihat Foto & Detail Aset"
                              >
                                {item.fotoAset && item.fotoAset.length > 0 && item.fotoAset[0] ? (
                                  <>
                                    <img
                                      src={getPhotoUrl(item.fotoAset[0])}
                                      alt=""
                                      loading="lazy"
                                      decoding="async"
                                      onError={handlePhotoError}
                                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                    />
                                    {item.fotoAset.length > 1 && (
                                      <span className="absolute bottom-0 right-0 bg-black/85 text-[7px] font-bold text-amber-300 px-0.5 rounded-tl">
                                        +{item.fotoAset.length - 1}
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  <Camera className="w-3.5 h-3.5 text-slate-500 group-hover:text-amber-400" />
                                )}
                              </button>

                              <div className="min-w-0 flex-1">
                                <span className="text-[9px] font-semibold text-amber-400 block truncate">
                                  {item.klasifikasi}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleOpenDetail(item)}
                                  className="font-bold text-white text-xs leading-snug text-left hover:text-amber-300 transition-colors block cursor-pointer truncate max-w-[220px]"
                                  title={item.namaAset}
                                >
                                  {item.namaAset}
                                </button>
                                <div className="text-[10px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                                  {item.volume && <span>Vol: {item.volume}</span>}
                                  {item.lokasi && <span className="truncate max-w-[110px]" title={item.lokasi}>• {item.lokasi}</span>}
                                </div>
                                {(item.merk || item.tipe || item.nomorSeri) && (
                                  <div className="text-[9px] text-emerald-300 font-mono flex items-center gap-1 flex-wrap mt-0.5">
                                    {item.merk && <span className="bg-emerald-950/70 border border-emerald-500/30 px-1 rounded">Merk: {item.merk}</span>}
                                    {item.tipe && <span className="bg-emerald-950/70 border border-emerald-500/30 px-1 rounded">Type: {item.tipe}</span>}
                                    {item.nomorSeri && <span className="bg-slate-900 border border-slate-700 px-1 rounded text-slate-300">SN: {item.nomorSeri}</span>}
                                  </div>
                                )}
                                {item.keterangan && (
                                  <div
                                    className="mt-0.5 text-[9px] text-amber-200/90 bg-amber-950/30 border border-amber-500/20 rounded px-1 py-0.2 truncate max-w-[220px]"
                                    title={item.keterangan}
                                  >
                                    <span className="font-bold text-amber-400">Ket:</span> {item.keterangan}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-2 px-2 max-w-[140px]">
                            <div className="font-semibold text-slate-200 text-[10px] truncate" title={item.bukti?.jenis || '-'}>
                              {item.bukti?.jenis || '-'}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono truncate" title={`No: ${item.bukti?.nomor || '-'}`}>
                              No: {item.bukti?.nomor || '-'}
                            </div>
                            <div className="text-[9px] text-slate-500">
                              Tgl: {item.bukti?.tanggal || '-'}
                            </div>
                          </td>
                          <td className="py-2 px-2 font-mono text-[11px] min-w-[125px]">
                            <div className="font-bold text-emerald-400 tracking-tight text-[11px]">
                              {item.kodeAset}
                            </div>
                            {item.nomorRegister && (
                              <div className="text-[10px] text-amber-300 font-mono flex items-center gap-1 mt-0.5">
                                <span className="text-slate-500 text-[9px] font-sans">Reg:</span>
                                <span className="px-1 py-0.2 rounded bg-amber-500/10 border border-amber-500/30 font-bold">
                                  {item.nomorRegister}
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-2 min-w-[135px]">
                            <div className="font-mono font-bold text-emerald-400 text-xs">
                              {formatRupiah(item.nilaiPerolehan)}
                            </div>
                            <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5 flex-wrap">
                              <span className="font-semibold text-slate-300">TA {item.tahunPerolehan}</span>
                              <span>•</span>
                              <span className="text-amber-300 font-mono font-bold">{item.sumberDana}</span>
                              <span>•</span>
                              <span
                                className={`px-1 rounded text-[9px] font-bold border ${
                                  item.kondisi === 'Baik'
                                    ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300'
                                    : item.kondisi === 'Rusak Ringan'
                                    ? 'bg-amber-950/80 border-amber-500/40 text-amber-300'
                                    : item.kondisi === 'Rusak Sedang'
                                    ? 'bg-orange-950/80 border-orange-500/40 text-orange-300'
                                    : 'bg-red-950/80 border-red-500/40 text-red-300'
                                }`}
                              >
                                {item.kondisi}
                              </span>
                              {item.riwayatPerubahanStatus && item.riwayatPerubahanStatus.length > 0 && (
                                <span
                                  className="px-1 rounded text-[8px] font-bold bg-orange-950/70 border border-orange-500/40 text-orange-300"
                                  title={`Perubahan status (${item.riwayatPerubahanStatus.length}x) — Kep. Kades No. ${item.riwayatPerubahanStatus[0].nomorKeputusanKades}`}
                                >
                                  Kep. Kades
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-2 text-center min-w-[130px]">
                            {isTerhapus ? (
                              <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[10px] font-bold">
                                Terhapus
                              </span>
                            ) : (
                              <div className="flex flex-col items-center gap-0.5">
                                <AsetVerificationBadge
                                  statusInfo={getAsetVerificationStatus(item, verifikasiList, pengesahanList)}
                                  size="sm"
                                />
                                {isVerifiedLocked && (
                                  <span
                                    className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-amber-300/90"
                                    title="Data pokok & hapus terkunci karena sudah disahkan (hanya foto bisa diganti)"
                                  >
                                    <Lock className="w-2.5 h-2.5 text-amber-400" />
                                    Terkunci
                                  </span>
                                )}
                              </div>
                            )}
                            <div className="mt-1 space-y-0.5 text-[9px] font-mono leading-tight text-slate-400">
                              <div title={`Waktu Entri: ${formatTanggalWaktuIndonesia(item.createdAt)}`}>
                                <span className="text-slate-500">Entri:</span>{' '}
                                <span className="text-slate-300">{formatTanggalWaktuIndonesia(item.createdAt, true)}</span>
                              </div>
                              {item.updatedAt && (
                                <div title={`Terakhir Update: ${formatTanggalWaktuIndonesia(item.updatedAt)}`}>
                                  <span className="text-slate-500">Upd:</span>{' '}
                                  <span className="text-cyan-300">{formatTanggalWaktuIndonesia(item.updatedAt, true)}</span>
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-2 text-center sticky right-0 bg-[#0E1526] z-10 border-l border-slate-800 shadow-[-6px_0_12px_rgba(0,0,0,0.6)] min-w-[150px]">
                            <div className="flex items-center justify-center gap-1">
                              {isAdminOrSuper && !isTerhapus && getAsetVerificationStatus(item, verifikasiList, pengesahanList).status === 'sedang_diproses' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await verifikasiAset(item.id, `Diverifikasi oleh ${currentUser?.name || 'Admin'}`);
                                    if (res.success) {
                                      showToast(`Aset "${item.namaAset}" berhasil diverifikasi & disahkan.`);
                                    }
                                  }}
                                  className="p-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition-all shadow-md cursor-pointer"
                                  title="Verifikasi & Sahkan Aset Ini Sekarang (Wewenang Admin/Super Admin)"
                                >
                                  <CheckCircle className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {/* Cetak Barcode button */}
                              <button
                                onClick={() => handleOpenBarcode(item)}
                                className="p-1 rounded-md bg-amber-500/20 hover:bg-amber-400 border border-amber-500/40 text-amber-300 hover:text-slate-950 transition-colors cursor-pointer"
                                title="Cetak Barcode & Label Inventaris Aset"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                              </button>

                              {/* Lihat Foto & Detail button */}
                              <button
                                onClick={() => handleOpenDetail(item)}
                                className="p-1 rounded-md bg-emerald-950/60 hover:bg-emerald-600 border border-emerald-500/30 text-emerald-300 hover:text-white transition-colors cursor-pointer"
                                title="Lihat Foto Fisik & BAST Aset"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>

                              {!isTerhapus && !isInspektorat && (
                                <>
                                  {/* Edit / Ganti Foto button */}
                                  <button
                                    onClick={() => handleOpenEdit(item)}
                                    disabled={isMutasiDiajukan || isHapusDiajukan}
                                    className={`p-1 rounded-md disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer ${
                                      isVerifiedLocked
                                        ? 'bg-cyan-950/70 hover:bg-cyan-800 border border-cyan-500/40 text-cyan-300 hover:text-white'
                                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white'
                                    }`}
                                    title={
                                      isVerifiedLocked
                                        ? 'Ganti / Tambah Foto Aset (Data pokok terkunci karena sudah diverifikasi/disahkan)'
                                        : 'Edit Data Aset'
                                    }
                                  >
                                    {isVerifiedLocked ? (
                                      <Camera className="w-3.5 h-3.5" />
                                    ) : (
                                      <Edit2 className="w-3.5 h-3.5" />
                                    )}
                                  </button>

                                  {/* Perubahan Status Aset Setelah Disahkan (Wajib No. Kep. Kades & Foto Rapat Musdes) */}
                                  {isVerifiedLocked && (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenStatusChange(item)}
                                      disabled={isMutasiDiajukan || isHapusDiajukan}
                                      className="p-1 rounded-md bg-orange-950/70 hover:bg-orange-800 border border-orange-500/40 text-orange-300 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                      title="Perubahan Status / Kondisi Aset Disahkan (Wajib No. Kep. Kades, Foto Rapat Musdes & Foto Terkini Aset)"
                                    >
                                      <SlidersHorizontal className="w-3.5 h-3.5" />
                                    </button>
                                  )}

                                  {/* Mutasi button */}
                                  <button
                                    onClick={() => handleOpenMutasi(item)}
                                    disabled={isMutasiDiajukan || isHapusDiajukan}
                                    className="p-1 rounded-md bg-blue-950/60 hover:bg-blue-900 border border-blue-500/30 text-blue-300 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                                    title="Ajukan Mutasi Aset ke Kecamatan"
                                  >
                                    <ArrowRightLeft className="w-3.5 h-3.5" />
                                  </button>

                                  {/* Penghapusan button */}
                                  <button
                                    onClick={() => handleOpenHapus(item)}
                                    disabled={isMutasiDiajukan || isHapusDiajukan}
                                    className="p-1 rounded-md bg-amber-950/60 hover:bg-amber-900 border border-amber-500/30 text-amber-300 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                                    title="Ajukan Penghapusan Aset ke Kecamatan"
                                  >
                                    <FileMinus className="w-3.5 h-3.5" />
                                  </button>

                                  {/* Direct delete (terkunci jika sudah diverifikasi/disahkan) */}
                                  <button
                                    onClick={() => handleDeleteDirect(item.id, item.namaAset)}
                                    disabled={isMutasiDiajukan || isHapusDiajukan || isVerifiedLocked}
                                    className="p-1 rounded-md bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                                    title={
                                      isVerifiedLocked
                                        ? 'Terkunci: Aset sudah diverifikasi/disahkan. Admin harus membatalkan pengesahan terlebih dahulu untuk menghapus aset ini.'
                                        : 'Hapus Data Aset Langsung'
                                    }
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))
              ) : (
                // MODE AKUN ADMIN / SUPER ADMIN: Kelompokkan data aset per desa, sesuai tahun kemudian sesuai nomor registrasi aset
                groupedAdminAsets.map((desaGroup, dIdx) => {
                  const isExpanded =
                    filterDesa !== 'all'
                      ? expandedAdminDesas[desaGroup.desaId] !== false
                      : Boolean(expandedAdminDesas[desaGroup.desaId]);

                  return (
                    <React.Fragment key={`admin-desa-${desaGroup.desaId}`}>
                      {/* Level 1: Header Grup Desa */}
                      <tr
                        onClick={() => toggleAdminDesa(desaGroup.desaId)}
                        className="bg-gradient-to-r from-blue-950 via-slate-900 to-slate-950 border-t-2 border-b border-blue-600/80 cursor-pointer hover:from-blue-900/90 hover:via-slate-800 hover:to-slate-900 transition-all select-none group"
                        title={`Klik untuk ${isExpanded ? 'menyembunyikan' : 'memunculkan semua'} data aset Desa ${desaGroup.desaName}`}
                      >
                        <td colSpan={7} className="py-2.5 px-3">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-2">
                              <span className="w-5 h-5 rounded-md bg-blue-500/20 border border-blue-400/40 text-blue-300 flex items-center justify-center font-bold text-[10px]">
                                {dIdx + 1}
                              </span>
                              <span className="p-0.5 rounded bg-blue-500/20 text-blue-300 group-hover:bg-blue-500/40 group-hover:text-white transition-colors">
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </span>
                              <Building className="w-3.5 h-3.5 text-blue-400" />
                              <span className="text-xs font-black text-white uppercase tracking-wide group-hover:text-amber-300 transition-colors">
                                DESA {desaGroup.desaName.toUpperCase().replace(/^DESA\s+/i, '')}
                              </span>
                              <span className="text-[10px] text-blue-300 font-mono">
                                (Kode: {desaGroup.desaCode || '-'})
                              </span>
                              <span className="text-[9px] px-2 py-0.2 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 font-semibold">
                                {desaGroup.totalItems} Unit
                              </span>
                              <span
                                className={`text-[9px] px-2 py-0.2 rounded font-bold flex items-center gap-1 transition-colors ${
                                  isExpanded
                                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                    : 'bg-blue-600/30 text-blue-200 border border-blue-400/40 group-hover:bg-blue-600/60'
                                }`}
                              >
                                {isExpanded ? (
                                  <>
                                    <ChevronUp className="w-3 h-3" /> Sembunyikan
                                  </>
                                ) : (
                                  <>
                                    <ChevronDown className="w-3 h-3" /> Buka ({desaGroup.totalItems} Aset)
                                  </>
                                )}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="font-mono text-xs font-bold text-emerald-400">
                                Total: {formatRupiah(desaGroup.totalNilai)}
                              </div>
                              {currentUser?.role === 'super_admin' && desaGroup.totalItems > 0 && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setClearDesaTargetId(desaGroup.desaId);
                                    setShowClearDesaModal(true);
                                  }}
                                  className="px-2 py-0.5 rounded bg-red-950/80 hover:bg-red-700 text-red-200 hover:text-white border border-red-500/40 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                                  title={`Kosongkan seluruh aset ${desaGroup.desaName}`}
                                >
                                  <Trash2 className="w-3 h-3 text-red-400" />
                                  <span>Kosongkan</span>
                                </button>
                              )}
                              <span className="text-[10px] text-slate-400 group-hover:text-amber-300 font-medium hidden sm:inline">
                                {isExpanded ? 'Tutup ▴' : 'Buka ▾'}
                              </span>
                            </div>
                          </div>
                        </td>
                      </tr>

                      {/* Level 2: Header Grup Tahun dalam Desa ini & Baris Aset (Hanya dirender jika isExpanded) */}
                      {isExpanded && (
                        desaGroup.totalItems === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-4 px-4 text-center text-slate-500 italic bg-slate-900/30">
                              Belum ada data aset tercatat untuk {desaGroup.desaName}.
                            </td>
                          </tr>
                        ) : (
                          desaGroup.yearGroups.map((yearGroup) => (
                            <React.Fragment key={`admin-desa-${desaGroup.desaId}-year-${yearGroup.year}`}>
                              <tr className="bg-slate-900/90 border-b border-slate-800">
                                <td colSpan={7} className="py-1.5 px-4 font-bold text-amber-300">
                                  <div className="flex items-center justify-between flex-wrap gap-2 text-[10px]">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-slate-500 font-mono">↳</span>
                                      <Calendar className="w-3 h-3 text-amber-400" />
                                      <span>Tahun Anggaran {yearGroup.year}</span>
                                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-400">
                                        {yearGroup.items.length} Unit
                                      </span>
                                    </div>
                                    <div className="font-mono text-[10px] text-emerald-400">
                                      Subtotal TA {yearGroup.year}: {formatRupiah(yearGroup.totalNilai)}
                                    </div>
                                  </div>
                                </td>
                              </tr>

                              {/* Baris-baris aset dalam tahun ini terurut sesuai nomor registrasi */}
                              {yearGroup.items.map((item, idx) => {
                                const isMutasiDiajukan = item.status === 'mutasi_diajukan';
                                const isHapusDiajukan = item.status === 'terhapus_diajukan';
                                const isTerhapus = item.status === 'terhapus';
                                const isVerifiedLocked = isAsetLockedByVerification(item, verifikasiList, pengesahanList);

                                return (
                                  <tr
                                    key={item.id}
                                    className={`hover:bg-slate-800/40 transition-colors ${
                                      isTerhapus ? 'opacity-50 line-through bg-slate-950/40' : ''
                                    }`}
                                  >
                                    <td className="py-2 px-2 text-center text-slate-400 font-mono text-[11px] w-8">
                                      {idx + 1}
                                    </td>
                                    <td className="py-2 px-3 min-w-[200px] max-w-[260px]">
                                      <div className="flex items-start gap-2">
                                        {/* Photo Thumbnail / Badge */}
                                        <button
                                          type="button"
                                          onClick={() => handleOpenDetail(item)}
                                          className="shrink-0 w-8 h-8 rounded-md overflow-hidden border border-slate-700 bg-slate-900 flex items-center justify-center relative group hover:border-amber-400 transition-all cursor-pointer shadow-sm"
                                          title="Klik untuk Lihat Foto & Detail Aset"
                                        >
                                          {item.fotoAset && item.fotoAset.length > 0 && item.fotoAset[0] ? (
                                            <>
                                              <img
                                                src={getPhotoUrl(item.fotoAset[0])}
                                                alt=""
                                                loading="lazy"
                                                decoding="async"
                                                onError={handlePhotoError}
                                                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                              />
                                              {item.fotoAset.length > 1 && (
                                                <span className="absolute bottom-0 right-0 bg-black/85 text-[7px] font-bold text-amber-300 px-0.5 rounded-tl">
                                                  +{item.fotoAset.length - 1}
                                                </span>
                                              )}
                                            </>
                                          ) : (
                                            <Camera className="w-3.5 h-3.5 text-slate-500 group-hover:text-amber-400" />
                                          )}
                                        </button>

                                        <div className="min-w-0 flex-1">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="text-[9px] font-semibold text-amber-400 truncate max-w-[140px]">
                                              {item.klasifikasi}
                                            </span>
                                            {item.desaName && (
                                              <span className="px-1.5 py-0.2 rounded bg-blue-950/80 border border-blue-500/30 text-blue-300 font-bold text-[9px] truncate max-w-[100px]">
                                                {item.desaName.replace(/^DESA\s+/i, '')}
                                              </span>
                                            )}
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => handleOpenDetail(item)}
                                            className="font-bold text-white text-xs leading-snug text-left hover:text-amber-300 transition-colors block cursor-pointer truncate max-w-[220px]"
                                            title={item.namaAset}
                                          >
                                            {item.namaAset}
                                          </button>
                                          <div className="text-[10px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                                            {item.volume && <span>Vol: {item.volume}</span>}
                                            {item.lokasi && <span className="truncate max-w-[110px]" title={item.lokasi}>• {item.lokasi}</span>}
                                          </div>
                                          {(item.merk || item.tipe || item.nomorSeri) && (
                                            <div className="text-[9px] text-emerald-300 font-mono flex items-center gap-1 flex-wrap mt-0.5">
                                              {item.merk && <span className="bg-emerald-950/70 border border-emerald-500/30 px-1 rounded">Merk: {item.merk}</span>}
                                              {item.tipe && <span className="bg-emerald-950/70 border border-emerald-500/30 px-1 rounded">Type: {item.tipe}</span>}
                                              {item.nomorSeri && <span className="bg-slate-900 border border-slate-700 px-1 rounded text-slate-300">SN: {item.nomorSeri}</span>}
                                            </div>
                                          )}
                                          {item.keterangan && (
                                            <div
                                              className="mt-0.5 text-[9px] text-amber-200/90 bg-amber-950/30 border border-amber-500/20 rounded px-1 py-0.2 truncate max-w-[220px]"
                                              title={item.keterangan}
                                            >
                                              <span className="font-bold text-amber-400">Ket:</span> {item.keterangan}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    </td>
                                    <td className="py-2 px-2 max-w-[140px]">
                                      <div className="font-semibold text-slate-200 text-[10px] truncate" title={item.bukti?.jenis || '-'}>
                                        {item.bukti?.jenis || '-'}
                                      </div>
                                      <div className="text-[10px] text-slate-400 font-mono truncate" title={`No: ${item.bukti?.nomor || '-'}`}>
                                        No: {item.bukti?.nomor || '-'}
                                      </div>
                                      <div className="text-[9px] text-slate-500">
                                        Tgl: {item.bukti?.tanggal || '-'}
                                      </div>
                                    </td>
                                    <td className="py-2 px-2 font-mono text-[11px] min-w-[125px]">
                                      <div className="font-bold text-emerald-400 tracking-tight text-[11px]">
                                        {item.kodeAset}
                                      </div>
                                      {item.nomorRegister && (
                                        <div className="text-[10px] text-amber-300 font-mono flex items-center gap-1 mt-0.5">
                                          <span className="text-slate-500 text-[9px] font-sans">Reg:</span>
                                          <span className="px-1 py-0.2 rounded bg-amber-500/10 border border-amber-500/30 font-bold">
                                            {item.nomorRegister}
                                          </span>
                                        </div>
                                      )}
                                    </td>
                                    <td className="py-2 px-2 min-w-[135px]">
                                      <div className="font-mono font-bold text-emerald-400 text-xs">
                                        {formatRupiah(item.nilaiPerolehan)}
                                      </div>
                                      <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5 flex-wrap">
                                        <span className="font-semibold text-slate-300">TA {item.tahunPerolehan}</span>
                                        <span>•</span>
                                        <span className="text-amber-300 font-mono font-bold">{item.sumberDana}</span>
                                        <span>•</span>
                                        <span
                                          className={`px-1 rounded text-[9px] font-bold border ${
                                            item.kondisi === 'Baik'
                                              ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300'
                                              : item.kondisi === 'Rusak Ringan'
                                              ? 'bg-amber-950/80 border-amber-500/40 text-amber-300'
                                              : item.kondisi === 'Rusak Sedang'
                                              ? 'bg-orange-950/80 border-orange-500/40 text-orange-300'
                                              : 'bg-red-950/80 border-red-500/40 text-red-300'
                                          }`}
                                        >
                                          {item.kondisi}
                                        </span>
                                        {item.riwayatPerubahanStatus && item.riwayatPerubahanStatus.length > 0 && (
                                          <span
                                            className="px-1 rounded text-[8px] font-bold bg-orange-950/70 border border-orange-500/40 text-orange-300"
                                            title={`Perubahan status (${item.riwayatPerubahanStatus.length}x) — Kep. Kades No. ${item.riwayatPerubahanStatus[0].nomorKeputusanKades}`}
                                          >
                                            Kep. Kades
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="py-2 px-2 text-center min-w-[130px]">
                                      {isTerhapus ? (
                                        <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[10px] font-bold">
                                          Terhapus
                                        </span>
                                      ) : (
                                        <div className="flex flex-col items-center gap-0.5">
                                          <AsetVerificationBadge
                                            statusInfo={getAsetVerificationStatus(item, verifikasiList, pengesahanList)}
                                            size="sm"
                                          />
                                          {isVerifiedLocked && (
                                            <span
                                              className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-amber-300/90"
                                              title="Data pokok & hapus terkunci (batalkan pengesahan untuk edit/hapus; foto tetap dapat diedit/ditambah)"
                                            >
                                              <Lock className="w-2.5 h-2.5 text-amber-400" />
                                              Terkunci
                                            </span>
                                          )}
                                        </div>
                                      )}
                                      <div className="mt-1 space-y-0.5 text-[9px] font-mono leading-tight text-slate-400">
                                        <div title={`Waktu Entri: ${formatTanggalWaktuIndonesia(item.createdAt)}`}>
                                          <span className="text-slate-500">Entri:</span>{' '}
                                          <span className="text-slate-300">{formatTanggalWaktuIndonesia(item.createdAt, true)}</span>
                                        </div>
                                        {item.updatedAt && (
                                          <div title={`Terakhir Update: ${formatTanggalWaktuIndonesia(item.updatedAt)}`}>
                                            <span className="text-slate-500">Upd:</span>{' '}
                                            <span className="text-cyan-300">{formatTanggalWaktuIndonesia(item.updatedAt, true)}</span>
                                          </div>
                                        )}
                                      </div>
                                    </td>
                                    <td className="py-2 px-2 text-center sticky right-0 bg-[#0E1526] z-10 border-l border-slate-800 shadow-[-6px_0_12px_rgba(0,0,0,0.6)] min-w-[150px]">
                                      <div className="flex items-center justify-center gap-1">
                                        {/* Cetak Barcode button */}
                                        <button
                                          onClick={() => handleOpenBarcode(item)}
                                          className="p-1 rounded-md bg-amber-500/20 hover:bg-amber-400 border border-amber-500/40 text-amber-300 hover:text-slate-950 transition-colors cursor-pointer"
                                          title="Cetak Barcode & Label Inventaris Aset"
                                        >
                                          <QrCode className="w-3.5 h-3.5" />
                                        </button>

                                        {/* Lihat Foto & Detail button */}
                                        <button
                                          onClick={() => handleOpenDetail(item)}
                                          className="p-1 rounded-md bg-emerald-950/60 hover:bg-emerald-600 border border-emerald-500/30 text-emerald-300 hover:text-white transition-colors cursor-pointer"
                                          title="Lihat Foto Fisik & BAST Aset"
                                        >
                                          <Eye className="w-3.5 h-3.5" />
                                        </button>

                                        {!isTerhapus && !isInspektorat && (
                                          <>
                                            {/* Batalkan Pengesahan button (khusus Super Admin / Admin Kecamatan untuk membuka kunci edit/hapus aset yang sudah disahkan) */}
                                            {isAdminOrSuper && isVerifiedLocked && (
                                              <button
                                                type="button"
                                                onClick={() => handleOpenBatalSah(item)}
                                                className="p-1 rounded-md bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 text-rose-300 hover:text-white transition-colors cursor-pointer"
                                                title="Batalkan Pengesahan Aset Ini (Ubah status agar aset bisa diedit / dihapus)"
                                              >
                                                <RotateCcw className="w-3.5 h-3.5" />
                                              </button>
                                            )}

                                            {/* Edit / Ganti Foto button */}
                                            <button
                                              onClick={() => handleOpenEdit(item)}
                                              disabled={isMutasiDiajukan || isHapusDiajukan}
                                              className={`p-1 rounded-md disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer ${
                                                isVerifiedLocked
                                                  ? 'bg-cyan-950/70 hover:bg-cyan-800 border border-cyan-500/40 text-cyan-300 hover:text-white'
                                                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white'
                                              }`}
                                              title={
                                                isVerifiedLocked
                                                  ? 'Edit & Tambah Foto Aset (Data pokok terkunci — batalkan pengesahan dulu untuk edit data pokok)'
                                                  : 'Edit Data Aset'
                                              }
                                            >
                                              {isVerifiedLocked ? (
                                                <Camera className="w-3.5 h-3.5" />
                                              ) : (
                                                <Edit2 className="w-3.5 h-3.5" />
                                              )}
                                            </button>

                                            {/* Perubahan Status Aset Setelah Disahkan (Wajib No. Kep. Kades & Foto Rapat Musdes) */}
                                            {isVerifiedLocked && (
                                              <button
                                                type="button"
                                                onClick={() => handleOpenStatusChange(item)}
                                                disabled={isMutasiDiajukan || isHapusDiajukan}
                                                className="p-1 rounded-md bg-orange-950/70 hover:bg-orange-800 border border-orange-500/40 text-orange-300 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                                title="Perubahan Status / Kondisi Aset Disahkan (Wajib No. Kep. Kades, Foto Rapat Musdes & Foto Terkini Aset)"
                                              >
                                                <SlidersHorizontal className="w-3.5 h-3.5" />
                                              </button>
                                            )}

                                            {/* Mutasi button */}
                                            <button
                                              onClick={() => handleOpenMutasi(item)}
                                              disabled={isMutasiDiajukan || isHapusDiajukan}
                                              className="p-1 rounded-md bg-blue-950/60 hover:bg-blue-900 border border-blue-500/30 text-blue-300 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                                              title="Ajukan Mutasi Aset ke Kecamatan"
                                            >
                                              <ArrowRightLeft className="w-3.5 h-3.5" />
                                            </button>

                                            {/* Penghapusan button */}
                                            <button
                                              onClick={() => handleOpenHapus(item)}
                                              disabled={isMutasiDiajukan || isHapusDiajukan}
                                              className="p-1 rounded-md bg-amber-950/60 hover:bg-amber-900 border border-amber-500/30 text-amber-300 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                                              title="Ajukan Penghapusan Aset ke Kecamatan"
                                            >
                                              <FileMinus className="w-3.5 h-3.5" />
                                            </button>

                                            {/* Direct delete (terkunci jika sudah diverifikasi/disahkan) */}
                                            <button
                                              onClick={() => handleDeleteDirect(item.id, item.namaAset)}
                                              disabled={isMutasiDiajukan || isHapusDiajukan || isVerifiedLocked}
                                              className="p-1 rounded-md bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                                              title={
                                                isVerifiedLocked
                                                  ? 'Terkunci: Aset sudah diverifikasi/disahkan. Batalkan pengesahan (ubah status) terlebih dahulu untuk menghapus aset ini.'
                                                  : 'Hapus Data Aset Langsung'
                                              }
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </React.Fragment>
                          ))
                        )
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: Tambah Aset Baru */}
      {!isInspektorat && showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0E1526] border border-slate-700 rounded-2xl max-w-2xl w-full p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setShowAddModal(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 mb-4">
              <span className="p-2 rounded-xl bg-amber-500/20 text-amber-300">
                <Plus className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-white">
                  Tambah Data Aset Tetap Desa
                </h3>
                <p className="text-xs text-slate-400">
                  Format isian sesuai Permendagri Nomor 20 Tahun 2018
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveAdd} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Desa */}
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Pemerintah Desa
                  </label>
                  <select
                    disabled={isDesaUser}
                    value={formData.desaId}
                    onChange={(e) => {
                      const newDesaId = e.target.value;
                      const targetYear = Number(formData.tahunPerolehan) || new Date().getFullYear();
                      const autoKode = generateAutoKodeAset(newDesaId, formData.klasifikasi, asets, desas, undefined, targetYear);
                      setFormData({ ...formData, desaId: newDesaId, kodeAset: autoKode });
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-400"
                  >
                    {desas.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Klasifikasi I-X */}
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Klasifikasi Aset (Permendagri 20/2018)
                  </label>
                  <select
                    value={formData.klasifikasi}
                    onChange={(e) => {
                      const newKlas = e.target.value as KlasAset;
                      const targetYear = Number(formData.tahunPerolehan) || new Date().getFullYear();
                      const autoKode = generateAutoKodeAset(formData.desaId, newKlas, asets, desas, undefined, targetYear);
                      setFormData({ ...formData, klasifikasi: newKlas, kodeAset: autoKode });
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-400"
                  >
                    {KLASIFIKASI_LIST.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Nama Aset */}
              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Nama / Identitas Aset Tetap *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Laptop Asus Core i7 / Meja Rapat Kantor Desa / Genset Silent 5000W"
                  value={formData.namaAset}
                  onChange={(e) => setFormData({ ...formData, namaAset: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              {/* PENGATURAN JUMLAH UNIT & PENOMORAN URUT OTOMATIS */}
              <div className="p-4 rounded-xl bg-gradient-to-br from-slate-900/90 to-slate-950 border border-amber-500/40 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30">
                      <Boxes className="w-4 h-4" />
                    </span>
                    <div>
                      <span className="text-xs font-bold text-white block">
                        Jumlah Unit Barang yang Dibeli *
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {jumlahUnit > 1
                          ? `Pengadaan ${jumlahUnit} unit sekaligus • Masing-masing unit mendapat nomor register sendiri`
                          : 'Pengadaan 1 unit tunggal'}
                      </span>
                    </div>
                  </div>

                  {/* Stepper Quantity Control */}
                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    <button
                      type="button"
                      disabled={jumlahUnit <= 1}
                      onClick={() => setJumlahUnit((prev) => Math.max(1, prev - 1))}
                      className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800 text-white font-bold flex items-center justify-center transition-colors cursor-pointer"
                      title="Kurangi 1 unit"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min="1"
                      max="300"
                      value={jumlahUnit}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        setJumlahUnit(isNaN(val) || val < 1 ? 1 : Math.min(300, val));
                      }}
                      className="w-16 bg-slate-950 border border-amber-500/50 rounded-lg px-2 py-1 text-center font-mono font-bold text-sm text-amber-300 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() => setJumlahUnit((prev) => Math.min(300, prev + 1))}
                      className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold flex items-center justify-center transition-colors cursor-pointer"
                      title="Tambah 1 unit"
                    >
                      +
                    </button>
                    <span className="text-xs text-slate-300 font-semibold ml-1">Unit</span>
                  </div>
                </div>

                {/* Quick Unit Presets */}
                <div className="flex items-center gap-1.5 flex-wrap pt-1">
                  <span className="text-[10px] text-slate-400 font-medium mr-1">Pilihan Cepat:</span>
                  {[1, 2, 3, 5, 10, 20, 50, 100, 200, 300].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setJumlahUnit(num)}
                      className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                        jumlahUnit === num
                          ? 'bg-amber-500 text-slate-950 border-amber-400 shadow'
                          : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {num} Unit
                    </button>
                  ))}
                </div>

                {/* Panel Multi-Unit (Jika > 1 Unit) */}
                {jumlahUnit > 1 && (
                  <div className="mt-3 pt-3 border-t border-slate-800 space-y-3">
                    {/* Mode Penginputan Harga */}
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-300">
                        Perhitungan Harga Belanja ({jumlahUnit} Unit):
                      </span>
                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                          <input
                            type="radio"
                            name="tipeHargaAdd"
                            checked={tipeHarga === 'satuan'}
                            onChange={() => setTipeHarga('satuan')}
                            className="accent-amber-400 cursor-pointer"
                          />
                          <span>Harga Satuan / Unit</span>
                        </label>
                        <span className="text-slate-600">|</span>
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                          <input
                            type="radio"
                            name="tipeHargaAdd"
                            checked={tipeHarga === 'total'}
                            onChange={() => setTipeHarga('total')}
                            className="accent-amber-400 cursor-pointer"
                          />
                          <span>Total Belanja Semua Unit</span>
                        </label>
                      </div>
                    </div>

                    {/* Ringkasan Konversi Nilai */}
                    <div className="grid grid-cols-2 gap-2 text-center text-xs">
                      <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                        <span className="text-[10px] text-slate-400 block">Harga Per Unit</span>
                        {priceDistribution.remainder > 0 ? (
                          <>
                            <span className="font-mono font-bold text-emerald-400 text-xs sm:text-sm">
                              {formatRupiah(priceDistribution.basePrice)} – {formatRupiah(priceDistribution.adjustedPrice)}
                            </span>
                            <span className="text-[9px] text-amber-300 block mt-0.5">
                              {priceDistribution.baseCount} unit @ {formatRupiah(priceDistribution.basePrice)} • {priceDistribution.adjustedCount} unit terakhir @ {formatRupiah(priceDistribution.adjustedPrice)}
                            </span>
                          </>
                        ) : (
                          <span className="font-mono font-bold text-emerald-400 text-xs sm:text-sm">
                            {formatRupiah(hargaPerUnit)}
                          </span>
                        )}
                      </div>
                      <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                        <span className="text-[10px] text-slate-400 block">
                          Total Belanja ({jumlahUnit} Unit)
                        </span>
                        <span className="font-mono font-bold text-amber-400 text-xs sm:text-sm">
                          {formatRupiah(hargaTotal)}
                        </span>
                      </div>
                    </div>

                    {/* Highlight Penomoran Urut Otomatis */}
                    <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/40 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span className="font-bold text-emerald-300 text-xs">
                            {jumlahUnit} Nomor Register & Kode Aset Dibuat Otomatis Berurutan:
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowPreviewRegister((prev) => !prev)}
                          className="text-[10px] text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1 cursor-pointer hover:underline"
                        >
                          {showPreviewRegister ? (
                            <>
                              <ChevronUp className="w-3 h-3" /> Tutup Rincian
                            </>
                          ) : (
                            <>
                              <ChevronDown className="w-3 h-3" /> Lihat Rincian Unit
                            </>
                          )}
                        </button>
                      </div>

                      <div className="font-mono text-xs text-white font-bold bg-slate-950/80 px-3 py-1.5 rounded-lg border border-emerald-500/30 flex items-center justify-between">
                        <span>{autoKodeAwal}</span>
                        <span className="text-emerald-400 text-[11px] font-sans font-normal">s/d</span>
                        <span>{autoKodeAkhir}</span>
                      </div>

                      {/* Tabel / List Pratinjau Seluruh Unit */}
                      {showPreviewRegister && (
                        <div className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950 p-2 space-y-1.5">
                          <div className="text-[10px] font-bold text-slate-400 px-1 pb-1 border-b border-slate-800 flex justify-between">
                            <span>Unit Barang</span>
                            <span>Nilai & Kode Aset Tetap</span>
                          </div>
                          {sequentialCodes.map((item, idx) => {
                            const unitPrice = priceDistribution.prices[idx] ?? hargaPerUnit;
                            const isAdjusted =
                              priceDistribution.remainder > 0 &&
                              unitPrice === priceDistribution.adjustedPrice;
                            return (
                              <div
                                key={idx}
                                className="flex items-center justify-between p-1.5 rounded bg-slate-900/60 hover:bg-slate-900 text-[11px] gap-2"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold text-[10px] shrink-0">
                                    Unit {idx + 1}
                                  </span>
                                  <span className="text-slate-300 truncate max-w-[120px] sm:max-w-[170px]">
                                    {formData.namaAset || 'Aset Tetap'}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span
                                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                                      isAdjusted
                                        ? 'bg-amber-500/20 text-amber-300 font-bold'
                                        : 'bg-slate-800 text-slate-300'
                                    }`}
                                    title={isAdjusted ? 'Ditambah selisih pembulatan (+Rp 1)' : 'Harga satuan dasar'}
                                  >
                                    {formatRupiah(unitPrice)}
                                  </span>
                                  <span className="font-mono font-bold text-emerald-400 text-[11px]">
                                    {item.kodeAset}
                                  </span>
                                  <span className="px-1 py-0.2 rounded bg-slate-800 text-[10px] text-amber-300 font-mono">
                                    Reg: {item.nomorRegister}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <p className="text-[10px] text-emerald-300/80">
                        ✓ Setiap unit akan didaftarkan sebagai baris aset tersendiri di inventaris desa, masing-masing dengan barcode inventaris dan nomor register Permendagri No. 20/2018.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Bukti Kepemilikan */}
              <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
                <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider block">
                  Bukti Kepemilikan (Sesuai Kolom Permendagri 20/2018)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">Jenis Bukti</label>
                    <input
                      type="text"
                      placeholder="HGB, BPKB, IMB, Kwitansi/BAST"
                      value={formData.buktiJenis}
                      onChange={(e) => setFormData({ ...formData, buktiJenis: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Nomor Bukti</label>
                    <input
                      type="text"
                      placeholder="Nomor Sertifikat/Kwitansi"
                      value={formData.buktiNomor}
                      onChange={(e) => setFormData({ ...formData, buktiNomor: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 flex items-center justify-between">
                      <span>Tanggal Bukti</span>
                      <span className="text-[10px] text-amber-400/90 font-medium">MIN • SEN • SEL • RAB • KAM • JUM • SAB</span>
                    </label>
                    <IndonesianDatePicker
                      value={formData.buktiTanggal}
                      onChange={(val) => setFormData({ ...formData, buktiTanggal: val })}
                      placeholder="Pilih tanggal bukti..."
                      align="right"
                    />
                  </div>
                </div>
              </div>

              {/* Kode Aset & Tahun Perolehan & Nilai Perolehan */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-semibold text-slate-300 text-xs">
                      {jumlahUnit > 1 ? 'Rentang Kode Aset Tetap' : 'Kode Aset Tetap / ID Register'}
                    </label>
                    <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.2 rounded font-medium flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5 text-emerald-400" />
                      Terkunci Otomatis
                    </span>
                  </div>

                  {jumlahUnit > 1 ? (
                    <div className="w-full bg-slate-900 border border-emerald-500/50 rounded-xl px-3 py-2 text-emerald-400 font-mono text-xs font-semibold tracking-wider">
                      {autoKodeAwal} s/d {autoKodeAkhir}
                    </div>
                  ) : (
                    <input
                      type="text"
                      readOnly
                      placeholder="Contoh: 01.01.01.21.2026.0001"
                      value={autoKodeAwal}
                      className="w-full bg-slate-900 border border-emerald-500/50 rounded-xl px-3 py-2 text-emerald-400 font-mono text-sm font-semibold tracking-wider focus:outline-none cursor-not-allowed"
                    />
                  )}

                  <div className="flex items-center justify-between mt-1">
                    <p className="text-[10px] text-slate-400">
                      Format: <span className="font-mono text-slate-300">Klasifikasi.Desa.Tahun.Urut</span>
                    </p>
                    <span className="text-[10px] text-emerald-400 font-medium flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" />
                      Anti-Duplikat
                    </span>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-semibold text-slate-300 text-xs">
                      Tahun Perolehan *
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const curYear = new Date().getFullYear();
                        const autoKode = generateAutoKodeAset(formData.desaId, formData.klasifikasi, asets, desas, undefined, curYear);
                        setFormData({ ...formData, tahunPerolehan: curYear, kodeAset: autoKode });
                      }}
                      className="text-[10px] text-amber-400 hover:text-amber-300 font-semibold hover:underline cursor-pointer flex items-center gap-1"
                      title="Set ke tahun sekarang"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      <span>Tahun Ini ({new Date().getFullYear()})</span>
                    </button>
                  </div>
                  <input
                    type="number"
                    required
                    min="1970"
                    max="2035"
                    value={formData.tahunPerolehan}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      const targetYear = isNaN(val) ? ('' as any) : val;
                      const autoKode = !isNaN(val) && val >= 1970
                        ? generateAutoKodeAset(formData.desaId, formData.klasifikasi, asets, desas, undefined, val)
                        : formData.kodeAset;
                      setFormData({ ...formData, tahunPerolehan: targetYear, kodeAset: autoKode });
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold focus:outline-none focus:border-amber-400"
                    placeholder={`Contoh: ${new Date().getFullYear()}`}
                  />
                  <span className="text-[9px] text-slate-400 block mt-1">
                    Default tahun sekarang (dapat diedit)
                  </span>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    {jumlahUnit > 1
                      ? tipeHarga === 'satuan'
                        ? 'Harga Satuan per Unit (Rp) *'
                        : `Total Belanja ${jumlahUnit} Unit (Rp) *`
                      : 'Nilai Perolehan (Rp) *'}
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={formData.nilaiPerolehan === 0 ? '' : formData.nilaiPerolehan}
                    placeholder="0"
                    onChange={(e) => {
                      const val = e.target.value === '' ? 0 : Number(e.target.value);
                      setFormData({ ...formData, nilaiPerolehan: val });
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono font-bold"
                  />
                  <div className="text-[10px] mt-1 space-y-0.5">
                    <span className="text-emerald-400 block font-mono font-semibold">
                      {formatRupiah(formData.nilaiPerolehan)}
                    </span>
                    {jumlahUnit > 1 && (
                      <span className="text-amber-300 text-[9px] block">
                        {tipeHarga === 'satuan'
                          ? `Total ${jumlahUnit} unit: ${formatRupiah(hargaTotal)}`
                          : priceDistribution.remainder > 0
                          ? `Pembagian ${jumlahUnit} unit: ${priceDistribution.baseCount} unit @ ${formatRupiah(priceDistribution.basePrice)} + ${priceDistribution.adjustedCount} unit terakhir @ ${formatRupiah(priceDistribution.adjustedPrice)} (Total pas ${formatRupiah(hargaTotal)})`
                          : `Harga per unit: ${formatRupiah(hargaPerUnit)}`}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Kondisi, Sumber Dana, Volume */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Kondisi Aset Tetap
                  </label>
                  <select
                    value={formData.kondisi}
                    onChange={(e) => setFormData({ ...formData, kondisi: e.target.value as KondisiAset })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="Baik">Baik (B)</option>
                    <option value="Rusak Ringan">Rusak Ringan (RR)</option>
                    <option value="Rusak Sedang">Rusak Sedang (RS)</option>
                    <option value="Rusak Berat">Rusak Berat (RB)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Sumber Dana
                  </label>
                  <select
                    value={formData.sumberDana}
                    onChange={(e) => setFormData({ ...formData, sumberDana: e.target.value as SumberDana })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold text-amber-300"
                  >
                    <option value="DDS">Dana Desa (DDS)</option>
                    <option value="ADD">Alokasi Dana Desa (ADD)</option>
                    <option value="PBH">Pendapatan Bagi Hasil (PBH)</option>
                    <option value="DLL">Pendapatan Lain-lain (DLL)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Volume / Ukuran
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: 1 Unit, 5 Unit, 2200 m²"
                    value={formData.volume}
                    onChange={(e) => {
                      const newVol = e.target.value;
                      setFormData({ ...formData, volume: newVol });
                      const numMatch = newVol.match(/^(\d+)\s*(unit|buah|set|paket|item|pcs|meja|kursi|laptop|titik)?/i);
                      if (numMatch) {
                        const parsed = parseInt(numMatch[1], 10);
                        if (parsed >= 1 && parsed <= 300 && parsed !== jumlahUnit) {
                          setJumlahUnit(parsed);
                        }
                      }
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                  {jumlahUnit > 1 && (
                    <span className="text-[10px] text-amber-400 font-semibold block mt-1">
                      ⚡ Terdeteksi {jumlahUnit} unit: Aset otomatis digandakan menjadi {jumlahUnit} nomor registrasi berbeda.
                    </span>
                  )}
                </div>
              </div>

              {/* Spesifikasi Barang / Aset: Merk, Type, Nomor Seri */}
              <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider block">
                    Spesifikasi Barang / Aset (Wajib Diisi)
                  </span>
                  <span className="text-[10px] text-emerald-400 font-medium">
                    *Otomatis digabung ke kolom Keterangan saat cetak aset
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-300 mb-1 font-semibold text-xs">
                      Merk <span className="text-red-400 font-bold">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Contoh: Honda, Epson, Asus, dll"
                      value={formData.merk}
                      onChange={(e) => setFormData({ ...formData, merk: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1 font-semibold text-xs">
                      Type / Model <span className="text-red-400 font-bold">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Contoh: Vario 125, L3210, dll"
                      value={formData.tipe}
                      onChange={(e) => setFormData({ ...formData, tipe: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1 font-semibold text-xs">
                      Nomor Seri / Pabrik / Rangka <span className="text-red-400 font-bold">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="No. Seri / Rangka / Mesin"
                      value={formData.nomorSeri}
                      onChange={(e) => setFormData({ ...formData, nomorSeri: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
              </div>

              {/* Lokasi & Keterangan */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Lokasi Aset
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Dusun I Desa Sirombu"
                    value={formData.lokasi}
                    onChange={(e) => setFormData({ ...formData, lokasi: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Keterangan
                  </label>
                  <input
                    type="text"
                    placeholder="Keterangan pendukung peruntukan aset"
                    value={formData.keterangan}
                    onChange={(e) => setFormData({ ...formData, keterangan: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
              </div>

              {/* Foto Fisik Aset: Sediakan 5 foto, minimal 1 wajib diisi */}
              <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-700/80 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <label className="font-bold text-white text-xs flex items-center gap-1.5 flex-wrap">
                    <Camera className="w-4 h-4 text-amber-400" />
                    <span>Foto Fisik Aset * (Sediakan 5 Slot, Minimal 1 Wajib Diisi)</span>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-cyan-950/80 text-cyan-300 border border-cyan-500/30">
                      Kualitas HD 1600px
                    </span>
                  </label>
                  <span className="text-[11px] text-amber-300/90 font-medium">
                    Terisi: {formData.fotoAset.filter((p) => p && p.trim().length > 0).length} dari 5 Foto
                  </span>
                </div>

                {photoError && (
                  <div className="p-2.5 rounded-lg bg-red-950/80 border border-red-500/80 text-red-200 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                    <span>{photoError}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {[0, 1, 2, 3, 4].map((slotIdx) => {
                    const isRequired = slotIdx === 0;
                    const photoUrl = formData.fotoAset[slotIdx];
                    const isSlotLoading = uploadingSlot === slotIdx;

                    return (
                      <div
                        key={slotIdx}
                        className={`relative rounded-xl border-2 border-dashed p-2 flex flex-col items-center justify-center min-h-[110px] text-center transition-all ${
                          isSlotLoading
                            ? 'border-cyan-500 bg-cyan-950/30 animate-pulse'
                            : photoUrl
                            ? 'border-emerald-500/80 bg-slate-950'
                            : isRequired
                            ? 'border-amber-500/60 bg-slate-950/50 hover:bg-slate-950'
                            : 'border-slate-700/80 bg-slate-950/30 hover:bg-slate-950/60'
                        }`}
                      >
                        {isSlotLoading ? (
                          <div className="flex flex-col items-center justify-center p-2 text-cyan-400">
                            <Loader2 className="w-5 h-5 animate-spin mb-1 text-cyan-400" />
                            <span className="text-[9px] font-bold text-cyan-300">Memproses HD...</span>
                          </div>
                        ) : photoUrl ? (
                          <div className="relative w-full h-full flex flex-col items-center">
                            <img
                              src={getPhotoUrl(photoUrl)}
                              alt={`Foto ${slotIdx + 1}`}
                              onError={handlePhotoError}
                              className="w-full h-16 object-cover rounded-lg mb-1 border border-slate-800"
                            />
                            <span className="text-[10px] font-bold text-emerald-400">
                              Foto {slotIdx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemovePhoto(slotIdx)}
                              className="absolute -top-1.5 -right-1.5 p-1 bg-red-600 hover:bg-red-500 text-white rounded-full shadow cursor-pointer transition-colors"
                              title="Hapus Foto"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <label className="w-full h-full flex flex-col items-center justify-center cursor-pointer p-1">
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handlePhotoUpload(slotIdx, file);
                              }}
                            />
                            <Camera
                              className={`w-5 h-5 mb-1 ${
                                isRequired ? 'text-amber-400' : 'text-slate-500'
                              }`}
                            />
                            <span
                              className={`text-[10px] font-bold ${
                                isRequired ? 'text-amber-300' : 'text-slate-400'
                              }`}
                            >
                              Foto {slotIdx + 1}
                            </span>
                            <span className="text-[9px] text-slate-500">
                              {isRequired ? '(Wajib - HD)' : '(Opsional - HD)'}
                            </span>
                          </label>
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="text-[10px] text-slate-400">
                  Format gambar: JPG, PNG, WebP. Resolusi otomatis dioptimalkan ke resolusi tinggi (HD 1600px) agar detail fisik, merk, dan plat/nomor seri terbaca tajam.
                </p>
              </div>

              {/* Foto BAST Aset Kepada Pengguna */}
              <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-700/80 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-white text-xs flex items-center gap-1.5">
                    <FileCheck2 className="w-4 h-4 text-emerald-400" />
                    <span>Foto BAST Aset Kepada Pengguna (Berita Acara Serah Terima)</span>
                  </label>
                  {formData.fotoBast && (
                    <span className="text-[11px] text-emerald-400 font-semibold">Tersimpan</span>
                  )}
                </div>

                {formData.fotoBast ? (
                  <div className="relative w-full p-2.5 bg-slate-950 rounded-xl border border-emerald-500/60 flex items-center gap-3">
                    <img
                      src={getPhotoUrl(formData.fotoBast)}
                      alt="Foto BAST"
                      onError={handlePhotoError}
                      className="w-20 h-16 object-cover rounded-lg border border-slate-700 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-emerald-300">
                        Foto Dokumen / Penyerahan BAST Siap
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        Dapat dilihat langsung oleh Admin Desa dan Admin Kecamatan
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveBast}
                      className="px-2.5 py-1.5 rounded-lg bg-red-950/80 hover:bg-red-900 border border-red-500/40 text-red-300 text-xs font-bold transition-colors cursor-pointer"
                    >
                      Hapus BAST
                    </button>
                  </div>
                ) : (
                  <label className="border-2 border-dashed border-slate-700 hover:border-emerald-500/60 bg-slate-950/40 hover:bg-slate-950/70 rounded-xl p-3 flex items-center justify-center gap-3 cursor-pointer transition-all">
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleBastUpload(file);
                      }}
                    />
                    <FileCheck2 className="w-6 h-6 text-emerald-400 shrink-0" />
                    <div className="text-left">
                      <div className="text-xs font-bold text-slate-200">
                        Unggah Foto BAST Aset kepada Pengguna
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Foto dokumen Berita Acara Serah Terima atau dokumentasi penyerahan fisik kepada pengguna
                      </div>
                    </div>
                  </label>
                )}
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold shadow-lg shadow-amber-500/20"
                >
                  Simpan Aset
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Edit Aset / Ganti Foto Aset Terkunci */}
      {!isInspektorat && showEditModal && liveSelectedAset && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0E1526] border border-slate-700 rounded-2xl max-w-2xl w-full p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setShowEditModal(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2.5 mb-4 pr-8">
              <span
                className={`p-2 rounded-xl shrink-0 ${
                  isEditingLockedAsset
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'bg-blue-500/20 text-blue-300'
                }`}
              >
                {isEditingLockedAsset ? <Camera className="w-5 h-5" /> : <Edit2 className="w-5 h-5" />}
              </span>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-bold text-white">
                    {isEditingLockedAsset
                      ? 'Ganti & Tambah Foto Aset (Data Terkunci)'
                      : 'Edit Data Aset Tetap Desa'}
                  </h3>
                  {isEditingLockedAsset && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 inline-flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5" />
                      Sudah Disahkan
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 font-mono">
                  ID: {liveSelectedAset.id} • {liveSelectedAset.desaName}
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-slate-400 font-mono mt-0.5">
                  <span>Entri: {formatTanggalWaktuIndonesia(liveSelectedAset.createdAt, true)}</span>
                  <span className="text-cyan-300">
                    Update terakhir: {formatTanggalWaktuIndonesia(liveSelectedAset.updatedAt || liveSelectedAset.createdAt, true)}
                  </span>
                </div>
              </div>
            </div>

            {/* Banner Kunci Pengesahan */}
            {isEditingLockedAsset && (
              <div className="mb-4 p-3.5 rounded-xl bg-amber-950/40 border border-amber-500/50 text-xs space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1 text-amber-100/95 leading-relaxed">
                    <div className="font-bold text-amber-300">
                      Data Pokok Aset Terkunci (Sudah Diverifikasi / Disahkan)
                    </div>
                    <p className="text-[11px] text-amber-100/85">
                      {isAdminOrSuper
                        ? 'Karena aset ini sudah disahkan, seluruh data pokok dikunci dan tidak dapat diedit maupun dihapus. Anda tetap dapat mengedit, mengganti, atau menambah Foto Fisik Aset & Foto BAST di bagian bawah. Untuk mengedit data pokok atau menghapus aset, batalkan pengesahan terlebih dahulu.'
                        : 'Aset ini sudah diverifikasi & disahkan oleh Kecamatan sehingga data pokok terkunci dan tidak dapat diedit maupun dihapus. Anda hanya diperbolehkan mengganti atau menambah Foto Fisik Aset & Foto BAST di bagian bawah. Untuk mengubah kondisi/status aset (misal Rusak Ringan/Sedang/Berat), gunakan tombol Perubahan Status Aset dengan melampirkan Nomor Keputusan Kepala Desa & Foto Keputusan Rapat Musdes.'}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-amber-500/30 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] text-orange-200/90">
                    Perubahan kondisi fisik aset setelah disahkan (misal Rusak Ringan / Sedang / Berat):
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const target = liveSelectedAset;
                      setShowEditModal(false);
                      handleOpenStatusChange(target);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-orange-600/90 hover:bg-orange-500 text-white text-[11px] font-bold flex items-center gap-1.5 shadow cursor-pointer transition-colors"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Perubahan Status Aset (Kep. Kades + Musdes)</span>
                  </button>
                </div>

                {isAdminOrSuper && (
                  <div className="pt-2 border-t border-amber-500/30 flex flex-wrap items-center justify-between gap-2">
                    {!confirmUnlockInEdit ? (
                      <>
                        <span className="text-[10px] text-amber-200/80">
                          Ingin mengedit data pokok aset ini? Ubah status pengesahan terlebih dahulu:
                        </span>
                        <button
                          type="button"
                          onClick={() => setConfirmUnlockInEdit(true)}
                          className="px-3 py-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1.5 shadow cursor-pointer transition-colors"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Batalkan Pengesahan &amp; Buka Kunci Edit</span>
                        </button>
                      </>
                    ) : (
                      <div className="w-full flex flex-wrap items-center justify-between gap-2 bg-rose-950/70 border border-rose-500/50 rounded-lg p-2.5">
                        <span className="text-[11px] text-rose-200 font-semibold">
                          Batalkan pengesahan aset ini ke status &quot;Sedang Diproses&quot; agar data bisa diedit/dihapus?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isUnlockingInEdit}
                            onClick={() => setConfirmUnlockInEdit(false)}
                            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold cursor-pointer"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={isUnlockingInEdit}
                            onClick={async () => {
                              setIsUnlockingInEdit(true);
                              try {
                                const res = await batalkanVerifikasiAset(liveSelectedAset.id);
                                if (res.success) {
                                  setConfirmUnlockInEdit(false);
                                  showToast(`Pengesahan aset "${liveSelectedAset.namaAset}" dibatalkan. Kunci edit & hapus kini terbuka.`);
                                } else {
                                  showToast(res.message);
                                }
                              } finally {
                                setIsUnlockingInEdit(false);
                              }
                            }}
                            className="px-3 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className={`w-3 h-3 ${isUnlockingInEdit ? 'animate-spin' : ''}`} />
                            <span>{isUnlockingInEdit ? 'Membuka Kunci...' : 'Ya, Buka Kunci'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Klasifikasi Aset
                  </label>
                  <select
                    disabled={isEditingLockedAsset}
                    value={formData.klasifikasi}
                    onChange={(e) => {
                      const newKlas = e.target.value as KlasAset;
                      const yr = Number(formData.tahunPerolehan) || liveSelectedAset.tahunPerolehan;
                      const locked = ensureUniqueRegisterOnUpdate(
                        {
                          ...liveSelectedAset,
                          desaId: formData.desaId,
                          klasifikasi: newKlas,
                          tahunPerolehan: yr,
                        },
                        asets,
                        desas
                      );
                      setFormData({ ...formData, klasifikasi: newKlas, kodeAset: locked.kodeAset });
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-950/70"
                  >
                    {KLASIFIKASI_LIST.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Nama / Identitas Aset Tetap *
                  </label>
                  <input
                    type="text"
                    required={!isEditingLockedAsset}
                    disabled={isEditingLockedAsset}
                    value={formData.namaAset}
                    onChange={(e) => setFormData({ ...formData, namaAset: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-950/70"
                  />
                </div>
              </div>

              {/* Bukti */}
              <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
                <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider block">
                  Bukti Kepemilikan
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">Jenis Bukti</label>
                    <input
                      type="text"
                      disabled={isEditingLockedAsset}
                      value={formData.buktiJenis}
                      onChange={(e) => setFormData({ ...formData, buktiJenis: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-950/70"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Nomor Bukti</label>
                    <input
                      type="text"
                      disabled={isEditingLockedAsset}
                      value={formData.buktiNomor}
                      onChange={(e) => setFormData({ ...formData, buktiNomor: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-950/70"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 flex items-center justify-between">
                      <span>Tanggal Bukti</span>
                      <span className="text-[10px] text-amber-400/90 font-medium">MIN • SEN • SEL • RAB • KAM • JUM • SAB</span>
                    </label>
                    <IndonesianDatePicker
                      disabled={isEditingLockedAsset}
                      value={formData.buktiTanggal}
                      onChange={(val) => setFormData({ ...formData, buktiTanggal: val })}
                      placeholder="Pilih tanggal bukti..."
                      align="right"
                    />
                  </div>
                </div>
              </div>

              {/* Kode Aset & Nilai */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-semibold text-slate-300 text-xs">
                      Kode Aset Tetap
                    </label>
                    <span className="text-[10px] text-emerald-400 flex items-center gap-1 font-semibold">
                      <Lock className="w-2.5 h-2.5" />
                      Terkunci Anti-Duplikat
                    </span>
                  </div>
                  <input
                    type="text"
                    readOnly
                    value={formData.kodeAset}
                    className="w-full bg-slate-900 border border-emerald-500/50 rounded-xl px-3 py-2 text-emerald-300 font-mono text-xs focus:outline-none cursor-not-allowed"
                    title="Kode aset & nomor register dikunci otomatis agar tidak pernah sama dengan aset lain"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-semibold text-slate-300 text-xs">
                      Tahun Perolehan
                    </label>
                    {!isEditingLockedAsset && (
                      <button
                        type="button"
                        onClick={() => {
                          const curYear = new Date().getFullYear();
                          const otherAsets = asets.filter((a) => a.id !== liveSelectedAset.id);
                          const locked =
                            curYear === liveSelectedAset.tahunPerolehan && formData.desaId === liveSelectedAset.desaId
                              ? ensureUniqueRegisterOnUpdate(
                                  { ...liveSelectedAset, klasifikasi: formData.klasifikasi, tahunPerolehan: curYear },
                                  asets,
                                  desas
                                ).kodeAset
                              : generateAutoKodeAset(formData.desaId, formData.klasifikasi, otherAsets, desas, undefined, curYear);
                          setFormData({ ...formData, tahunPerolehan: curYear, kodeAset: locked });
                        }}
                        className="text-[10px] text-amber-400 hover:text-amber-300 font-semibold hover:underline cursor-pointer"
                        title="Set ke tahun sekarang"
                      >
                        Tahun Ini ({new Date().getFullYear()})
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    min="1970"
                    max="2035"
                    disabled={isEditingLockedAsset}
                    value={formData.tahunPerolehan}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      const targetYear = isNaN(val) ? ('' as any) : val;
                      const otherAsets = asets.filter((a) => a.id !== liveSelectedAset.id);
                      const autoKode =
                        !isNaN(val) && val >= 1970
                          ? val === liveSelectedAset.tahunPerolehan && formData.desaId === liveSelectedAset.desaId
                            ? ensureUniqueRegisterOnUpdate(
                                { ...liveSelectedAset, klasifikasi: formData.klasifikasi, tahunPerolehan: val },
                                asets,
                                desas
                              ).kodeAset
                            : generateAutoKodeAset(formData.desaId, formData.klasifikasi, otherAsets, desas, undefined, val)
                          : formData.kodeAset;
                      setFormData({ ...formData, tahunPerolehan: targetYear, kodeAset: autoKode });
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold focus:outline-none focus:border-amber-400 disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-950/70"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Nilai Perolehan (Rp)
                  </label>
                  <input
                    type="number"
                    disabled={isEditingLockedAsset}
                    value={formData.nilaiPerolehan === 0 ? '' : formData.nilaiPerolehan}
                    placeholder="0"
                    onChange={(e) => {
                      const val = e.target.value === '' ? 0 : Number(e.target.value);
                      setFormData({ ...formData, nilaiPerolehan: val });
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono font-bold disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-950/70"
                  />
                  <span className="text-[10px] text-emerald-400 mt-1 block">
                    {formatRupiah(formData.nilaiPerolehan)}
                  </span>
                </div>
              </div>

              {/* Kondisi & Sumber Dana */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Kondisi Aset Tetap
                  </label>
                  <select
                    disabled={isEditingLockedAsset}
                    value={formData.kondisi}
                    onChange={(e) => setFormData({ ...formData, kondisi: e.target.value as KondisiAset })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-950/70"
                  >
                    <option value="Baik">Baik (B)</option>
                    <option value="Rusak Ringan">Rusak Ringan (RR)</option>
                    <option value="Rusak Sedang">Rusak Sedang (RS)</option>
                    <option value="Rusak Berat">Rusak Berat (RB)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Sumber Dana
                  </label>
                  <select
                    disabled={isEditingLockedAsset}
                    value={formData.sumberDana}
                    onChange={(e) => setFormData({ ...formData, sumberDana: e.target.value as SumberDana })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold text-amber-300 disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-950/70"
                  >
                    <option value="DDS">Dana Desa (DDS)</option>
                    <option value="ADD">Alokasi Dana Desa (ADD)</option>
                    <option value="PBH">Pendapatan Bagi Hasil (PBH)</option>
                    <option value="DLL">Pendapatan Lain-lain (DLL)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Volume
                  </label>
                  <input
                    type="text"
                    disabled={isEditingLockedAsset}
                    value={formData.volume}
                    onChange={(e) => setFormData({ ...formData, volume: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-950/70"
                  />
                </div>
              </div>

              {/* Spesifikasi Barang / Aset: Merk, Type, Nomor Seri */}
              <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider block">
                    Spesifikasi Barang / Aset (Wajib Diisi)
                  </span>
                  <span className="text-[10px] text-emerald-400 font-medium">
                    *Otomatis digabung ke kolom Keterangan saat cetak aset
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-300 mb-1 font-semibold text-xs">
                      Merk <span className="text-red-400 font-bold">*</span>
                    </label>
                    <input
                      type="text"
                      required={!isEditingLockedAsset}
                      disabled={isEditingLockedAsset}
                      placeholder="Contoh: Honda, Epson, Asus, dll"
                      value={formData.merk}
                      onChange={(e) => setFormData({ ...formData, merk: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white focus:outline-none focus:border-amber-400 disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-950/70"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1 font-semibold text-xs">
                      Type / Model <span className="text-red-400 font-bold">*</span>
                    </label>
                    <input
                      type="text"
                      required={!isEditingLockedAsset}
                      disabled={isEditingLockedAsset}
                      placeholder="Contoh: Vario 125, L3210, dll"
                      value={formData.tipe}
                      onChange={(e) => setFormData({ ...formData, tipe: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white focus:outline-none focus:border-amber-400 disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-950/70"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1 font-semibold text-xs">
                      Nomor Seri / Pabrik / Rangka <span className="text-red-400 font-bold">*</span>
                    </label>
                    <input
                      type="text"
                      required={!isEditingLockedAsset}
                      disabled={isEditingLockedAsset}
                      placeholder="No. Seri / Rangka / Mesin"
                      value={formData.nomorSeri}
                      onChange={(e) => setFormData({ ...formData, nomorSeri: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono focus:outline-none focus:border-amber-400 disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-950/70"
                    />
                  </div>
                </div>
              </div>

              {/* Lokasi & Keterangan */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Lokasi Aset
                  </label>
                  <input
                    type="text"
                    disabled={isEditingLockedAsset}
                    placeholder="Contoh: Dusun I Desa Sirombu"
                    value={formData.lokasi}
                    onChange={(e) => setFormData({ ...formData, lokasi: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-950/70"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Keterangan
                  </label>
                  <input
                    type="text"
                    disabled={isEditingLockedAsset}
                    placeholder="Keterangan peruntukan aset"
                    value={formData.keterangan}
                    onChange={(e) => setFormData({ ...formData, keterangan: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-950/70"
                  />
                </div>
              </div>

              {/* Foto Fisik Aset: Sediakan 5 foto (Tetap Aktif untuk Ganti/Tambah Foto meskipun aset sudah disahkan) */}
              <div
                className={`p-4 rounded-xl border space-y-3 ${
                  isEditingLockedAsset
                    ? 'bg-cyan-950/20 border-cyan-500/60 shadow-lg shadow-cyan-950/30'
                    : 'bg-slate-900/90 border-slate-700/80'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <label className="font-bold text-white text-xs flex items-center gap-1.5 flex-wrap">
                    <Camera className="w-4 h-4 text-amber-400" />
                    <span>Foto Fisik Aset (Sediakan 5 Slot)</span>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-cyan-950/80 text-cyan-300 border border-cyan-500/30">
                      Kualitas HD 1600px
                    </span>
                    {isEditingLockedAsset && (
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                        Bisa Ganti / Tambah Foto
                      </span>
                    )}
                  </label>
                  <span className="text-[11px] text-amber-300/90 font-medium">
                    Terisi: {formData.fotoAset.filter((p) => p && p.trim().length > 0).length} dari 5 Foto
                  </span>
                </div>

                {photoError && (
                  <div className="p-2.5 rounded-lg bg-red-950/70 border border-red-500/50 text-red-200 text-[11px] font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                    <span>{photoError}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {[0, 1, 2, 3, 4].map((slotIdx) => {
                    const photoUrl = formData.fotoAset[slotIdx];
                    const isSlotLoading = uploadingSlot === slotIdx;

                    return (
                      <div
                        key={slotIdx}
                        className={`relative rounded-xl border-2 border-dashed p-2 flex flex-col items-center justify-center min-h-[118px] text-center transition-all ${
                          isSlotLoading
                            ? 'border-cyan-500 bg-cyan-950/30 animate-pulse'
                            : photoUrl
                            ? 'border-emerald-500/80 bg-slate-950'
                            : 'border-slate-700/80 bg-slate-950/30 hover:bg-slate-950/60 hover:border-cyan-500/50'
                        }`}
                      >
                        {isSlotLoading ? (
                          <div className="flex flex-col items-center justify-center p-2 text-cyan-400">
                            <Loader2 className="w-5 h-5 animate-spin mb-1 text-cyan-400" />
                            <span className="text-[9px] font-bold text-cyan-300">Memproses HD...</span>
                          </div>
                        ) : photoUrl ? (
                          <div className="relative w-full h-full flex flex-col items-center">
                            <img
                              src={getPhotoUrl(photoUrl)}
                              alt={`Foto ${slotIdx + 1}`}
                              onError={handlePhotoError}
                              className="w-full h-16 object-cover rounded-lg mb-1 border border-slate-800"
                            />
                            <div className="flex items-center justify-center gap-1.5 w-full">
                              <span className="text-[10px] font-bold text-emerald-400">
                                Foto {slotIdx + 1}
                              </span>
                              <label
                                className="px-1.5 py-0.5 rounded bg-cyan-600/80 hover:bg-cyan-500 text-white text-[9px] font-bold cursor-pointer transition-colors"
                                title="Ganti foto ini dengan foto baru"
                              >
                                Ganti
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) handlePhotoUpload(slotIdx, file);
                                  }}
                                />
                              </label>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemovePhoto(slotIdx)}
                              className="absolute -top-1.5 -right-1.5 p-1 bg-red-600 hover:bg-red-500 text-white rounded-full shadow cursor-pointer transition-colors"
                              title="Hapus Foto"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <label className="w-full h-full flex flex-col items-center justify-center cursor-pointer p-1">
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handlePhotoUpload(slotIdx, file);
                              }}
                            />
                            <Camera className="w-5 h-5 mb-1 text-slate-400" />
                            <span className="text-[10px] font-bold text-slate-300">
                              + Foto {slotIdx + 1}
                            </span>
                            <span className="text-[9px] text-slate-500">
                              (Tambah HD)
                            </span>
                          </label>
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="text-[10px] text-slate-400">
                  Klik tombol <strong className="text-cyan-300">Ganti</strong> pada foto yang ada atau klik slot kosong untuk menambah foto baru (resolusi otomatis HD 1600px).
                </p>
              </div>

              {/* Foto BAST Aset Kepada Pengguna */}
              <div
                className={`p-4 rounded-xl border space-y-2.5 ${
                  isEditingLockedAsset
                    ? 'bg-cyan-950/20 border-cyan-500/60'
                    : 'bg-slate-900/90 border-slate-700/80'
                }`}
              >
                <div className="flex items-center justify-between">
                  <label className="font-bold text-white text-xs flex items-center gap-1.5 flex-wrap">
                    <FileCheck2 className="w-4 h-4 text-emerald-400" />
                    <span>Foto BAST Aset Kepada Pengguna (Berita Acara Serah Terima)</span>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-cyan-950/80 text-cyan-300 border border-cyan-500/30">
                      HD Tajam
                    </span>
                  </label>
                  {formData.fotoBast && (
                    <span className="text-[11px] text-emerald-400 font-semibold">Tersimpan</span>
                  )}
                </div>

                {uploadingBast ? (
                  <div className="p-4 bg-cyan-950/30 border border-cyan-500/50 rounded-xl flex items-center justify-center gap-2 text-cyan-300 text-xs font-bold animate-pulse">
                    <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
                    <span>Sedang memproses dokumen BAST beresolusi HD...</span>
                  </div>
                ) : formData.fotoBast ? (
                  <div className="relative w-full p-2.5 bg-slate-950 rounded-xl border border-emerald-500/60 flex items-center gap-3 flex-wrap sm:flex-nowrap">
                    <img
                      src={getPhotoUrl(formData.fotoBast)}
                      alt="Foto BAST"
                      onError={handlePhotoError}
                      className="w-20 h-16 object-cover rounded-lg border border-slate-700 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-emerald-300">
                        Foto Dokumen / Penyerahan BAST Siap (Resolusi HD)
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        Tulisan dan tanda tangan terbaca jelas oleh Admin Desa dan Kecamatan
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <label className="px-2.5 py-1.5 rounded-lg bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-500/40 text-cyan-300 text-xs font-bold transition-colors cursor-pointer">
                        Ganti BAST
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleBastUpload(file);
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={handleRemoveBast}
                        className="px-2.5 py-1.5 rounded-lg bg-red-950/80 hover:bg-red-900 border border-red-500/40 text-red-300 text-xs font-bold transition-colors cursor-pointer"
                      >
                        Hapus BAST
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="border-2 border-dashed border-slate-700 hover:border-emerald-500/60 bg-slate-950/40 hover:bg-slate-950/70 rounded-xl p-3 flex items-center justify-center gap-3 cursor-pointer transition-all">
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleBastUpload(file);
                      }}
                    />
                    <FileCheck2 className="w-6 h-6 text-emerald-400 shrink-0" />
                    <div className="text-left">
                      <div className="text-xs font-bold text-slate-200">
                        Unggah Foto BAST Aset kepada Pengguna
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Foto dokumen Berita Acara Serah Terima otomatis disimpan dalam resolusi tinggi agar tulisan terbaca jelas
                      </div>
                    </div>
                  </label>
                )}
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2 rounded-xl font-bold shadow-lg flex items-center gap-1.5 cursor-pointer ${
                    isEditingLockedAsset
                      ? 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-cyan-600/20'
                      : 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/20'
                  }`}
                >
                  {isEditingLockedAsset && <Camera className="w-4 h-4" />}
                  <span>{isEditingLockedAsset ? 'Simpan Perubahan Foto' : 'Perbarui Data'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Permohonan Mutasi Aset */}
      {!isInspektorat && showMutasiModal && selectedAset && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#0E1526] border border-blue-500/40 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setShowMutasiModal(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 mb-3">
              <span className="p-2 rounded-xl bg-blue-500/20 text-blue-300">
                <ArrowRightLeft className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-white">
                  Permohonan Mutasi / Pemindahtanganan Aset
                </h3>
                <p className="text-xs text-slate-400">
                  Diajukan ke Admin Kecamatan Sirombu untuk diverifikasi
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 mb-4 text-xs space-y-1">
              <div className="text-slate-400 font-medium">Aset yang dimutasikan:</div>
              <div className="font-bold text-white text-sm">{selectedAset.namaAset}</div>
              <div className="text-slate-400 font-mono text-[11px]">
                {selectedAset.desaName} • Nilai: {formatRupiah(selectedAset.nilaiPerolehan)}
              </div>
            </div>

            <form onSubmit={handleSaveMutasi} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Pihak / Instansi Penerima Mutasi *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: BUMDes Sirombu Mandiri / Dinas Kesehatan Nias Barat"
                  value={mutasiForm.tujuanMutasi}
                  onChange={(e) => setMutasiForm({ ...mutasiForm, tujuanMutasi: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Alasan Pemindahtanganan / Mutasi *
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Jelaskan dasar pertimbangan mutasi aset desa..."
                  value={mutasiForm.alasan}
                  onChange={(e) => setMutasiForm({ ...mutasiForm, alasan: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Nomor Surat Permohonan Desa
                  </label>
                  <input
                    type="text"
                    required
                    value={mutasiForm.nomorSuratDesa}
                    onChange={(e) => setMutasiForm({ ...mutasiForm, nomorSuratDesa: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-[11px]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Dokumen Pendukung
                  </label>
                  <input
                    type="text"
                    required
                    value={mutasiForm.dokumenPendukung}
                    onChange={(e) => setMutasiForm({ ...mutasiForm, dokumenPendukung: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-[11px]"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowMutasiModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold shadow-lg shadow-blue-600/20"
                >
                  Kirim Permohonan Mutasi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Permohonan Penghapusan Aset */}
      {!isInspektorat && showHapusModal && selectedAset && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#0E1526] border border-red-500/40 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setShowHapusModal(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 mb-3">
              <span className="p-2 rounded-xl bg-red-500/20 text-red-300">
                <FileMinus className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-white">
                  Permohonan Penghapusan Aset Tetap Desa
                </h3>
                <p className="text-xs text-slate-400">
                  Modul verifikasi pra-persetujuan Kecamatan Sirombu
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 mb-4 text-xs space-y-1">
              <div className="text-slate-400 font-medium">Aset yang diajukan penghapusan:</div>
              <div className="font-bold text-white text-sm">{selectedAset.namaAset}</div>
              <div className="text-slate-400 font-mono text-[11px]">
                {selectedAset.desaName} • Kondisi: <span className="text-red-400 font-bold">{selectedAset.kondisi}</span> • Nilai: {formatRupiah(selectedAset.nilaiPerolehan)}
              </div>
            </div>

            <form onSubmit={handleSaveHapus} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Sebab & Alasan Penghapusan Aset *
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Misal: Rusak berat/tidak dapat diperbaiki, hilang akibat musibah, atau telah dijual berdasarkan Keputusan Musdes..."
                  value={hapusForm.alasan}
                  onChange={(e) => setHapusForm({ ...hapusForm, alasan: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Nomor Surat Pengantar Kades
                  </label>
                  <input
                    type="text"
                    required
                    value={hapusForm.nomorSuratDesa}
                    onChange={(e) => setHapusForm({ ...hapusForm, nomorSuratDesa: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-[11px]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Dasar Dokumen Pendukung
                  </label>
                  <input
                    type="text"
                    required
                    value={hapusForm.dokumenPendukung}
                    onChange={(e) => setHapusForm({ ...hapusForm, dokumenPendukung: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-[11px]"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowHapusModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold shadow-lg shadow-red-600/20"
                >
                  Ajukan Penghapusan ke Kecamatan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Detail Aset & Foto */}
      {showDetailModal && detailAset && (
        <AsetDetailModal
          aset={asets.find((a) => a.id === detailAset.id) || detailAset}
          isOpen={showDetailModal}
          onClose={() => setShowDetailModal(false)}
          onOpenBarcode={(aset) => {
            setShowDetailModal(false);
            handleOpenBarcode(aset);
          }}
          onEditPhoto={
            !isInspektorat
              ? (aset) => {
                  setShowDetailModal(false);
                  handleOpenEdit(aset);
                }
              : undefined
          }
          onChangeStatus={
            !isInspektorat
              ? (aset) => {
                  setShowDetailModal(false);
                  handleOpenStatusChange(aset);
                }
              : undefined
          }
        />
      )}

      {/* MODAL: Cetak Barcode & Label Aset */}
      {showBarcodeModal && barcodeAset && (
        <BarcodeModal
          aset={barcodeAset}
          isOpen={showBarcodeModal}
          onClose={() => setShowBarcodeModal(false)}
        />
      )}

      {/* MODAL: Sinkronisasi Antar Perangkat Real-Time */}
      {isAdminOrSuper && (
        <SyncDevicesModal
          isOpen={showSyncModal}
          onClose={() => setShowSyncModal(false)}
        />
      )}

      {/* MODAL: Backup & Restore Data (Dipindahkan ke bilah atas DATA ASET) */}
      {isAdminOrSuper && (
        <BackupRestoreModal
          isOpen={showBackupModal}
          onClose={() => setShowBackupModal(false)}
        />
      )}

      {/* MODAL: Hosting cPanel (Bebas Batasan Kuota) */}
      {currentUser?.role === 'super_admin' && (
        <CPanelMigrationModal
          isOpen={showCPanelModal}
          onClose={() => setShowCPanelModal(false)}
        />
      )}

      {/* MODAL: Status & Cek Kuota Langsung Firestore (Khusus Super Admin) */}
      {currentUser?.role === 'super_admin' && (
        <FirestoreQuotaModal
          isOpen={showQuotaModal}
          onClose={() => setShowQuotaModal(false)}
        />
      )}

      {/* MODAL: Kosongkan Data Aset 1 Desa Sekaligus (Khusus Super Admin) */}
      {currentUser?.role === 'super_admin' && (
        <ClearDesaAsetsModal
          isOpen={showClearDesaModal}
          onClose={() => setShowClearDesaModal(false)}
          initialDesaId={clearDesaTargetId}
          onSuccess={(msg) => showToast(msg)}
        />
      )}

      {/* Modal Pembaca Pesan (Terbuka dari Lonceng & Menciut Kembali Saat Klik Saya Mengerti) */}
      <AnnouncementReaderModal
        isOpen={showAnnounceModal}
        onClose={() => setShowAnnounceModal(false)}
      />

      {/* MODAL: Konfirmasi Batalkan Pengesahan Aset (Super Admin) */}
      {isAdminOrSuper && batalModalAset && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#0E1526] border border-rose-500/40 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative text-slate-100 animate-scale-up">
            <button
              onClick={() => !isSubmittingBatal && setBatalModalAset(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-start gap-3 mb-4">
              <span className="p-3 rounded-xl bg-rose-500/20 text-rose-400 shrink-0">
                <RotateCcw className="w-6 h-6" />
              </span>
              <div>
                <h3 className="text-lg font-bold text-white">Batalkan Pengesahan Aset</h3>
                <p className="text-xs text-rose-300">
                  Kembalikan status aset ke "sedang diproses" (menunggu verifikasi)
                </p>
              </div>
            </div>

            <div className="bg-slate-900/90 rounded-xl p-4 border border-slate-800 space-y-2 mb-4 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Nama Aset:</span>
                <span className="text-white font-bold max-w-[240px] truncate text-right">
                  {batalModalAset.namaAset}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Desa:</span>
                <span className="text-emerald-400 font-semibold">{batalModalAset.desaName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Nomor SK Pengesahan:</span>
                <span className="font-mono text-amber-300">{batalModalAset.nomorSKVerifikasi || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Nilai Perolehan:</span>
                <span className="font-mono text-white font-bold">{formatRupiah(batalModalAset.nilaiPerolehan)}</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-200 text-xs mb-5 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div>
                Nomor SK dan tanggal verifikasi akan dibersihkan, dan aset ini akan kembali dapat diverifikasi atau diperbaiki oleh desa. Data tersinkron otomatis ke database server cPanel.
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={isSubmittingBatal}
                onClick={() => setBatalModalAset(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSubmittingBatal}
                onClick={handleConfirmBatalSah}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-rose-600/30 transition-all cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className={`w-4 h-4 ${isSubmittingBatal ? 'animate-spin' : ''}`} />
                <span>{isSubmittingBatal ? 'Membatalkan...' : 'Ya, Batalkan Pengesahan'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Konfirmasi Hapus Data Aset Langsung */}
      {!isInspektorat && deleteDirectTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#0E1526] border border-red-500/40 rounded-2xl max-w-md w-full p-6 shadow-2xl relative text-slate-100 animate-scale-up">
            <button
              onClick={() => setDeleteDirectTarget(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-start gap-3 mb-4">
              <span className="p-3 rounded-xl bg-red-500/20 text-red-400 shrink-0">
                <Trash2 className="w-6 h-6" />
              </span>
              <div>
                <h3 className="text-lg font-bold text-white">Hapus Data Aset</h3>
                <p className="text-xs text-red-300">
                  Tindakan ini akan menghapus aset secara permanen
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-300 mb-5 leading-relaxed">
              Apakah Anda yakin ingin menghapus aset <strong className="text-white">"{deleteDirectTarget.name}"</strong>? Data yang dihapus tidak akan ditampilkan lagi dan terhapus dari basis data.
            </p>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteDirectTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteDirect}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-red-600/30 transition-all cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Ya, Hapus Aset</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Perubahan Status Aset Setelah Disahkan (Wajib Kep. Kades + Foto Rapat Musdes) */}
      {!isInspektorat && statusChangeTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0E1526] border border-orange-500/40 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative max-h-[92vh] overflow-y-auto text-slate-100">
            <button
              type="button"
              disabled={isSubmittingStatusChange}
              onClick={() => setStatusChangeTarget(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-start gap-3 mb-4 pr-8">
              <span className="p-2.5 rounded-xl bg-orange-500/20 text-orange-400 shrink-0">
                <SlidersHorizontal className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-white">
                  Perubahan Status / Kondisi Aset Disahkan
                </h3>
                <p className="text-xs text-orange-300/90">
                  Persyaratan wajib: Nomor Keputusan Kepala Desa, Foto Keputusan Rapat Musyawarah Desa, &amp; Foto Terkini Aset
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 mb-4 text-xs space-y-1">
              <div className="font-bold text-white text-sm">{statusChangeTarget.namaAset}</div>
              <div className="text-slate-400 font-mono text-[11px] flex flex-wrap items-center gap-2">
                <span>{statusChangeTarget.desaName}</span>
                <span>•</span>
                <span>Kode: {statusChangeTarget.kodeAset}</span>
                {statusChangeTarget.nomorRegister && (
                  <>
                    <span>•</span>
                    <span>Reg: {statusChangeTarget.nomorRegister}</span>
                  </>
                )}
              </div>
              <div className="pt-1 flex items-center gap-2">
                <span className="text-slate-400">Kondisi Saat Ini:</span>
                <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-amber-300 font-bold text-[11px]">
                  {statusChangeTarget.kondisi}
                </span>
              </div>
            </div>

            {statusChangeError && (
              <div className="mb-4 p-3 rounded-xl bg-red-950/60 border border-red-500/50 text-red-200 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{statusChangeError}</span>
              </div>
            )}

            <form onSubmit={handleSaveStatusChange} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">
                  Status / Kondisi Aset Baru <span className="text-red-400">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Baik', 'Rusak Ringan', 'Rusak Sedang', 'Rusak Berat'] as KondisiAset[]).map((k) => {
                    const isCurrent = k === statusChangeTarget.kondisi;
                    const isSelected = statusChangeForm.kondisiBaru === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        disabled={isCurrent}
                        onClick={() => {
                          setStatusChangeForm((prev) => ({ ...prev, kondisiBaru: k }));
                          setStatusChangeError('');
                        }}
                        className={`px-3 py-2 rounded-xl border font-bold text-xs flex items-center justify-between transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          isSelected
                            ? 'bg-orange-600/30 border-orange-400 text-orange-200 shadow-sm'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <span>{k}</span>
                        {isCurrent && <span className="text-[9px] text-slate-400 font-normal">(Saat Ini)</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Nomor Keputusan Kepala Desa <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={statusChangeForm.nomorKeputusanKades}
                  onChange={(e) => {
                    setStatusChangeForm((prev) => ({ ...prev, nomorKeputusanKades: e.target.value }));
                    setStatusChangeError('');
                  }}
                  placeholder="Contoh: 140/08/KEP-KADES/DS-SRB/2026"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white font-mono text-xs focus:border-orange-500 focus:outline-none"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">
                  Wajib diisi sesuai Surat Keputusan Kepala Desa tentang perubahan status/kondisi aset desa
                </span>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">
                  Foto Keputusan Rapat Musyawarah Desa Tentang Perubahan Aset Desa{' '}
                  <span className="text-red-400">* (Wajib Diunggah)</span>
                </label>

                {uploadingMusdesFoto ? (
                  <div className="p-6 rounded-xl bg-slate-900 border border-orange-500/40 flex items-center justify-center gap-2 text-orange-300">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Mengompresi &amp; memproses foto dokumen Musdes...</span>
                  </div>
                ) : statusChangeForm.fotoKeputusanMusdes ? (
                  <div className="rounded-xl bg-slate-950 border border-emerald-500/40 overflow-hidden">
                    <img
                      src={getPhotoUrl(statusChangeForm.fotoKeputusanMusdes)}
                      alt="Preview Keputusan Rapat Musdes"
                      className="w-full max-h-[220px] object-contain bg-slate-950"
                    />
                    <div className="p-2.5 bg-slate-900/90 border-t border-slate-800 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1.5">
                        <CheckCircle className="w-3.5 h-3.5" />
                        Foto Keputusan Rapat Musdes siap disimpan
                      </span>
                      <div className="flex items-center gap-2">
                        <label className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer">
                          Ganti Foto
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleMusdesFotoUpload(file);
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setStatusChangeForm((prev) => ({ ...prev, fotoKeputusanMusdes: '' }))}
                          className="px-2.5 py-1 rounded-lg bg-red-950/70 hover:bg-red-900 text-red-300 text-[11px] font-semibold cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center p-5 rounded-xl bg-slate-900/80 hover:bg-slate-900 border-2 border-dashed border-orange-500/50 hover:border-orange-400 transition-colors cursor-pointer text-center gap-2">
                    <Camera className="w-7 h-7 text-orange-400" />
                    <div className="font-bold text-orange-200 text-xs">
                      Klik di sini untuk unggah Foto Keputusan Rapat Musyawarah Desa
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Format JPG/PNG — Foto Berita Acara / Keputusan Rapat Musdes tentang perubahan aset desa
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleMusdesFotoUpload(file);
                      }}
                    />
                  </label>
                )}
              </div>

              {/* Upload Foto Terkini Aset (Wajib) */}
              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">
                  Foto Terkini Kondisi Fisik Aset{' '}
                  <span className="text-red-400">* (Wajib Diunggah)</span>
                </label>

                {uploadingTerkiniFoto ? (
                  <div className="p-6 rounded-xl bg-slate-900 border border-emerald-500/40 flex items-center justify-center gap-2 text-emerald-300">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Mengompresi &amp; memproses foto terkini aset...</span>
                  </div>
                ) : statusChangeForm.fotoTerkiniAset ? (
                  <div className="rounded-xl bg-slate-950 border border-emerald-500/40 overflow-hidden">
                    <img
                      src={getPhotoUrl(statusChangeForm.fotoTerkiniAset)}
                      alt="Preview Foto Terkini Aset"
                      className="w-full max-h-[220px] object-contain bg-slate-950"
                    />
                    <div className="p-2.5 bg-slate-900/90 border-t border-slate-800 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1.5">
                        <CheckCircle className="w-3.5 h-3.5" />
                        Foto Terkini Aset siap disimpan
                      </span>
                      <div className="flex items-center gap-2">
                        <label className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer">
                          Ganti Foto
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleTerkiniFotoUpload(file);
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setStatusChangeForm((prev) => ({ ...prev, fotoTerkiniAset: '' }))}
                          className="px-2.5 py-1 rounded-lg bg-red-950/70 hover:bg-red-900 text-red-300 text-[11px] font-semibold cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center p-5 rounded-xl bg-slate-900/80 hover:bg-slate-900 border-2 border-dashed border-emerald-500/50 hover:border-emerald-400 transition-colors cursor-pointer text-center gap-2">
                    <Camera className="w-7 h-7 text-emerald-400" />
                    <div className="font-bold text-emerald-200 text-xs">
                      Klik di sini untuk unggah Foto Terkini Aset
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Format JPG/PNG — Foto kondisi fisik aset saat ini (Baik / Rusak Ringan / Rusak Sedang / Rusak Berat)
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleTerkiniFotoUpload(file);
                      }}
                    />
                  </label>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Catatan / Penjelasan Kondisi Fisik (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={statusChangeForm.catatan}
                  onChange={(e) => setStatusChangeForm((prev) => ({ ...prev, catatan: e.target.value }))}
                  placeholder="Contoh: Kerusakan ringan pada mesin setelah pemeriksaan Musdes bersama BPD..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-white text-xs resize-none focus:border-orange-500 focus:outline-none"
                />
              </div>

              <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isSubmittingStatusChange}
                  onClick={() => setStatusChangeTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={
                    isSubmittingStatusChange ||
                    uploadingMusdesFoto ||
                    uploadingTerkiniFoto ||
                    !statusChangeForm.nomorKeputusanKades.trim() ||
                    !statusChangeForm.fotoKeputusanMusdes.trim() ||
                    !statusChangeForm.fotoTerkiniAset.trim() ||
                    statusChangeForm.kondisiBaru === statusChangeTarget.kondisi
                  }
                  className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold shadow-lg shadow-orange-600/25 flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmittingStatusChange ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <SlidersHorizontal className="w-4 h-4" />
                  )}
                  <span>{isSubmittingStatusChange ? 'Menyimpan Perubahan...' : 'Simpan Perubahan Status Aset'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
