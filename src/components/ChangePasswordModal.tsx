import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { fileToCompressedDataUrl } from '../utils/imageCompressor';
import { getPhotoUrl, handlePhotoError } from '../utils/photoUrl';
import {
  X,
  KeyRound,
  Lock,
  Mail,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Camera,
  Trash2,
  UserRound,
} from 'lucide-react';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({ isOpen, onClose }) => {
  const { currentUser, changeOwnPassword, updateOwnPhoto } = useApp();

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [photoStatusMsg, setPhotoStatusMsg] = useState('');
  const [photoErrorMsg, setPhotoErrorMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowOld(false);
      setShowNew(false);
      setShowConfirm(false);
      setError('');
      setSuccessMsg('');
      setPhotoStatusMsg('');
      setPhotoErrorMsg('');
    }
  }, [isOpen]);

  if (!isOpen || !currentUser) return null;

  const handlePhotoFileChange = async (file: File) => {
    setPhotoErrorMsg('');
    setPhotoStatusMsg('');
    setIsUploadingPhoto(true);
    try {
      const compressed = await fileToCompressedDataUrl(file, 480, 480, 0.82);
      const res = await updateOwnPhoto(compressed);
      if (!res.success) {
        setPhotoErrorMsg(res.message || 'Gagal menyimpan foto petugas.');
      } else {
        setPhotoStatusMsg(res.message || 'Foto petugas penginput berhasil diperbarui.');
      }
    } catch {
      setPhotoErrorMsg('Gagal memproses file foto. Pastikan file berupa gambar JPG/PNG yang valid.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    setPhotoErrorMsg('');
    setPhotoStatusMsg('');
    setIsUploadingPhoto(true);
    try {
      const res = await updateOwnPhoto('');
      if (!res.success) {
        setPhotoErrorMsg(res.message || 'Gagal menghapus foto petugas.');
      } else {
        setPhotoStatusMsg(res.message || 'Foto petugas penginput dihapus.');
      }
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!oldPassword.trim()) {
      setError('Kata sandi lama wajib diisi.');
      return;
    }
    if (newPassword.trim().length < 4) {
      setError('Kata sandi baru minimal 4 karakter.');
      return;
    }
    if (newPassword.trim() !== confirmPassword.trim()) {
      setError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setIsSaving(true);
    try {
      const res = await changeOwnPassword(oldPassword, newPassword);
      if (!res.success) {
        setError(res.message || 'Gagal memperbarui kata sandi.');
        return;
      }
      setSuccessMsg(res.message || 'Kata sandi berhasil diperbarui.');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        onClose();
      }, 1500);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-[#0E1526] border border-emerald-500/40 rounded-2xl max-w-md w-full p-6 shadow-2xl relative text-slate-100 max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          disabled={isSaving || isUploadingPhoto}
          className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Bagian Upload / Ubah Foto Admin */}
        <div className="mt-5 mb-4 p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2.5">
          <div className="flex items-center gap-3.5">
            <div
              className={`w-16 h-16 rounded-full shrink-0 overflow-hidden flex items-center justify-center ${
                currentUser.fotoPetugas
                  ? 'border-2 border-emerald-400/70 bg-slate-950 shadow-md'
                  : 'border-2 border-dashed border-emerald-500/50 bg-slate-950 text-emerald-300/80'
              }`}
            >
              {isUploadingPhoto ? (
                <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
              ) : currentUser.fotoPetugas ? (
                <img
                  src={getPhotoUrl(currentUser.fotoPetugas)}
                  alt="Foto Admin"
                  onError={handlePhotoError}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center leading-none">
                  <UserRound className="w-6 h-6" />
                  <span className="text-[8px] font-bold uppercase mt-0.5 text-slate-400">Foto</span>
                </div>
              )}
            </div>

            <div className="flex-1 min-w-0 space-y-1.5">
              <div>
                <div className="text-xs font-bold text-white">Foto Admin</div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3 py-1.5 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                  <Camera className="w-3.5 h-3.5" />
                  <span>{currentUser.fotoPetugas ? 'Ubah Foto' : 'Unggah Foto'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={isUploadingPhoto}
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        handlePhotoFileChange(file);
                        e.target.value = '';
                      }
                    }}
                  />
                </label>

                {currentUser.fotoPetugas && (
                  <button
                    type="button"
                    disabled={isUploadingPhoto}
                    onClick={handleRemovePhoto}
                    className="px-2.5 py-1.5 rounded-lg bg-red-950/70 hover:bg-red-900 border border-red-500/30 text-red-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {photoErrorMsg && (
            <div className="p-2 rounded-lg bg-red-950/80 border border-red-500/40 text-red-200 text-[11px] flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-400" />
              <span>{photoErrorMsg}</span>
            </div>
          )}

          {photoStatusMsg && (
            <div className="p-2 rounded-lg bg-emerald-950/80 border border-emerald-500/40 text-emerald-200 text-[11px] flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
              <span>{photoStatusMsg}</span>
            </div>
          )}
        </div>

        <div className="mb-4 p-3 rounded-xl bg-amber-950/35 border border-amber-500/30 text-[11px] text-amber-200 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            ID / Alamat Email login bersifat tetap dan dikunci oleh sistem. Anda hanya dapat mengubah kata sandi akun Anda.
          </div>
        </div>

        {error && (
          <div className="mb-3 p-2.5 rounded-xl bg-red-950/80 border border-red-500/50 text-red-200 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-3 p-2.5 rounded-xl bg-emerald-950/80 border border-emerald-500/50 text-emerald-200 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          {/* Locked Email Field */}
          <div>
            <label className="block font-semibold text-slate-300 mb-1 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                ID / Alamat Email Login
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-400">
                <Lock className="w-3 h-3" /> Terkunci
              </span>
            </label>
            <input
              type="email"
              value={currentUser.email}
              disabled
              readOnly
              className="w-full bg-slate-900/60 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-400 font-mono cursor-not-allowed select-all"
            />
          </div>

          {/* Old Password */}
          <div>
            <label className="block font-semibold text-slate-300 mb-1">
              Kata Sandi Lama *
            </label>
            <div className="relative">
              <input
                type={showOld ? 'text' : 'password'}
                required
                value={oldPassword}
                onChange={(e) => {
                  setOldPassword(e.target.value);
                  setError('');
                }}
                placeholder="Masukkan kata sandi saat ini"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-3.5 pr-10 py-2.5 text-white font-mono focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowOld((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                tabIndex={-1}
              >
                {showOld ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* New Password */}
          <div>
            <label className="block font-semibold text-slate-300 mb-1">
              Kata Sandi Baru *
            </label>
            <div className="relative">
              <input
                type={showNew ? 'text' : 'password'}
                required
                minLength={4}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setError('');
                }}
                placeholder="Minimal 4 karakter"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-3.5 pr-10 py-2.5 text-white font-mono focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                tabIndex={-1}
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Confirm New Password */}
          <div>
            <label className="block font-semibold text-slate-300 mb-1">
              Konfirmasi Kata Sandi Baru *
            </label>
            <div className="relative">
              <input
                type={showConfirm ? 'text' : 'password'}
                required
                minLength={4}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setError('');
                }}
                placeholder="Ulangi kata sandi baru"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-3.5 pr-10 py-2.5 text-white font-mono focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                tabIndex={-1}
              >
                {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={isSaving || isUploadingPhoto}
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer disabled:opacity-50"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={isSaving || isUploadingPhoto}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shadow-lg shadow-emerald-600/20 flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
              <span>{isSaving ? 'Menyimpan...' : 'Simpan Kata Sandi'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
