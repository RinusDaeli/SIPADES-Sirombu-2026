import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { formatRupiah } from '../utils/reportGenerator';
import { isAsetLockedByVerification } from '../utils/verificationHelper';
import {
  AlertTriangle,
  Building,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';

interface ClearDesaAsetsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDesaId?: string;
  onSuccess?: (message: string) => void;
}

export const ClearDesaAsetsModal: React.FC<ClearDesaAsetsModalProps> = ({
  isOpen,
  onClose,
  initialDesaId,
  onSuccess,
}) => {
  const {
    currentUser,
    desas,
    asets,
    verifikasiList,
    pengesahanList,
    deleteAllAsetsByDesa,
  } = useApp();

  const [selectedDesaId, setSelectedDesaId] = useState<string>('');
  const [clearVerifikasi, setClearVerifikasi] = useState<boolean>(true);
  const [confirmText, setConfirmText] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [resultFeedback, setResultFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const desaStats = useMemo(() => {
    return desas.map((d) => {
      const desaAsets = asets.filter((a) => a.desaId === d.id);
      const aktifAsets = desaAsets.filter((a) => a.status !== 'terhapus');
      const verifiedCount = desaAsets.filter((a) =>
        isAsetLockedByVerification(a, verifikasiList, pengesahanList)
      ).length;
      const totalNilai = aktifAsets.reduce(
        (sum, a) => sum + (Number(a.nilaiPerolehan) || 0),
        0
      );
      const verifCount = verifikasiList.filter(
        (v) => v.desaId === d.id || v.asetSnapshot?.desaId === d.id
      ).length;
      const pengesahanCount = pengesahanList.filter((p) => p.desaId === d.id).length;

      return {
        desa: d,
        totalCount: desaAsets.length,
        aktifCount: aktifAsets.length,
        verifiedCount,
        totalNilai,
        verifCount,
        pengesahanCount,
      };
    });
  }, [desas, asets, verifikasiList, pengesahanList]);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmText('');
    setResultFeedback(null);
    setClearVerifikasi(true);
    if (initialDesaId && desas.some((d) => d.id === initialDesaId)) {
      setSelectedDesaId(initialDesaId);
    } else {
      const firstWithData = desaStats.find((s) => s.totalCount > 0);
      setSelectedDesaId(firstWithData?.desa.id || desas[0]?.id || '');
    }
  }, [isOpen, initialDesaId, desas, desaStats]);

  if (!isOpen || currentUser?.role !== 'super_admin') {
    return null;
  }

  const activeStat = desaStats.find((s) => s.desa.id === selectedDesaId) || null;
  const hasVerifiedAssets = Boolean(activeStat && activeStat.verifiedCount > 0);
  const hasAnyTargetData = Boolean(
    activeStat &&
      (activeStat.totalCount > 0 ||
        (clearVerifikasi && (activeStat.verifCount > 0 || activeStat.pengesahanCount > 0)))
  );
  const isConfirmed = confirmText.trim().toUpperCase() === 'KOSONGKAN';

  const handleExecute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDesaId || !isConfirmed || isProcessing || !hasAnyTargetData) return;

    if (hasVerifiedAssets) {
      setResultFeedback({
        type: 'error',
        text: `Penghapusan ditolak! Terdapat ${activeStat?.verifiedCount || 0} aset di ${activeStat?.desa.name || 'desa ini'} yang sudah diverifikasi/disahkan. Batalkan pengesahan seluruh aset tersebut terlebih dahulu sebelum mengosongkan data desa.`,
      });
      return;
    }

    setIsProcessing(true);
    setResultFeedback(null);
    try {
      const res = await deleteAllAsetsByDesa(selectedDesaId, { clearVerifikasi });
      if (res.success) {
        setConfirmText('');
        setResultFeedback({ type: 'success', text: res.message });
        if (onSuccess) onSuccess(res.message);
      } else {
        setResultFeedback({ type: 'error', text: res.message });
      }
    } catch (err: any) {
      setResultFeedback({
        type: 'error',
        text: err?.message || 'Terjadi kesalahan saat mengosongkan data aset desa.',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[#0E1526] border border-red-500/50 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative text-slate-100 animate-scale-up max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          disabled={isProcessing}
          onClick={onClose}
          className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
          aria-label="Tutup"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-start gap-3 mb-4 pr-8">
          <span className="p-3 rounded-xl bg-red-500/20 border border-red-500/40 text-red-400 shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </span>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base sm:text-lg font-bold text-white">
                Kosongkan Data Aset 1 Desa
              </h3>
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-red-600/30 border border-red-500/50 text-red-200">
                Khusus Super Admin
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Menghapus dan mengosongkan seluruh data aset dalam 1 desa terpilih jika seluruh asetnya belum diverifikasi/disahkan.
            </p>
          </div>
        </div>

        <form onSubmit={handleExecute} className="space-y-4">
          {/* Pilih Desa */}
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5 flex items-center gap-1.5">
              <Building className="w-3.5 h-3.5 text-amber-400" />
              Pilih Desa yang Akan Dikosongkan:
            </label>
            <select
              value={selectedDesaId}
              disabled={isProcessing}
              onChange={(e) => {
                setSelectedDesaId(e.target.value);
                setConfirmText('');
                setResultFeedback(null);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-red-500 focus:outline-none text-xs sm:text-sm text-white font-medium"
            >
              {desaStats.map((item) => (
                <option key={item.desa.id} value={item.desa.id}>
                  {item.desa.name} — {item.totalCount} Aset
                  {item.totalCount > 0 ? ` (${formatRupiah(item.totalNilai)})` : ' (Kosong)'}
                  {item.verifiedCount > 0 ? ` • ${item.verifiedCount} Terverifikasi` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Ringkasan Data Desa Terpilih */}
          {activeStat && (
            <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-700/80 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Nama Desa:</span>
                <span className="font-bold text-white">
                  {activeStat.desa.name}{' '}
                  <span className="text-slate-400 font-mono text-[11px]">
                    ({activeStat.desa.code || '-'})
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Total Data Aset:</span>
                <span
                  className={`font-bold font-mono ${
                    activeStat.totalCount > 0 ? 'text-red-300' : 'text-emerald-400'
                  }`}
                >
                  {activeStat.totalCount} Item ({activeStat.aktifCount} Aktif)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Aset Sudah Diverifikasi / Disahkan:</span>
                <span
                  className={`font-bold font-mono ${
                    activeStat.verifiedCount > 0 ? 'text-amber-300' : 'text-emerald-400'
                  }`}
                >
                  {activeStat.verifiedCount} Item
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Total Nilai Perolehan:</span>
                <span className="font-bold font-mono text-emerald-400">
                  {formatRupiah(activeStat.totalNilai)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Riwayat Mutasi & Pengesahan:</span>
                <span className="font-mono text-slate-300">
                  {activeStat.verifCount} Mutasi, {activeStat.pengesahanCount} Pengesahan
                </span>
              </div>
            </div>
          )}

          {/* Blokir jika masih ada aset terverifikasi / disahkan */}
          {hasVerifiedAssets ? (
            <div className="p-3.5 rounded-xl bg-amber-950/60 border border-amber-500/50 text-amber-100 text-xs flex items-start gap-2.5 leading-relaxed">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <strong className="text-amber-300 block mb-0.5">
                  Penghapusan Ditolak — Terdapat {activeStat?.verifiedCount} Aset Sudah Diverifikasi/Disahkan
                </strong>
                Super Admin baru dapat mengosongkan data aset desa ini jika seluruh data asetnya belum diverifikasi/disahkan. Silakan batalkan pengesahan seluruh aset tersebut terlebih dahulu melalui menu Data Aset atau Verifikasi Aset.
              </div>
            </div>
          ) : (
            <>
              {/* Opsi bersihkan mutasi & pengesahan */}
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-900/60 border border-slate-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={clearVerifikasi}
                  disabled={isProcessing}
                  onChange={(e) => setClearVerifikasi(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-slate-600 text-red-600 focus:ring-red-500 bg-slate-800"
                />
                <span className="text-xs text-slate-300 leading-relaxed">
                  Kosongkan juga riwayat permohonan mutasi, penghapusan, dan pengesahan laporan tahunan milik desa ini agar desa dapat memulai input ulang dari nol.
                </span>
              </label>

              {/* Peringatan keras */}
              <div className="p-3.5 rounded-xl bg-red-950/50 border border-red-500/40 text-red-200 text-xs flex items-start gap-2.5 leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-red-100 block mb-0.5">Peringatan Penghapusan Permanen</strong>
                  Seluruh aset desa terpilih yang belum diverifikasi beserta berkas fotonya akan dihapus permanen dari perangkat ini dan server cPanel. Data 24 desa lainnya tetap aman dan tidak tersentuh.
                </div>
              </div>

              {/* Input Konfirmasi */}
              {hasAnyTargetData ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Ketik <span className="font-mono font-black text-red-400">KOSONGKAN</span> untuk mengonfirmasi:
                  </label>
                  <input
                    type="text"
                    value={confirmText}
                    disabled={isProcessing}
                    onChange={(e) => setConfirmText(e.target.value)}
                    placeholder="Ketik KOSONGKAN di sini..."
                    autoComplete="off"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-red-500/40 focus:border-red-400 focus:outline-none text-sm font-mono text-white placeholder:text-slate-600"
                  />
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Data aset dan riwayat untuk desa ini sudah kosong (0 aset).</span>
                </div>
              )}
            </>
          )}

          {/* Feedback */}
          {resultFeedback && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                resultFeedback.type === 'success'
                  ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                  : 'bg-red-950/60 border-red-500/50 text-red-200'
              }`}
            >
              {resultFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              )}
              <span>{resultFeedback.text}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
            <button
              type="button"
              disabled={isProcessing}
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={!hasAnyTargetData || hasVerifiedAssets || !isConfirmed || isProcessing}
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-red-600/30 disabled:shadow-none transition-all cursor-pointer disabled:cursor-not-allowed"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Mengosongkan & Sinkron...</span>
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4" />
                  <span>Kosongkan Seluruh Aset Desa</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
