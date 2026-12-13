import { Aset, Desa, KecamatanProfile, PengesahanLaporan, PermohonanVerifikasi, SystemAnnouncement, User } from '../types';

export const STORAGE_KEY_CPANEL_ENDPOINT = 'SIPADES_CPANEL_ENDPOINT';

export function getCpanelEndpoint(): string {
  if (typeof window !== 'undefined') {
    // If running on domain sipadessirombu.my.id (production on cPanel)
    if (window.location.hostname.includes('sipadessirombu')) {
      return '/cpanel-api.php';
    }
    const saved = localStorage.getItem(STORAGE_KEY_CPANEL_ENDPOINT);
    if (saved && saved.trim()) {
      return saved.trim();
    }
  }
  return 'https://sipadessirombu.my.id/cpanel-api.php';
}

export interface CpanelDatabase {
  asets: Aset[];
  desas?: Desa[];
  users?: User[];
  verifikasiList?: PermohonanVerifikasi[];
  pengesahanList?: PengesahanLaporan[];
  kecamatanProfile?: KecamatanProfile;
  announcements?: SystemAnnouncement[];
  deletedAnnouncementIds?: string[];
  announcementUpdatedAt?: string;
  deletedIds?: string[];
  updatedAt?: string;
}

function sanitizeAsetForCpanel(aset: Aset): Record<string, any> {
  const cleanAset: Record<string, any> = { ...aset };
  if (Array.isArray(cleanAset.fotoAset)) {
    cleanAset.fotoAset = cleanAset.fotoAset.filter(
      (p: any) =>
        typeof p === 'string' &&
        (p.startsWith('/uploads/') || p.startsWith('http') || p.startsWith('data:image/'))
    );
  } else if (cleanAset.fotoAset === undefined || cleanAset.fotoAset === null) {
    cleanAset.fotoAset = [];
  }

  if (typeof cleanAset.fotoBast === 'string') {
    if (
      !cleanAset.fotoBast.startsWith('/uploads/') &&
      !cleanAset.fotoBast.startsWith('http') &&
      !cleanAset.fotoBast.startsWith('data:image/')
    ) {
      cleanAset.fotoBast = '';
    }
  } else {
    cleanAset.fotoBast = '';
  }

  return cleanAset;
}

export async function pingCpanel(customUrl?: string): Promise<{
  success: boolean;
  message: string;
  totalAset?: number;
  totalUnit?: number;
  activeAset?: number;
  deletedCount?: number;
  pendingVerifikasi?: number;
  announcementCount?: number;
  announcementUpdatedAt?: string;
  updatedAt?: string;
}> {
  const targetEndpoint = (customUrl && customUrl.trim()) || getCpanelEndpoint();
  const isProd = typeof window !== 'undefined' && window.location.hostname.includes('sipadessirombu');

  // If in dev preview, try server-to-server proxy first to bypass CORS/WAF
  if (!isProd) {
    try {
      const proxyRes = await fetch('/api/cpanel/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetEndpoint }),
        cache: 'no-store',
      });
      if (proxyRes.ok) {
        const pData = await proxyRes.json();
        if (pData && pData.success) {
          return {
            success: true,
            message: pData.message || 'Koneksi cPanel Web Hosting SIPADES Berhasil!',
            totalAset: pData.totalAset ?? pData.totalUnit ?? 0,
            totalUnit: pData.totalUnit ?? pData.totalAset ?? 0,
            activeAset: pData.activeAset ?? pData.totalAset ?? 0,
            deletedCount: pData.deletedCount ?? 0,
            pendingVerifikasi: pData.pendingVerifikasi,
            announcementCount: pData.announcementCount,
            announcementUpdatedAt: pData.announcementUpdatedAt,
            updatedAt: pData.updatedAt,
          };
        }
      }
    } catch {
      // fallback to direct fetch
    }
  }

  try {
    const sep = targetEndpoint.includes('?') ? '&' : '?';
    const res = await fetch(`${targetEndpoint}${sep}action=ping&_t=${Date.now()}`, {
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return {
      success: data.status === 'success',
      message: data.message || 'Koneksi cPanel berhasil',
      totalAset: data.totalAset ?? data.totalUnit ?? 0,
      totalUnit: data.totalUnit ?? data.totalAset ?? 0,
      activeAset: data.activeAset ?? data.totalAset ?? 0,
      deletedCount: data.deletedCount ?? 0,
      pendingVerifikasi: data.pendingVerifikasi,
      announcementCount: data.announcementCount,
      announcementUpdatedAt: data.announcementUpdatedAt,
      updatedAt: data.updatedAt,
    };
  } catch (err: any) {
    return {
      success: false,
      message: `Gagal tersambung ke cPanel: ${err.message || 'Periksa jaringan'}`,
    };
  }
}

export async function fetchCpanelData(light: boolean = false, force: boolean = false): Promise<CpanelDatabase | null> {
  const lightParam = light ? '&light=1' : '';
  const forceParam = force ? '&force=1' : '';
  const isProd = typeof window !== 'undefined' && window.location.hostname.includes('sipadessirombu');

  // On production domain, direct same-origin cpanel-api.php is authoritative
  if (isProd) {
    try {
      const ep = getCpanelEndpoint();
      const res = await fetch(`${ep}?action=data${lightParam}&_t=${Date.now()}`, {
        cache: 'no-store',
        headers: {
          Accept: 'application/json, text/plain, */*',
        },
      });
      if (res.ok) {
        const data = await res.json();
        if (
          data &&
          Array.isArray(data.asets) &&
          (data.asets.length > 0 ||
            (Array.isArray(data.deletedIds) && data.deletedIds.length > 0) ||
            (Array.isArray(data.desas) && data.desas.length > 0) ||
            (Array.isArray(data.announcements) && data.announcements.length > 0))
        ) {
          return data as CpanelDatabase;
        }
      }
    } catch (err) {
      console.warn('[cPanel Service] Direct prod fetch note:', err);
    }
  }

  // In dev preview (or fallback): server-to-server proxy (bypasses browser CORS & LiteSpeed WAF)
  try {
    const proxyRes = await fetch(`/api/cpanel/data?_t=${Date.now()}${forceParam}`, { cache: 'no-store' });
    if (proxyRes.ok) {
      const data = await proxyRes.json();
      if (
        data &&
        Array.isArray(data.asets) &&
        (data.asets.length > 0 ||
          (Array.isArray(data.deletedIds) && data.deletedIds.length > 0) ||
          (Array.isArray(data.desas) && data.desas.length > 0) ||
          (Array.isArray(data.announcements) && data.announcements.length > 0))
      ) {
        return data as CpanelDatabase;
      }
    }
  } catch (err) {
    console.warn('[cPanel Service] Server cPanel proxy note:', err);
  }

  // Direct cross-origin fetch fallback
  if (!isProd) {
    try {
      const ep = getCpanelEndpoint();
      const res = await fetch(`${ep}?action=data${lightParam}&_t=${Date.now()}`, {
        cache: 'no-store',
        headers: {
          Accept: 'application/json, text/plain, */*',
        },
      });
      if (res.ok) {
        const data = await res.json();
        if (
          data &&
          Array.isArray(data.asets) &&
          (data.asets.length > 0 ||
            (Array.isArray(data.deletedIds) && data.deletedIds.length > 0) ||
            (Array.isArray(data.desas) && data.desas.length > 0))
        ) {
          return data as CpanelDatabase;
        }
      }
    } catch (err) {
      console.warn('[cPanel Service] Direct fetch note:', err);
    }
  }

  // Fallback to local server database
  try {
    const localRes = await fetch('/api/data', { cache: 'no-store' });
    if (localRes.ok) {
      const cType = localRes.headers.get('content-type');
      if (cType && cType.includes('application/json')) {
        const localData = await localRes.json();
        if (
          localData &&
          Array.isArray(localData.asets) &&
          (localData.asets.length > 0 ||
            (Array.isArray(localData.deletedIds) && localData.deletedIds.length > 0) ||
            (Array.isArray(localData.desas) && localData.desas.length > 0))
        ) {
          return localData as CpanelDatabase;
        }
      }
    }
  } catch (err) {
    console.warn('[cPanel Service] Local proxy note:', err);
  }

  return null;
}

export async function saveAsetToCpanel(aset: Aset): Promise<boolean> {
  const cleanAset = sanitizeAsetForCpanel(aset);
  const isProd = typeof window !== 'undefined' && window.location.hostname.includes('sipadessirombu');

  // 1. Direct browser fetch if on production domain
  if (isProd) {
    try {
      const ep = getCpanelEndpoint();
      const res = await fetch(`${ep}?action=save_aset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cleanAset),
      });
      if (res.ok) {
        try {
          const data = await res.json();
          if (!data || data.status === 'success' || data.success) return true;
        } catch {
          return true;
        }
      }
    } catch (err) {
      console.warn('[cPanel Service] Direct save notice:', err);
    }
  }

  // 2. Server proxy fallback (bypasses browser CORS & ModSecurity)
  try {
    const proxyRes = await fetch('/api/cpanel/save_aset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cleanAset),
    });
    if (proxyRes.ok) {
      try {
        const pData = await proxyRes.json();
        if (pData && pData.success !== false) return true;
      } catch {
        return true;
      }
    }
  } catch (proxyErr) {
    console.warn('[cPanel Service] Proxy save notice:', proxyErr);
  }

  // 3. Direct cross-origin fallback when running outside cPanel without working local proxy
  if (!isProd) {
    try {
      const ep = getCpanelEndpoint();
      const res = await fetch(`${ep}?action=save_aset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cleanAset),
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (!data || data.status === 'success' || data.success) return true;
      }
    } catch {}
  }

  return false;
}

async function postBatchChunkToCpanel(
  cleanAsets: Record<string, any>[],
  extra?: Partial<CpanelDatabase>
): Promise<{ success: boolean; totalAset?: number; message?: string }> {
  const bodyPayload: Record<string, any> = {
    ...(extra || {}),
    asets: cleanAsets,
  };
  const isProd = typeof window !== 'undefined' && window.location.hostname.includes('sipadessirombu');

  // 1. On production domain, post batch_sync directly to cpanel-api.php
  if (isProd) {
    try {
      const ep = getCpanelEndpoint();
      const res = await fetch(`${ep}?action=batch_sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: bodyPayload }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.status === 'success') {
          return {
            success: true,
            totalAset: data?.totalAset,
            message: data?.message,
          };
        }
      }
    } catch (err) {
      console.warn('[cPanel Service] Direct batch_sync notice:', err);
    }
  }

  // 2. In dev (or fallback), post via local server proxy /api/cpanel/batch_sync
  try {
    const proxyRes = await fetch('/api/cpanel/batch_sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: bodyPayload }),
    });
    if (proxyRes.ok) {
      const data = await proxyRes.json();
      if (data && (data.status === 'success' || data.success)) {
        return {
          success: true,
          totalAset: data.totalAset,
          message: data.message,
        };
      }
    }
  } catch (proxyErr) {
    console.warn('[cPanel Service] Proxy batch_sync notice:', proxyErr);
  }

  // 3. Fallback direct batch_sync if proxy unavailable
  if (!isProd) {
    try {
      const ep = getCpanelEndpoint();
      const res = await fetch(`${ep}?action=batch_sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: bodyPayload }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.status === 'success') {
          return {
            success: true,
            totalAset: data?.totalAset,
            message: data?.message,
          };
        }
      }
    } catch {}
  }

  return { success: false, message: 'Gagal sinkronisasi batch ke cPanel' };
}

export async function saveBatchToCpanel(
  asets: Aset[],
  extra?: Partial<CpanelDatabase>
): Promise<{ success: boolean; totalAset?: number; message?: string; failedIds?: string[] }> {
  if ((!asets || asets.length === 0) && !extra) {
    return { success: true };
  }

  const cleanAsets = (asets || []).map(sanitizeAsetForCpanel);
  const fullJsonLen = JSON.stringify({ ...(extra || {}), asets: cleanAsets }).length;

  // For single item or compact batch (< 450KB), try atomic single batch_sync first
  if (cleanAsets.length <= 1 || fullJsonLen < 450000) {
    const directRes = await postBatchChunkToCpanel(cleanAsets, extra);
    if (directRes.success) {
      return directRes;
    }
    if (cleanAsets.length === 1 && asets[0]) {
      const ok = await saveAsetToCpanel(asets[0]);
      if (ok) return { success: true, message: 'Aset disinkronkan ke cPanel' };
      return { success: false, failedIds: [asets[0].id], message: directRes.message };
    }
  }

  // Large or multi-unit photo batch: split into safe chunks (< 450KB each) so cPanel/ModSecurity never rejects oversized POSTs
  const chunks: Aset[][] = [];
  let curChunk: Aset[] = [];
  let curSize = 0;

  for (let i = 0; i < asets.length; i++) {
    const raw = asets[i];
    const clean = cleanAsets[i];
    const itemSize = JSON.stringify(clean).length;
    if (curChunk.length > 0 && (curSize + itemSize > 400000 || curChunk.length >= 10)) {
      chunks.push(curChunk);
      curChunk = [];
      curSize = 0;
    }
    curChunk.push(raw);
    curSize += itemSize;
  }
  if (curChunk.length > 0) chunks.push(curChunk);
  if (chunks.length === 0 && extra) {
    return postBatchChunkToCpanel([], extra);
  }

  const failedIds: string[] = [];
  let lastTotalAset: number | undefined;

  for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
    const chunkRaw = chunks[cIdx];
    const chunkClean = chunkRaw.map(sanitizeAsetForCpanel);
    const chunkRes = await postBatchChunkToCpanel(chunkClean, cIdx === 0 ? extra : undefined);
    if (chunkRes.success) {
      if (typeof chunkRes.totalAset === 'number') lastTotalAset = chunkRes.totalAset;
      continue;
    }

    // Fallback per-item save_aset so valid items still persist on cPanel
    for (const item of chunkRaw) {
      const ok = await saveAsetToCpanel(item);
      if (!ok) {
        failedIds.push(item.id);
      }
    }
  }

  if (failedIds.length === 0) {
    return {
      success: true,
      totalAset: lastTotalAset,
      message: 'Batch data berhasil disinkronkan ke cPanel',
    };
  }

  return {
    success: false,
    failedIds,
    totalAset: lastTotalAset,
    message: `${failedIds.length} aset belum berhasil dikirim ke cPanel`,
  };
}

export async function deleteAsetFromCpanel(id: string): Promise<boolean> {
  // 1. Direct browser fetch if on production domain
  try {
    const isProd = typeof window !== 'undefined' && window.location.hostname.includes('sipadessirombu');
    if (isProd) {
      const ep = getCpanelEndpoint();
      const res = await fetch(`${ep}?action=delete_aset&id=${encodeURIComponent(id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      if (res.ok) return true;
    }
  } catch (err) {
    console.warn('[cPanel Service] Direct delete notice:', err);
  }

  // 2. Server proxy fallback
  try {
    const proxyRes = await fetch('/api/cpanel/delete_aset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    if (proxyRes.ok) return true;
  } catch (proxyErr) {
    console.warn('[cPanel Service] Proxy delete notice:', proxyErr);
  }

  return false;
}

export async function deleteDesaAsetsFromCpanel(params: {
  desaId: string;
  deletedIds: string[];
  allDeletedIds: string[];
  remainingAsets: Aset[];
  clearVerifikasi?: boolean;
  verifikasiList?: PermohonanVerifikasi[];
  pengesahanList?: PengesahanLaporan[];
  requestRole?: string;
}): Promise<{ success: boolean; rejectedByVerification?: boolean; message?: string }> {
  const {
    desaId,
    deletedIds,
    allDeletedIds,
    remainingAsets,
    clearVerifikasi,
    verifikasiList,
    pengesahanList,
    requestRole,
  } = params;

  try {
    const isProd = typeof window !== 'undefined' && window.location.hostname.includes('sipadessirombu');
    if (isProd) {
      const ep = getCpanelEndpoint();
      const res = await fetch(`${ep}?action=delete_desa_asets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          desaId,
          clearVerifikasi: Boolean(clearVerifikasi),
          requestRole,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.status === 'success') {
        return { success: true, message: data.message };
      }
      if (res.status === 409 || data?.code === 'VERIFIED_ASSETS_EXIST') {
        return {
          success: false,
          rejectedByVerification: true,
          message:
            data?.message ||
            'Penghapusan ditolak! Masih terdapat aset yang sudah diverifikasi/disahkan.',
        };
      }
      if (res.status === 404) {
        // Fallback kompatibel jika cpanel-api.php versi lama belum di-update di hosting
        if (remainingAsets.length > 0) {
          const fbRes = await saveAllToCpanel({
            deletedIds: allDeletedIds,
            asets: remainingAsets.slice(0, 5),
            ...(clearVerifikasi ? { verifikasiList, pengesahanList } : {}),
          });
          if (fbRes.success) return { success: true, message: fbRes.message };
        } else {
          if (clearVerifikasi) {
            await saveAllToCpanel({ deletedIds: allDeletedIds, verifikasiList, pengesahanList });
          }
          let allOk = true;
          for (const id of deletedIds) {
            const ok = await deleteAsetFromCpanel(id);
            if (!ok) allOk = false;
          }
          if (allOk) return { success: true, message: 'Seluruh aset desa dihapus dari cPanel' };
        }
      }
    }
  } catch (err) {
    console.warn('[cPanel Service] Direct delete_desa_asets notice:', err);
  }

  // Server proxy fallback (juga dipakai pada mode dev)
  try {
    const proxyRes = await fetch('/api/cpanel/delete_desa_asets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        desaId,
        clearVerifikasi: Boolean(clearVerifikasi),
        requestRole,
      }),
    });
    const data = await proxyRes.json().catch(() => null);
    if (proxyRes.status === 409 || data?.rejectedByVerification) {
      return {
        success: false,
        rejectedByVerification: true,
        message:
          data?.error ||
          data?.message ||
          'Penghapusan ditolak! Masih terdapat aset yang sudah diverifikasi/disahkan.',
      };
    }
    if (proxyRes.ok) {
      return { success: Boolean(data?.cpanelSynced ?? data?.success), message: data?.message };
    }
  } catch (proxyErr) {
    console.warn('[cPanel Service] Proxy delete_desa_asets notice:', proxyErr);
  }

  return { success: false, message: 'Gagal menyinkronkan penghapusan ke cPanel' };
}

export async function saveAllToCpanel(
  payload: Partial<CpanelDatabase>,
  customUrl?: string
): Promise<{ success: boolean; message: string; totalAset?: number }> {
  const cleanPayload: Partial<CpanelDatabase> = { ...payload };
  if (Array.isArray(cleanPayload.asets)) {
    cleanPayload.asets = cleanPayload.asets.map(sanitizeAsetForCpanel) as Aset[];
  }

  const isProd = typeof window !== 'undefined' && window.location.hostname.includes('sipadessirombu');
  const ep = (customUrl && customUrl.trim()) || getCpanelEndpoint();

  if (isProd) {
    try {
      const res = await fetch(`${ep}?action=upload_all`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: cleanPayload }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return {
        success: data.status === 'success',
        message: data.message || 'Data berhasil disimpan ke cPanel',
        totalAset: data.totalAset,
      };
    } catch (err: any) {
      console.warn('[cPanel Service] Prod upload_all notice:', err);
    }
  }

  // Dev preview / fallback: use server proxy first so CORS/WAF never blocks
  try {
    const proxyRes = await fetch('/api/cpanel/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: ep, payload: { data: cleanPayload } }),
    });
    if (proxyRes.ok) {
      const data = await proxyRes.json();
      if (data && (data.status === 'success' || data.success)) {
        return {
          success: true,
          message: data.message || 'Data berhasil disimpan ke cPanel',
          totalAset: data.totalAset,
        };
      }
    }
  } catch (proxyErr) {
    console.warn('[cPanel Service] Proxy upload_all notice:', proxyErr);
  }

  try {
    const res = await fetch(`${ep}?action=upload_all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: cleanPayload }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return {
      success: data.status === 'success',
      message: data.message || 'Data berhasil disimpan ke cPanel',
      totalAset: data.totalAset,
    };
  } catch (err: any) {
    return {
      success: false,
      message: `Gagal upload ke cPanel: ${err.message || 'Periksa koneksi'}`,
    };
  }
}

export async function saveDesasToCpanel(desas: Desa[]): Promise<boolean> {
  const res = await saveAllToCpanel({ desas });
  return res.success;
}

export async function saveUsersToCpanel(users: User[]): Promise<boolean> {
  const res = await saveAllToCpanel({ users });
  return res.success;
}

export async function updateUserPasswordOnCpanel(
  userId: string,
  oldPassword: string,
  newPassword: string,
  fallbackUser: User,
  allUsersFallback?: User[]
): Promise<{ success: boolean; message?: string }> {
  const isProd = typeof window !== 'undefined' && window.location.hostname.includes('sipadessirombu');
  if (isProd) {
    try {
      const ep = getCpanelEndpoint();
      const res = await fetch(`${ep}?action=update_user_password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, oldPassword, newPassword, fallbackUser }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.status === 'success') {
        return { success: true, message: data.message };
      }
      if ((res.status === 404 || data?.code === 'USER_NOT_FOUND') && Array.isArray(allUsersFallback)) {
        const fb = await saveUsersToCpanel(allUsersFallback);
        if (fb) {
          return { success: true, message: 'Kata sandi berhasil disinkronkan ke cPanel' };
        }
      }
      if (res.status === 403 && data?.message) {
        return { success: false, message: data.message };
      }
    } catch (err) {
      console.warn('[cPanel Service] Prod update_user_password notice:', err);
    }
  }

  try {
    const proxyRes = await fetch('/api/users/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, oldPassword, newPassword }),
    });
    const data = await proxyRes.json().catch(() => null);
    if (proxyRes.ok && data?.success) {
      if (data.cpanelSynced) {
        return { success: true, message: 'Kata sandi berhasil diperbarui dan tersinkron ke server & cPanel' };
      }
      if (Array.isArray(allUsersFallback)) {
        const fb = await saveUsersToCpanel(allUsersFallback);
        return { success: fb, message: fb ? 'Kata sandi berhasil disinkronkan ke cPanel' : undefined };
      }
      return { success: true };
    }
    if (proxyRes.status === 403 && data?.error) {
      return { success: false, message: data.error };
    }
  } catch (err) {
    console.warn('[cPanel Service] Proxy change-password notice:', err);
  }

  if (Array.isArray(allUsersFallback)) {
    const fb = await saveUsersToCpanel(allUsersFallback);
    if (fb) return { success: true };
  }
  return { success: false };
}

export async function updateUserPhotoOnCpanel(
  userId: string,
  fotoPetugas: string,
  fallbackUser: User,
  allUsersFallback?: User[]
): Promise<{ success: boolean; user?: User; message?: string }> {
  const isProd = typeof window !== 'undefined' && window.location.hostname.includes('sipadessirombu');
  if (isProd) {
    try {
      const ep = getCpanelEndpoint();
      const res = await fetch(`${ep}?action=update_user_photo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, fotoPetugas, fallbackUser }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.status === 'success') {
        return { success: true, user: data.user, message: data.message };
      }
      if ((res.status === 404 || data?.code === 'USER_NOT_FOUND') && Array.isArray(allUsersFallback)) {
        const fb = await saveUsersToCpanel(allUsersFallback);
        if (fb) {
          return { success: true, message: 'Foto petugas berhasil disinkronkan ke cPanel' };
        }
      }
    } catch (err) {
      console.warn('[cPanel Service] Prod update_user_photo notice:', err);
    }
  }

  try {
    const proxyRes = await fetch('/api/users/update-photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, fotoPetugas }),
    });
    const data = await proxyRes.json().catch(() => null);
    if (proxyRes.ok && data?.success) {
      if (data.cpanelSynced) {
        return { success: true, user: data.user, message: 'Foto petugas berhasil disimpan ke server & cPanel' };
      }
      if (Array.isArray(allUsersFallback)) {
        const fb = await saveUsersToCpanel(allUsersFallback);
        return { success: fb, user: data.user, message: fb ? 'Foto petugas berhasil disinkronkan ke cPanel' : undefined };
      }
      return { success: true, user: data.user };
    }
  } catch (err) {
    console.warn('[cPanel Service] Proxy update-photo notice:', err);
  }

  if (Array.isArray(allUsersFallback)) {
    const fb = await saveUsersToCpanel(allUsersFallback);
    if (fb) return { success: true };
  }
  return { success: false };
}

export async function saveVerifikasiToCpanel(verifikasiList: PermohonanVerifikasi[]): Promise<boolean> {
  const res = await saveAllToCpanel({ verifikasiList });
  return res.success;
}

export async function savePengesahanToCpanel(pengesahanList: PengesahanLaporan[]): Promise<boolean> {
  const res = await saveAllToCpanel({ pengesahanList });
  return res.success;
}

export async function saveKecamatanToCpanel(kecamatanProfile: KecamatanProfile): Promise<boolean> {
  const res = await saveAllToCpanel({ kecamatanProfile });
  return res.success;
}

export async function saveAnnouncementToCpanel(
  announcement: SystemAnnouncement,
  allAnnouncements?: SystemAnnouncement[]
): Promise<{ success: boolean; announcements?: SystemAnnouncement[]; message?: string }> {
  const isProd = typeof window !== 'undefined' && window.location.hostname.includes('sipadessirombu');
  if (isProd) {
    try {
      const ep = getCpanelEndpoint();
      const res = await fetch(`${ep}?action=save_announcement`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(announcement),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.status === 'success') {
        return {
          success: true,
          announcements: Array.isArray(data.announcements) ? data.announcements : undefined,
          message: data.message,
        };
      }
      if (res.status === 404 && Array.isArray(allAnnouncements)) {
        const fb = await saveAllToCpanel({ announcements: allAnnouncements });
        if (fb.success) {
          return { success: true, announcements: allAnnouncements, message: fb.message };
        }
      }
    } catch (err) {
      console.warn('[cPanel Service] Direct save_announcement notice:', err);
    }
  }

  try {
    const proxyRes = await fetch('/api/announcements/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(announcement),
    });
    const data = await proxyRes.json().catch(() => null);
    if (proxyRes.ok && data?.success) {
      return {
        success: Boolean(data.cpanelSynced ?? true),
        announcements: Array.isArray(data.announcements) ? data.announcements : undefined,
        message: data.message,
      };
    }
  } catch (err) {
    console.warn('[cPanel Service] Proxy save_announcement notice:', err);
  }

  return { success: false, message: 'Gagal menyinkronkan pesan siaran ke server.' };
}

export async function deleteAnnouncementFromCpanel(
  id: string,
  remainingAnnouncements?: SystemAnnouncement[],
  deletedAnnouncementIds?: string[]
): Promise<{ success: boolean; announcements?: SystemAnnouncement[]; message?: string }> {
  const isProd = typeof window !== 'undefined' && window.location.hostname.includes('sipadessirombu');
  if (isProd) {
    try {
      const ep = getCpanelEndpoint();
      const res = await fetch(`${ep}?action=delete_announcement`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.status === 'success') {
        return {
          success: true,
          announcements: Array.isArray(data.announcements) ? data.announcements : undefined,
          message: data.message,
        };
      }
      if (res.status === 404) {
        const fb = await saveAllToCpanel({
          announcements: remainingAnnouncements || [],
          deletedAnnouncementIds: deletedAnnouncementIds || [id],
        });
        if (fb.success) {
          return { success: true, announcements: remainingAnnouncements, message: fb.message };
        }
      }
    } catch (err) {
      console.warn('[cPanel Service] Direct delete_announcement notice:', err);
    }
  }

  try {
    const proxyRes = await fetch('/api/announcements/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    const data = await proxyRes.json().catch(() => null);
    if (proxyRes.ok && data?.success) {
      return {
        success: Boolean(data.cpanelSynced ?? true),
        announcements: Array.isArray(data.announcements) ? data.announcements : undefined,
        message: data.message,
      };
    }
  } catch (err) {
    console.warn('[cPanel Service] Proxy delete_announcement notice:', err);
  }

  return { success: false, message: 'Gagal mencabut pesan siaran di server.' };
}
