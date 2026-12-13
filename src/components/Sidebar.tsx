import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { NiasBaratLogo } from './NiasBaratLogo';
import { FirestoreQuotaModal } from './FirestoreQuotaModal';
import { AnnouncementReaderModal } from './AnnouncementReaderModal';
import { BroadcastMessageModal } from './BroadcastMessageModal';
import { ClearDesaAsetsModal } from './ClearDesaAsetsModal';
import {
  LayoutDashboard,
  Boxes,
  ArrowRightLeft,
  Building,
  BarChart3,
  Users,
  LogOut,
  Database,
  Bell,
  ShieldCheck,
  Megaphone,
  Trash2,
} from 'lucide-react';

interface SidebarProps {
  onOpenQRScanner?: () => void;
  onClose?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ onOpenQRScanner, onClose }) => {
  const {
    activeTab,
    setActiveTab,
    currentUser,
    logout,
    verifikasiList,
    firestoreQuotaStatus,
    unreadAnnouncementCount,
    pendingVerificationCount,
    pendingAsetVerificationCount,
  } = useApp();

  const [showQuotaModal, setShowQuotaModal] = useState(false);
  const [showAnnounceReader, setShowAnnounceReader] = useState(false);
  const [showBroadcastModal, setShowBroadcastModal] = useState(false);
  const [showClearDesaModal, setShowClearDesaModal] = useState(false);

  // Desa only sees badge for their own pending mutations
  const pendingVerifCount = verifikasiList.filter((v) => {
    if (currentUser?.role === 'admin_desa') {
      return v.desaId === currentUser.desaId && v.status === 'menunggu_verifikasi';
    }
    return v.status === 'menunggu_verifikasi';
  }).length;

  const isSuperAdmin = currentUser?.role === 'super_admin';
  const isAdminOrSuper = currentUser?.role === 'super_admin' || currentUser?.role === 'admin_kecamatan';

  const menuItems: Array<{
    id: string;
    label: string;
    icon: any;
    badge: string | number | null;
    badgeColor?: 'red' | 'amber' | 'emerald';
  }> = [
    {
      id: 'dashboard',
      label: 'DASHBOARD',
      icon: LayoutDashboard,
      badge: isAdminOrSuper && pendingAsetVerificationCount > 0 ? `${pendingAsetVerificationCount} Verif` : null,
      badgeColor: 'amber',
    },
    {
      id: 'aset',
      label: 'DATA ASET',
      icon: Boxes,
      badge: null,
    },
    ...(isAdminOrSuper
      ? [
          {
            id: 'verifikasi_aset',
            label: 'VERIFIKASI ASET',
            icon: ShieldCheck,
            badge: pendingAsetVerificationCount > 0 ? pendingAsetVerificationCount : null,
            badgeColor: 'amber' as const,
          },
        ]
      : []),
    {
      id: 'verifikasi',
      label: 'MUTASI ASET',
      icon: ArrowRightLeft,
      badge: pendingVerifCount > 0 ? pendingVerifCount : null,
    },
    {
      id: 'desa_info',
      label: 'PROFIL & KANTOR',
      icon: Building,
      badge: currentUser?.role === 'admin_desa' ? null : 'Camat/Desa',
    },
    {
      id: 'laporan',
      label: currentUser?.role === 'admin_desa' ? 'REKAP ASET DESA' : 'REKAP ANTAR DESA',
      icon: BarChart3,
      badge: null,
    },
    ...(isAdminOrSuper
      ? [
          {
            id: 'users',
            label: 'PENGGUNA',
            icon: Users,
            badge: isSuperAdmin ? 'Super' : 'Admin',
          },
        ]
      : []),
  ];

  const handleItemClick = (item: typeof menuItems[0]) => {
    if (item.id === 'broadcast_msg') {
      if (!isAdminOrSuper) return;
      setShowBroadcastModal(true);
      if (onClose) {
        onClose();
      }
      return;
    }
    setActiveTab(item.id);
    if (onClose) {
      onClose();
    }
  };

  return (
    <>
      <aside className="w-64 lg:w-72 shrink-0 bg-[#153422] text-white flex flex-col justify-between p-4 h-full overflow-y-auto border-r border-[#1e4830] select-none relative shadow-2xl md:shadow-none">
        <div className="space-y-4">
          {/* Header Brand */}
          <div className="flex items-center justify-between gap-2 px-1 py-1">
            <div className="flex items-center gap-3 min-w-0">
              <NiasBaratLogo size={40} />
              <div className="min-w-0">
                <h1 className="text-sm font-extrabold tracking-wider text-white uppercase leading-tight truncate">
                  {currentUser?.role === 'admin_desa'
                    ? (currentUser.desaName || 'ADMIN DESA')
                    : currentUser?.role === 'super_admin'
                    ? 'SUPER ADMIN'
                    : currentUser?.role === 'inspektorat'
                    ? 'INSPEKTORAT / PEMANTAU'
                    : 'ADMIN KECAMATAN'}
                </h1>
                <p className="text-[11px] text-emerald-200/70 font-medium truncate">
                  Kec. Sirombu — Nias Barat
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Quick Broadcast Button for Admins */}
              {isAdminOrSuper && (
                <button
                  type="button"
                  onClick={() => setShowBroadcastModal(true)}
                  className="p-2 rounded-xl border border-emerald-500/60 bg-emerald-600/30 text-emerald-200 hover:bg-emerald-500 hover:text-white transition-all cursor-pointer shadow-sm"
                  title="Kirim Pesan Siaran ke Semua User / Desa"
                >
                  <Megaphone className="w-4 h-4" />
                </button>
              )}

              {/* Notification Bell with Blinking Indicator */}
              <button
                type="button"
                onClick={() => setShowAnnounceReader(true)}
                className={`relative p-2 rounded-xl border transition-all cursor-pointer ${
                  unreadAnnouncementCount > 0
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/60 shadow-md shadow-amber-500/20 hover:bg-amber-500/30'
                    : 'bg-emerald-900/40 text-emerald-300 border-emerald-700/40 hover:bg-emerald-800/50 hover:text-white'
                }`}
                title={
                  unreadAnnouncementCount > 0
                    ? `Ada ${unreadAnnouncementCount} pengumuman baru dari Super Admin (Klik untuk baca)`
                    : 'Pemberitahuan & Pengumuman'
                }
              >
                <Bell className={`w-4 h-4 ${unreadAnnouncementCount > 0 ? 'text-amber-300 animate-bounce' : ''}`} />
                {unreadAnnouncementCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 flex h-4.5 w-4.5 items-center justify-center">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                    <span className="relative inline-flex items-center justify-center rounded-full h-4.5 w-4.5 bg-red-600 text-[9px] font-black text-white shadow-sm">
                      {unreadAnnouncementCount}
                    </span>
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1.5 pt-2">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => handleItemClick(item)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-white text-slate-900 shadow-md font-bold'
                      : 'text-emerald-100/90 hover:bg-emerald-800/40 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-slate-900' : 'text-emerald-200/80'
                      }`}
                    />
                    <span>{item.label}</span>
                  </div>

                  {item.badge !== null && (
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                        isActive
                          ? 'bg-emerald-600 text-white'
                          : item.badgeColor === 'amber'
                          ? 'bg-amber-500 text-slate-950 font-black'
                          : typeof item.badge === 'number'
                          ? 'bg-red-500 text-white'
                          : 'bg-emerald-800 text-emerald-200'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            {isSuperAdmin && (
              <div className="pt-2 mt-2 border-t border-[#1e4830]/80">
                <button
                  type="button"
                  onClick={() => {
                    setShowClearDesaModal(true);
                    if (onClose) onClose();
                  }}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-semibold text-red-200 bg-red-950/40 hover:bg-red-900/60 hover:text-white border border-red-500/30 transition-all cursor-pointer"
                  title="Khusus Super Admin: Hapus & kosongkan seluruh data aset dalam 1 desa sekaligus"
                >
                  <div className="flex items-center gap-3">
                    <Trash2 className="w-4 h-4 shrink-0 text-red-400" />
                    <span>KOSONGKAN ASET DESA</span>
                  </div>
                  <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-red-600/80 text-white">
                    Super
                  </span>
                </button>
              </div>
            )}
          </nav>
        </div>



        {/* Bottom Section - User Info */}
        <div className="pt-4 border-t border-[#1e4830]">
          <div className="px-1 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">
                {currentUser?.name || 'Administrator Desa'}
              </div>
              <div className="text-[11px] text-emerald-300/70 font-medium capitalize truncate">
                {currentUser?.role === 'super_admin'
                  ? 'Super Admin'
                  : currentUser?.role === 'admin_kecamatan'
                  ? 'Admin Kecamatan'
                  : currentUser?.role === 'inspektorat'
                  ? 'Inspektorat / Pemantau (Hanya Lihat)'
                  : 'Admin Desa'}
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="p-1.5 rounded-lg text-emerald-300 hover:text-red-300 hover:bg-red-950/40 transition-colors cursor-pointer shrink-0"
              title="Keluar dari akun"
              aria-label="Keluar"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>


      {/* Modal Kuota Langsung Google Cloud Firestore (Khusus Super Admin) */}
      {isSuperAdmin && (
        <FirestoreQuotaModal
          isOpen={showQuotaModal}
          onClose={() => setShowQuotaModal(false)}
        />
      )}

      {/* Modal Pembaca Pengumuman Resmi untuk Semua User/Desa */}
      <AnnouncementReaderModal
        isOpen={showAnnounceReader}
        onClose={() => setShowAnnounceReader(false)}
        onOpenBroadcast={isAdminOrSuper ? () => setShowBroadcastModal(true) : undefined}
      />

      {/* Modal Pusat Kirim Pesan Siaran ke Semua User (Khusus Super Admin & Admin Kecamatan) */}
      {isAdminOrSuper && (
        <BroadcastMessageModal
          isOpen={showBroadcastModal}
          onClose={() => setShowBroadcastModal(false)}
        />
      )}

      {/* Modal Kosongkan Data Aset 1 Desa Sekaligus (Khusus Super Admin) */}
      {isSuperAdmin && (
        <ClearDesaAsetsModal
          isOpen={showClearDesaModal}
          onClose={() => setShowClearDesaModal(false)}
        />
      )}
    </>
  );
};
