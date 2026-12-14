<?php
/**
 * ==============================================================================
 * SIPADES SIROMBU - CPANEL BACKEND BRIDGE API
 * Permendagri No. 20/2018 & Permendagri No. 1/2016
 * ==============================================================================
 * File ini digunakan untuk memindahkan penyimpanan data SIPADES dari Firebase
 * ke Web Hosting cPanel pribadi tanpa batasan kuota harian (Unlimited Storage).
 *
 * CARA PEMASANGAN DI CPANEL:
 * 1. Buka cPanel (File Manager) -> masuk ke folder 'public_html'
 * 2. Upload file ini ('cpanel-api.php') dan file 'sipades_database.json'
 * 3. Buka aplikasi SIPADES -> Pengaturan Hosting cPanel -> Masukkan URL domain Anda
 *    Contoh: https://namadomain-anda.com/cpanel-api.php
 * ==============================================================================
 */

// Set batas memori dan ukuran upload untuk menangani foto aset HD
@ini_set('memory_limit', '512M');
@ini_set('post_max_size', '128M');
@ini_set('upload_max_filesize', '128M');

// Deteksi aksi streaming biner agar tidak terkompresi ganda / tercampur header JSON
$rawActionCheck = $_GET['action'] ?? '';
$isBinaryStreamAction = ($rawActionCheck === 'full_backup_chunk' || $rawActionCheck === 'download_full_backup');

if ($isBinaryStreamAction) {
    @ini_set('zlib.output_compression', 'Off');
} elseif (function_exists('ob_gzhandler') && !ob_get_level()) {
    // Aktifkan kompresi gzip otomatis untuk pengiriman data JSON secepat kilat
    ob_start('ob_gzhandler');
}

// Header CORS agar aplikasi dapat berkomunikasi aman dari browser
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
if (!$isBinaryStreamAction) {
    header('Content-Type: application/json; charset=utf-8');
}
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');

// Tangani Preflight Request
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

$dbFile = __DIR__ . '/sipades_database.json';

// Inisialisasi file database jika belum ada
if (!file_exists($dbFile)) {
    $initialData = [
        'asets' => [],
        'desas' => [],
        'users' => [],
        'verifikasiList' => [],
        'pengesahanList' => [],
        'announcements' => [],
        'deletedAnnouncementIds' => [],
        'kecamatanProfile' => [
            'namaKecamatan' => 'KECAMATAN SIROMBU',
            'kabupaten' => 'PEMERINTAH KABUPATEN NIAS BARAT',
            'namaCamat' => 'BEMIN FETARO DAELI, S.Pd',
            'nipCamat' => '19880521 201503 1 002',
            'pangkatCamat' => 'PENATA TK. I',
            'jabatanCamat' => 'CAMAT SIROMBU',
            'alamatKantor' => 'Tetesua Desa Togideu Kec. Sirombu Kabupaten Nias Barat',
            'teleponKantor' => '0813 6699 8787',
            'emailKantor' => 'kecamatansirombu2023@gmail.com',
            'kodePos' => '22863',
            'tempatSurat' => 'Tetesua'
        ],
        'updatedAt' => date('c')
    ];
    file_put_contents($dbFile, json_encode($initialData, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), LOCK_EX);
}

function acquireDbLock($dbFile) {
    $lockFp = @fopen($dbFile . '.lock', 'c+');
    if ($lockFp) {
        @flock($lockFp, LOCK_EX);
    }
    return $lockFp;
}

function releaseDbLock($lockFp) {
    if ($lockFp) {
        @flock($lockFp, LOCK_UN);
        @fclose($lockFp);
    }
}

function isAsetVerifiedLock($aset, $verifikasiList, $pengesahanList) {
    if (!is_array($aset)) return false;
    if (($aset['status'] ?? '') === 'terhapus') return false;
    $sv = $aset['statusVerifikasi'] ?? '';
    if ($sv === 'perlu_perbaikan' || $sv === 'sedang_diproses' || $sv === 'belum_diverifikasi') {
        return false;
    }
    if ($sv === 'sudah_diverifikasi') {
        return true;
    }
    $aid = $aset['id'] ?? '';
    $hasPending = false;
    $hasApproved = false;
    if (is_array($verifikasiList)) {
        foreach ($verifikasiList as $v) {
            if (!is_array($v)) continue;
            if (($v['asetId'] ?? '') === $aid) {
                if (($v['status'] ?? '') === 'menunggu_verifikasi') $hasPending = true;
                if (($v['status'] ?? '') === 'disetujui') $hasApproved = true;
            }
        }
    }
    $st = $aset['status'] ?? '';
    if ($hasPending || $st === 'mutasi_diajukan' || $st === 'terhapus_diajukan') {
        return false;
    }
    if ($hasApproved) {
        return true;
    }
    if (is_array($pengesahanList)) {
        $desaId = $aset['desaId'] ?? '';
        $tahun = intval($aset['tahunPerolehan'] ?? 0);
        foreach ($pengesahanList as $p) {
            if (!is_array($p)) continue;
            if (($p['desaId'] ?? '') === $desaId && intval($p['tahun'] ?? 0) === $tahun && ($p['status'] ?? '') === 'disetujui') {
                return true;
            }
        }
    }
    return true;
}

function getDatabase($file) {
    if (!file_exists($file)) return null;
    $content = @file_get_contents($file);
    if ($content === false || trim($content) === '') return null;
    return json_decode($content, true);
}

function saveDatabase($file, $data) {
    $data['updatedAt'] = date('c');
    $json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    if ($json === false) return false;
    $tmpFile = $file . '.tmp_' . uniqid('', true);
    if (@file_put_contents($tmpFile, $json, LOCK_EX) !== false) {
        if (@rename($tmpFile, $file)) {
            return true;
        }
        @unlink($tmpFile);
    }
    return file_put_contents($file, $json, LOCK_EX);
}

function savePhotoFile($b64_str, $folder, $prefix) {
    if (empty($b64_str) || !is_string($b64_str)) return $b64_str;
    if (strpos($b64_str, '/uploads/') === 0 || strpos($b64_str, 'http') === 0) {
        return $b64_str; // Sudah berupa URL gambar
    }
    if (strlen($b64_str) < 100) return $b64_str;

    $dir = __DIR__ . '/uploads/' . $folder;
    if (!is_dir($dir)) {
        @mkdir($dir, 0755, true);
    }

    $ext = (strpos($b64_str, 'image/png') !== false) ? 'png' : 'jpg';
    $safe_prefix = preg_replace('/[^a-zA-Z0-9_-]/', '_', $prefix);
    $filename = $safe_prefix . '_' . time() . '_' . substr(md5(uniqid()), 0, 5) . '.' . $ext;
    $filePath = $dir . '/' . $filename;

    if (strpos($b64_str, ',') !== false) {
        $parts = explode(',', $b64_str, 2);
        $data = base64_decode($parts[1]);
    } else {
        $data = base64_decode($b64_str);
    }

    if ($data !== false && file_put_contents($filePath, $data) !== false) {
        return '/uploads/' . $folder . '/' . $filename;
    }
    return $b64_str;
}

function processRiwayatPerubahanStatusPhp(&$item, $orig = null) {
    $mergedById = [];
    if (is_array($orig) && isset($orig['riwayatPerubahanStatus']) && is_array($orig['riwayatPerubahanStatus'])) {
        foreach ($orig['riwayatPerubahanStatus'] as $or) {
            if (is_array($or) && !empty($or['id'])) {
                $mergedById[$or['id']] = $or;
            }
        }
    }
    if (isset($item['riwayatPerubahanStatus']) && is_array($item['riwayatPerubahanStatus'])) {
        foreach ($item['riwayatPerubahanStatus'] as $idx => $r) {
            if (!is_array($r) || empty($r['id'])) continue;
            if (!empty($r['fotoKeputusanMusdes']) && is_string($r['fotoKeputusanMusdes'])) {
                $r['fotoKeputusanMusdes'] = savePhotoFile($r['fotoKeputusanMusdes'], 'foto-musdes', ($item['id'] ?? 'aset') . '_musdes_' . $idx);
            } else if (isset($mergedById[$r['id']]['fotoKeputusanMusdes']) && !empty($mergedById[$r['id']]['fotoKeputusanMusdes'])) {
                $r['fotoKeputusanMusdes'] = $mergedById[$r['id']]['fotoKeputusanMusdes'];
            }
            if (!empty($r['fotoTerkiniAset']) && is_string($r['fotoTerkiniAset'])) {
                $r['fotoTerkiniAset'] = savePhotoFile($r['fotoTerkiniAset'], 'foto-aset', ($item['id'] ?? 'aset') . '_terkini_' . $idx);
            } else if (isset($mergedById[$r['id']]['fotoTerkiniAset']) && !empty($mergedById[$r['id']]['fotoTerkiniAset'])) {
                $r['fotoTerkiniAset'] = $mergedById[$r['id']]['fotoTerkiniAset'];
            }
            $mergedById[$r['id']] = $r;
        }
        $list = array_values($mergedById);
        usort($list, function($a, $b) {
            return strtotime($b['tanggalPerubahan'] ?? '1970-01-01') <=> strtotime($a['tanggalPerubahan'] ?? '1970-01-01');
        });
        $item['riwayatPerubahanStatus'] = $list;
    } else if (!empty($mergedById)) {
        $list = array_values($mergedById);
        usort($list, function($a, $b) {
            return strtotime($b['tanggalPerubahan'] ?? '1970-01-01') <=> strtotime($a['tanggalPerubahan'] ?? '1970-01-01');
        });
        $item['riwayatPerubahanStatus'] = $list;
    }
}

function processUsersPhotosPhp(&$usersList) {
    if (!is_array($usersList)) return;
    foreach ($usersList as $idx => $u) {
        if (!is_array($u)) continue;
        if (!empty($u['fotoPetugas']) && is_string($u['fotoPetugas'])) {
            $usersList[$idx]['fotoPetugas'] = savePhotoFile($u['fotoPetugas'], 'foto-petugas', ($u['id'] ?? 'user') . '_petugas');
        }
    }
}

function getKlasifikasiPrefixPhp($klasifikasi) {
    $map = [
        'Tanah' => '01.01.01',
        'Peralatan, Mesin, dan Alat Berat' => '02.01.01',
        'Kendaraan' => '02.02.01',
        'Gedung dan Bangunan' => '03.01.01',
        'Jalan' => '04.01.01',
        'Jembatan' => '04.02.01',
        'Irigasi/Embung/Air Sungai/Drainase' => '04.03.01',
        'Jaringan/Instalasi' => '04.04.01',
        'Aset Tetap Lainnya' => '05.01.01',
        'Konstruksi dalam Pengerjaan' => '06.01.01',
    ];
    return $map[$klasifikasi] ?? '01.01.01';
}

function getDesaCodeNumberPhp($desaId, $desas = []) {
    if (is_array($desas)) {
        foreach ($desas as $d) {
            if (is_array($d) && ($d['id'] ?? '') === $desaId && !empty($d['code'])) {
                $parts = explode('.', $d['code']);
                $last = end($parts);
                return strlen($last) >= 2 ? substr($last, -2) : str_pad($last, 2, '0', STR_PAD_LEFT);
            }
        }
    }
    if (!empty($desaId) && strpos($desaId, 'desa-') === 0) {
        return str_pad(str_replace('desa-', '', $desaId), 2, '0', STR_PAD_LEFT);
    }
    return '01';
}

function buildKodeAsetPhp($item, $regNumStr, $desas = []) {
    $prefix = getKlasifikasiPrefixPhp($item['klasifikasi'] ?? 'Tanah');
    $desaCode = getDesaCodeNumberPhp($item['desaId'] ?? 'desa-01', $desas);
    $year = intval($item['tahunPerolehan'] ?? date('Y'));
    if ($year < 1970) $year = intval(date('Y'));
    return $prefix . '.' . $desaCode . '.' . $year . '.' . $regNumStr;
}

function enforceUniqueNomorRegistersPhp(&$asets, $desas = [], $targetId = null) {
    if (!is_array($asets)) return false;
    $changed = false;
    $now = date('c');

    // 1. Jika menyimpan aset tunggal ($targetId), pastikan item tersebut tidak pernah bentrok dengan aset lain di grupnya
    if ($targetId !== null) {
        $targetIdx = null;
        foreach ($asets as $i => $a) {
            if (is_array($a) && ($a['id'] ?? '') === $targetId) {
                $targetIdx = $i;
                break;
            }
        }
        if ($targetIdx !== null && ($asets[$targetIdx]['status'] ?? 'aktif') !== 'terhapus') {
            $tItem = $asets[$targetIdx];
            $tDesa = $tItem['desaId'] ?? 'unknown';
            $tYear = intval($tItem['tahunPerolehan'] ?? date('Y'));
            if ($tYear < 1970) $tYear = intval(date('Y'));

            $usedSeqs = [];
            $maxSeq = 0;
            foreach ($asets as $i => $a) {
                if ($i === $targetIdx || !is_array($a) || ($a['status'] ?? 'aktif') === 'terhapus') continue;
                if (($a['desaId'] ?? '') !== $tDesa) continue;
                $aYear = intval($a['tahunPerolehan'] ?? date('Y'));
                if ($aYear < 1970) $aYear = intval(date('Y'));
                if ($aYear !== $tYear) continue;

                $reg = intval($a['nomorRegister'] ?? '0');
                if ($reg > 0) {
                    $usedSeqs[$reg] = true;
                    if ($reg > $maxSeq) $maxSeq = $reg;
                }
                if (!empty($a['kodeAset']) && preg_match('/\.(\d{3,5})$/', trim($a['kodeAset']), $m)) {
                    $cNum = intval($m[1]);
                    if ($cNum > 0) {
                        $usedSeqs[$cNum] = true;
                        if ($cNum > $maxSeq) $maxSeq = $cNum;
                    }
                }
            }

            $curSeq = intval($tItem['nomorRegister'] ?? '0');
            if ($curSeq <= 0 && !empty($tItem['kodeAset']) && preg_match('/\.(\d{3,5})$/', trim($tItem['kodeAset']), $m)) {
                $curSeq = intval($m[1]);
            }
            if ($curSeq <= 0 || isset($usedSeqs[$curSeq])) {
                $curSeq = $maxSeq + 1;
                while (isset($usedSeqs[$curSeq])) {
                    $curSeq++;
                }
            }

            $newReg = str_pad(strval($curSeq), 4, '0', STR_PAD_LEFT);
            $newKode = buildKodeAsetPhp($tItem, $newReg, $desas);
            if (($tItem['nomorRegister'] ?? '') !== $newReg || ($tItem['kodeAset'] ?? '') !== $newKode) {
                $asets[$targetIdx]['nomorRegister'] = $newReg;
                $asets[$targetIdx]['kodeAset'] = $newKode;
                $asets[$targetIdx]['updatedAt'] = $now;
                $changed = true;
            }
        }
    }

    // 2. Sapu bersih duplikat atau nomor register kosong di setiap grup (desaId, tahunPerolehan) tanpa menggeser aset yang sudah unik
    $groups = [];
    foreach ($asets as $idx => $a) {
        if (!is_array($a) || ($a['status'] ?? 'aktif') === 'terhapus') continue;
        $dId = $a['desaId'] ?? 'unknown';
        $yr = intval($a['tahunPerolehan'] ?? date('Y'));
        if ($yr < 1970) $yr = intval(date('Y'));
        $gKey = $dId . '_' . $yr;
        if (!isset($groups[$gKey])) $groups[$gKey] = [];
        $groups[$gKey][] = $idx;
    }

    foreach ($groups as $gKey => $indices) {
        usort($indices, function($ia, $ib) use ($asets) {
            $regA = intval($asets[$ia]['nomorRegister'] ?? '0');
            $regB = intval($asets[$ib]['nomorRegister'] ?? '0');
            if ($regA !== $regB) return $regA <=> $regB;
            $crA = strval($asets[$ia]['createdAt'] ?? '');
            $crB = strval($asets[$ib]['createdAt'] ?? '');
            $cmpC = strcmp($crA, $crB);
            if ($cmpC !== 0) return $cmpC;
            return strcmp(strval($asets[$ia]['id'] ?? ''), strval($asets[$ib]['id'] ?? ''));
        });

        $usedRegs = [];
        $maxReg = 0;
        foreach ($indices as $idx) {
            $r = intval($asets[$idx]['nomorRegister'] ?? '0');
            if ($r > $maxReg) $maxReg = $r;
        }

        foreach ($indices as $idx) {
            $targetSeq = intval($asets[$idx]['nomorRegister'] ?? '0');
            if ($targetSeq <= 0 || isset($usedRegs[$targetSeq])) {
                $targetSeq = $maxReg + 1;
                while (isset($usedRegs[$targetSeq])) {
                    $targetSeq++;
                }
            }
            $usedRegs[$targetSeq] = true;
            if ($targetSeq > $maxReg) $maxReg = $targetSeq;

            $newReg = str_pad(strval($targetSeq), 4, '0', STR_PAD_LEFT);
            $newKode = buildKodeAsetPhp($asets[$idx], $newReg, $desas);
            if (($asets[$idx]['nomorRegister'] ?? '') !== $newReg || ($asets[$idx]['kodeAset'] ?? '') !== $newKode) {
                $asets[$idx]['nomorRegister'] = $newReg;
                $asets[$idx]['kodeAset'] = $newKode;
                $asets[$idx]['updatedAt'] = $now;
                $changed = true;
            }
        }
    }

    return $changed;
}

$action = isset($_GET['action']) ? $_GET['action'] : 'data';
$method = $_SERVER['REQUEST_METHOD'];

// Otomatis route jika method adalah DELETE
if ($method === 'DELETE') {
    $action = 'delete_aset';
}

switch ($action) {
    case 'ping':
        $db = getDatabase($dbFile);
        $asets = isset($db['asets']) && is_array($db['asets']) ? $db['asets'] : [];
        $total = count($asets);
        $active = 0;
        $pending = 0;
        foreach ($asets as $a) {
            if (($a['status'] ?? 'aktif') !== 'terhapus') {
                $active++;
            }
            if (($a['statusVerifikasi'] ?? '') === 'sedang_diproses') {
                $pending++;
            }
        }
        echo json_encode([
            'status' => 'success',
            'message' => 'Koneksi cPanel Web Hosting SIPADES Berhasil!',
            'server' => $_SERVER['SERVER_NAME'] ?? 'sipadessirombu.my.id',
            'totalAset' => $active > 0 ? $active : $total,
            'totalUnit' => $total,
            'activeAset' => $active,
            'deletedCount' => count($db['deletedIds'] ?? []),
            'pendingVerifikasi' => $pending,
            'announcementCount' => count($db['announcements'] ?? []),
            'announcementUpdatedAt' => $db['announcementUpdatedAt'] ?? ($db['updatedAt'] ?? date('c')),
            'updatedAt' => $db['updatedAt'] ?? date('c'),
            'timestamp' => date('c')
        ]);
        break;

    case 'data':
        $lockFp = acquireDbLock($dbFile);
        $db = getDatabase($dbFile);
        if (!$db) {
            releaseDbLock($lockFp);
            http_response_code(500);
            echo json_encode(['status' => 'error', 'message' => 'Gagal membaca database di cPanel']);
            exit;
        }
        if (isset($db['asets']) && is_array($db['asets'])) {
            if (enforceUniqueNomorRegistersPhp($db['asets'], $db['desas'] ?? [])) {
                saveDatabase($dbFile, $db);
            }
        }
        releaseDbLock($lockFp);
        // Hanya pangkas base64 super besar pada mode light=1, pertahankan seluruh URL fisik (/uploads/...)
        if (isset($_GET['light']) && $_GET['light'] === '1' && isset($db['asets']) && is_array($db['asets'])) {
            $lightAsets = [];
            foreach ($db['asets'] as $a) {
                if (isset($a['fotoAset']) && is_array($a['fotoAset'])) {
                    $filtered = [];
                    foreach ($a['fotoAset'] as $p) {
                        if (is_string($p) && (strpos($p, '/uploads/') === 0 || strpos($p, 'http') === 0 || strlen($p) <= 25000)) {
                            $filtered[] = $p;
                        }
                    }
                    if (!empty($a['fotoAset'])) {
                        $a['hasFoto'] = true;
                        $a['fotoAset'] = !empty($filtered) ? $filtered : [$a['fotoAset'][0]];
                    }
                }
                if (isset($a['fotoBast']) && !empty($a['fotoBast'])) {
                    $a['hasBast'] = true;
                }
                $lightAsets[] = $a;
            }
            $db['asets'] = $lightAsets;
        }
        echo json_encode($db);
        break;

    case 'foto':
        $id = $_GET['id'] ?? '';
        if (!$id) {
            http_response_code(400);
            echo json_encode(['error' => 'ID aset diperlukan']);
            exit;
        }
        $db = getDatabase($dbFile);
        $found = null;
        if (isset($db['asets']) && is_array($db['asets'])) {
            foreach ($db['asets'] as $a) {
                if (isset($a['id']) && $a['id'] === $id) {
                    $found = $a;
                    break;
                }
            }
        }
        if ($found) {
            echo json_encode([
                'id' => $found['id'],
                'fotoAset' => $found['fotoAset'] ?? [],
                'fotoBast' => $found['fotoBast'] ?? ''
            ]);
        } else {
            http_response_code(404);
            echo json_encode(['error' => 'Aset tidak ditemukan']);
        }
        break;

    case 'sync':
    case 'upload_all':
        if ($method !== 'POST') {
            http_response_code(405);
            echo json_encode(['status' => 'error', 'message' => 'Method not allowed']);
            exit;
        }
        $raw = file_get_contents('php://input');
        $payload = json_decode($raw, true);
        if (!$payload || !is_array($payload)) {
            http_response_code(400);
            echo json_encode(['status' => 'error', 'message' => 'Format payload tidak valid']);
            exit;
        }

        $lockFp = acquireDbLock($dbFile);
        $db = getDatabase($dbFile) ?: [];
        if (isset($payload['data']) && is_array($payload['data'])) {
            $payload = $payload['data'];
        }

        $deletedIds = $db['deletedIds'] ?? [];
        if (isset($payload['deletedIds']) && is_array($payload['deletedIds'])) {
            $deletedIds = array_values(array_unique(array_merge($deletedIds, $payload['deletedIds'])));
            $db['deletedIds'] = $deletedIds;
        }

        if (isset($payload['asets']) && is_array($payload['asets']) && count($payload['asets']) > 0) {
            $existing = isset($db['asets']) && is_array($db['asets']) ? $db['asets'] : [];
            $incoming = array_values(array_filter($payload['asets'], function($a) use ($deletedIds) {
                return is_array($a) && !empty($a['id']) && !in_array($a['id'], $deletedIds);
            }));

            // Gabungkan secara non-destruktif per ID agar batch kecil tidak menimpa data yang sudah ada di cPanel
            $mergedMap = [];
            foreach ($existing as $ea) {
                if (is_array($ea) && !empty($ea['id']) && !in_array($ea['id'], $deletedIds)) {
                    $mergedMap[$ea['id']] = $ea;
                }
            }

            $nowIso = date('c');
            foreach ($incoming as $ia) {
                $id = $ia['id'];
                if (isset($mergedMap[$id])) {
                    $orig = $mergedMap[$id];
                    $origTime = isset($orig['updatedAt']) ? strtotime($orig['updatedAt']) : 0;
                    $incTime = isset($ia['updatedAt']) ? strtotime($ia['updatedAt']) : 0;

                    if (($orig['statusVerifikasi'] ?? '') === 'sudah_diverifikasi' && ($ia['statusVerifikasi'] ?? '') !== 'sudah_diverifikasi') {
                        if ($incTime <= $origTime && empty($ia['batalPengesahan'])) {
                            $ia['statusVerifikasi'] = 'sudah_diverifikasi';
                            $ia['diverifikasiOleh'] = $orig['diverifikasiOleh'] ?? ($ia['diverifikasiOleh'] ?? '');
                            $ia['tanggalVerifikasi'] = $orig['tanggalVerifikasi'] ?? ($ia['tanggalVerifikasi'] ?? '');
                            $ia['catatanVerifikasi'] = $orig['catatanVerifikasi'] ?? ($ia['catatanVerifikasi'] ?? '');
                            $ia['nomorSKVerifikasi'] = $orig['nomorSKVerifikasi'] ?? ($ia['nomorSKVerifikasi'] ?? '');
                        }
                    }

                    if (empty($ia['createdAt']) && !empty($orig['createdAt'])) {
                        $ia['createdAt'] = $orig['createdAt'];
                    }
                    if (empty($ia['updatedAt'])) {
                        $ia['updatedAt'] = $orig['updatedAt'] ?? $nowIso;
                    }
                    if (empty($ia['fotoAset']) && !empty($orig['fotoAset'])) {
                        $ia['fotoAset'] = $orig['fotoAset'];
                    }
                    if (empty($ia['fotoBast']) && !empty($orig['fotoBast'])) {
                        $ia['fotoBast'] = $orig['fotoBast'];
                    }

                    if ($origTime > $incTime && empty($ia['batalPengesahan'])) {
                        // Server has strictly newer edit; only fill missing media/verified upgrade
                        processRiwayatPerubahanStatusPhp($ia, $orig);
                        $merged = array_merge($ia, $orig);
                        if (!empty($ia['riwayatPerubahanStatus'])) {
                            $merged['riwayatPerubahanStatus'] = $ia['riwayatPerubahanStatus'];
                        }
                        if (($ia['statusVerifikasi'] ?? '') === 'sudah_diverifikasi' && ($orig['statusVerifikasi'] ?? '') !== 'sudah_diverifikasi') {
                            $merged['statusVerifikasi'] = 'sudah_diverifikasi';
                            $merged['diverifikasiOleh'] = $ia['diverifikasiOleh'] ?? ($orig['diverifikasiOleh'] ?? '');
                            $merged['tanggalVerifikasi'] = $ia['tanggalVerifikasi'] ?? ($orig['tanggalVerifikasi'] ?? '');
                            $merged['catatanVerifikasi'] = $ia['catatanVerifikasi'] ?? ($orig['catatanVerifikasi'] ?? '');
                            $merged['nomorSKVerifikasi'] = $ia['nomorSKVerifikasi'] ?? ($orig['nomorSKVerifikasi'] ?? '');
                        }
                        $mergedMap[$id] = $merged;
                    } else {
                        processRiwayatPerubahanStatusPhp($ia, $orig);
                        $merged = array_merge($orig, $ia);
                        if (($ia['statusVerifikasi'] ?? '') === 'sedang_diproses' && !empty($ia['batalPengesahan'])) {
                            unset($merged['nomorSKVerifikasi'], $merged['diverifikasiOleh'], $merged['tanggalVerifikasi'], $merged['catatanVerifikasi'], $merged['batalPengesahan']);
                        }
                        $mergedMap[$id] = $merged;
                    }
                } else {
                    if (empty($ia['createdAt'])) $ia['createdAt'] = $nowIso;
                    if (empty($ia['updatedAt'])) $ia['updatedAt'] = $nowIso;
                    processRiwayatPerubahanStatusPhp($ia, null);
                    $mergedMap[$id] = $ia;
                }
            }

            $db['asets'] = array_values($mergedMap);
        }
        if (isset($payload['desas']) && is_array($payload['desas'])) {
            $db['desas'] = $payload['desas'];
        }
        if (isset($db['asets']) && is_array($db['asets'])) {
            enforceUniqueNomorRegistersPhp($db['asets'], $db['desas'] ?? []);
        }
        if (isset($payload['users']) && is_array($payload['users'])) {
            processUsersPhotosPhp($payload['users']);
            $db['users'] = $payload['users'];
        }
        if (isset($payload['verifikasiList']) && is_array($payload['verifikasiList'])) {
            $db['verifikasiList'] = $payload['verifikasiList'];
        }
        if (isset($payload['pengesahanList']) && is_array($payload['pengesahanList'])) {
            $db['pengesahanList'] = $payload['pengesahanList'];
        }
        if (isset($payload['kecamatanProfile'])) {
            $db['kecamatanProfile'] = $payload['kecamatanProfile'];
        }
        $deletedAnnIds = isset($db['deletedAnnouncementIds']) && is_array($db['deletedAnnouncementIds'])
            ? $db['deletedAnnouncementIds']
            : [];
        if (isset($payload['deletedAnnouncementIds']) && is_array($payload['deletedAnnouncementIds'])) {
            $deletedAnnIds = array_values(array_unique(array_merge($deletedAnnIds, $payload['deletedAnnouncementIds'])));
            $db['deletedAnnouncementIds'] = $deletedAnnIds;
        }
        if (isset($payload['announcements']) && is_array($payload['announcements'])) {
            $db['announcements'] = array_values(array_filter($payload['announcements'], function($a) use ($deletedAnnIds) {
                return is_array($a) && !empty($a['id']) && !in_array($a['id'], $deletedAnnIds);
            }));
            $db['announcementUpdatedAt'] = date('c');
        }

        saveDatabase($dbFile, $db);
        releaseDbLock($lockFp);
        echo json_encode([
            'status' => 'success',
            'message' => 'Seluruh data berhasil disinkronkan ke cPanel hosting',
            'totalAset' => count($db['asets'] ?? [])
        ]);
        break;

    case 'upload_chunk':
    case 'batch_sync':
        if ($method !== 'POST') {
            http_response_code(405);
            echo json_encode(['status' => 'error', 'message' => 'Method not allowed']);
            exit;
        }
        $raw = file_get_contents('php://input');
        $payload = json_decode($raw, true);
        if (!$payload || !is_array($payload)) {
            http_response_code(400);
            echo json_encode(['status' => 'error', 'message' => 'Format payload tidak valid']);
            exit;
        }

        $lockFp = acquireDbLock($dbFile);
        $db = getDatabase($dbFile) ?: [];
        $d = isset($payload['data']) && is_array($payload['data']) ? $payload['data'] : $payload;
        $items = isset($d['asets']) && is_array($d['asets']) ? $d['asets'] : [];

        $deletedIds = $db['deletedIds'] ?? [];
        if (isset($d['deletedIds']) && is_array($d['deletedIds'])) {
            $deletedIds = array_values(array_unique(array_merge($deletedIds, $d['deletedIds'])));
            $db['deletedIds'] = $deletedIds;
        }

        $existing = isset($db['asets']) && is_array($db['asets']) ? $db['asets'] : [];
        $map = [];
        foreach ($existing as $idx => $a) {
            if (is_array($a) && isset($a['id'])) $map[$a['id']] = $idx;
        }

        $nowIso = date('c');
        foreach ($items as $item) {
            if (!is_array($item) || empty($item['id'])) continue;
            // Hapus dari daftar deletedIds jika sengaja disimpan ulang lewat batch
            $db['deletedIds'] = array_values(array_diff($db['deletedIds'] ?? [], [$item['id']]));

            // Simpan foto base64 jika ada
            if (isset($item['fotoAset']) && is_array($item['fotoAset'])) {
                $savedPhotos = [];
                foreach ($item['fotoAset'] as $pIdx => $p) {
                    if (is_string($p)) {
                        $savedPhotos[] = savePhotoFile($p, 'foto-aset', $item['id'] . '_' . $pIdx);
                    }
                }
                $item['fotoAset'] = $savedPhotos;
            }
            if (isset($item['fotoBast']) && is_string($item['fotoBast']) && !empty($item['fotoBast'])) {
                $item['fotoBast'] = savePhotoFile($item['fotoBast'], 'foto-bast', $item['id'] . '_bast');
            }

            if (isset($map[$item['id']])) {
                $orig = $existing[$map[$item['id']]];
                if (empty($item['createdAt']) && !empty($orig['createdAt'])) $item['createdAt'] = $orig['createdAt'];
                if (empty($item['updatedAt'])) $item['updatedAt'] = $nowIso;
                if (empty($item['fotoAset']) && !empty($orig['fotoAset'])) $item['fotoAset'] = $orig['fotoAset'];
                if (empty($item['fotoBast']) && !empty($orig['fotoBast'])) $item['fotoBast'] = $orig['fotoBast'];
                processRiwayatPerubahanStatusPhp($item, $orig);
                $merged = array_merge($orig, $item);
                if (($item['statusVerifikasi'] ?? '') === 'sedang_diproses') {
                    unset($merged['nomorSKVerifikasi'], $merged['diverifikasiOleh'], $merged['tanggalVerifikasi'], $merged['catatanVerifikasi'], $merged['batalPengesahan']);
                    $merged['statusVerifikasi'] = 'sedang_diproses';
                }
                $existing[$map[$item['id']]] = $merged;
            } else {
                if (empty($item['createdAt'])) $item['createdAt'] = $nowIso;
                if (empty($item['updatedAt'])) $item['updatedAt'] = $nowIso;
                processRiwayatPerubahanStatusPhp($item, null);
                array_unshift($existing, $item);
                // Re-index map after unshift
                $map = [];
                foreach ($existing as $idx => $a) {
                    if (is_array($a) && isset($a['id'])) $map[$a['id']] = $idx;
                }
            }
        }
        $db['asets'] = $existing;

        if (isset($d['desas']) && is_array($d['desas'])) $db['desas'] = $d['desas'];
        enforceUniqueNomorRegistersPhp($db['asets'], $db['desas'] ?? []);
        if (isset($d['users']) && is_array($d['users'])) {
            processUsersPhotosPhp($d['users']);
            $db['users'] = $d['users'];
        }
        if (isset($d['verifikasiList']) && is_array($d['verifikasiList'])) $db['verifikasiList'] = $d['verifikasiList'];
        if (isset($d['pengesahanList']) && is_array($d['pengesahanList'])) $db['pengesahanList'] = $d['pengesahanList'];
        if (isset($d['kecamatanProfile'])) $db['kecamatanProfile'] = $d['kecamatanProfile'];

        saveDatabase($dbFile, $db);
        releaseDbLock($lockFp);
        echo json_encode([
            'status' => 'success',
            'message' => 'Batch data berhasil disinkronkan ke cPanel',
            'totalAset' => count($db['asets'] ?? [])
        ]);
        break;

    case 'save_aset':
        if ($method !== 'POST' && $method !== 'PUT') {
            http_response_code(405);
            exit;
        }
        $raw = file_get_contents('php://input');
        $item = json_decode($raw, true);
        if (!$item || !isset($item['id'])) {
            http_response_code(400);
            echo json_encode(['status' => 'error', 'message' => 'Data aset tidak valid']);
            exit;
        }

        $lockFp = acquireDbLock($dbFile);
        $db = getDatabase($dbFile) ?: [];
        $deletedIds = $db['deletedIds'] ?? [];
        // Hapus dari daftar terhapus jika sengaja disimpan ulang
        $db['deletedIds'] = array_values(array_diff($deletedIds, [$item['id']]));

        $asets = $db['asets'] ?? [];
        $found = false;
        $oldPhotos = [];
        $oldBast = '';
        $origCreatedAt = '';

        foreach ($asets as $i => $a) {
            if ($a['id'] === $item['id']) {
                $oldPhotos = is_array($a['fotoAset'] ?? null) ? $a['fotoAset'] : [];
                $oldBast = is_string($a['fotoBast'] ?? null) ? $a['fotoBast'] : '';
                $origCreatedAt = is_string($a['createdAt'] ?? null) ? $a['createdAt'] : '';
                $found = true;
                break;
            }
        }

        // 1. Simpan foto aset baru ke folder uploads/ dan ubah menjadi URL fisik (jangan hapus file fisik lama agar tidak pernah hilang oleh sinkronisasi ringan)
        if (isset($item['fotoAset']) && is_array($item['fotoAset'])) {
            $savedPhotos = [];
            foreach ($item['fotoAset'] as $idx => $p) {
                if (is_string($p) && !empty($p)) {
                    $savedPhotos[] = savePhotoFile($p, 'foto-aset', $item['id'] . '_' . $idx);
                }
            }
            if (!empty($savedPhotos)) {
                $item['fotoAset'] = $savedPhotos;
            } else if (!empty($oldPhotos) && empty($item['explicitPhotoEdit'])) {
                $item['fotoAset'] = $oldPhotos;
            } else {
                $item['fotoAset'] = $savedPhotos;
            }
        } else if (!empty($oldPhotos)) {
            $item['fotoAset'] = $oldPhotos;
        }

        // 2. Simpan foto BAST baru (pertahankan foto BAST lama jika payload ringan tidak menyertakan fotoBast)
        if (isset($item['fotoBast']) && is_string($item['fotoBast'])) {
            if (!empty($item['fotoBast'])) {
                $item['fotoBast'] = savePhotoFile($item['fotoBast'], 'foto-bast', $item['id'] . '_bast');
            } else if (!empty($oldBast) && empty($item['explicitPhotoEdit'])) {
                $item['fotoBast'] = $oldBast;
            }
        } else if (!empty($oldBast)) {
            $item['fotoBast'] = $oldBast;
        }

        $nowIso = date('c');
        if (!empty($origCreatedAt)) {
            $item['createdAt'] = $origCreatedAt;
        } else if (empty($item['createdAt'])) {
            $item['createdAt'] = $nowIso;
        }
        $item['updatedAt'] = $nowIso;

        if ($found) {
            foreach ($asets as $i => $a) {
                if ($a['id'] === $item['id']) {
                    processRiwayatPerubahanStatusPhp($item, $a);
                    // Timpa data lama secara presisi dengan data editan terbaru
                    $merged = array_merge($a, $item);
                    if (($item['statusVerifikasi'] ?? '') === 'sedang_diproses') {
                        unset($merged['nomorSKVerifikasi'], $merged['diverifikasiOleh'], $merged['tanggalVerifikasi'], $merged['catatanVerifikasi']);
                        $merged['statusVerifikasi'] = 'sedang_diproses';
                    }
                    $asets[$i] = $merged;
                    break;
                }
            }
        } else {
            processRiwayatPerubahanStatusPhp($item, null);
            array_unshift($asets, $item);
        }

        enforceUniqueNomorRegistersPhp($asets, $db['desas'] ?? [], $item['id']);
        foreach ($asets as $a) {
            if (($a['id'] ?? '') === $item['id']) {
                $item = $a;
                break;
            }
        }

        $db['asets'] = $asets;
        saveDatabase($dbFile, $db);
        releaseDbLock($lockFp);
        echo json_encode([
            'status' => 'success',
            'message' => 'Aset berhasil diperbarui dan disimpan permanen di cPanel',
            'aset' => $item,
            'totalAset' => count($asets)
        ]);
        break;

    case 'delete_aset':
        $raw = file_get_contents('php://input');
        $body = json_decode($raw, true);
        $id = isset($_GET['id']) ? $_GET['id'] : ($body['id'] ?? null);
        if (!$id) {
            http_response_code(400);
            echo json_encode(['status' => 'error', 'message' => 'ID aset diperlukan']);
            exit;
        }

        $lockFp = acquireDbLock($dbFile);
        $db = getDatabase($dbFile) ?: [];
        $asets = $db['asets'] ?? [];
        $newAsets = [];

        foreach ($asets as $a) {
            if ($a['id'] !== $id) {
                $newAsets[] = $a;
            } else {
                // Hapus berkas foto fisik dari folder uploads agar kapasitas hosting bersih
                if (!empty($a['fotoAset']) && is_array($a['fotoAset'])) {
                    foreach ($a['fotoAset'] as $p) {
                        if (is_string($p) && strpos($p, '/uploads/') === 0) {
                            @unlink(__DIR__ . $p);
                        }
                    }
                }
                if (!empty($a['fotoBast']) && is_string($a['fotoBast']) && strpos($a['fotoBast'], '/uploads/') === 0) {
                    @unlink(__DIR__ . $a['fotoBast']);
                }
            }
        }

        // Catat ke daftar tombstone terhapus permanen agar TIDAK AKAN PERNAH muncul lagi
        $deletedIds = $db['deletedIds'] ?? [];
        if (!in_array($id, $deletedIds)) {
            $deletedIds[] = $id;
        }

        $db['asets'] = $newAsets;
        $db['deletedIds'] = $deletedIds;
        saveDatabase($dbFile, $db);
        releaseDbLock($lockFp);
        echo json_encode([
            'status' => 'success',
            'message' => 'Aset dan berkas foto fisik berhasil dihapus permanen dari cPanel',
            'id' => $id,
            'totalAset' => count($newAsets)
        ]);
        break;

    case 'delete_desa_asets':
        if ($method !== 'POST') {
            http_response_code(405);
            echo json_encode(['status' => 'error', 'message' => 'Method not allowed']);
            exit;
        }
        $raw = file_get_contents('php://input');
        $body = json_decode($raw, true);
        $desaId = isset($_GET['desaId']) ? trim((string)$_GET['desaId']) : trim((string)($body['desaId'] ?? ''));
        $requestRole = trim((string)($body['requestRole'] ?? ''));
        $clearVerifikasi = !empty($body['clearVerifikasi']);

        if ($requestRole !== 'super_admin') {
            http_response_code(403);
            echo json_encode(['status' => 'error', 'message' => 'Hanya Super Admin yang berhak mengosongkan seluruh data aset desa']);
            exit;
        }
        if (!$desaId) {
            http_response_code(400);
            echo json_encode(['status' => 'error', 'message' => 'ID desa diperlukan']);
            exit;
        }

        $lockFp = acquireDbLock($dbFile);
        $db = getDatabase($dbFile) ?: [];
        $asets = isset($db['asets']) && is_array($db['asets']) ? $db['asets'] : [];
        $verifikasiListDb = isset($db['verifikasiList']) && is_array($db['verifikasiList']) ? $db['verifikasiList'] : [];
        $pengesahanListDb = isset($db['pengesahanList']) && is_array($db['pengesahanList']) ? $db['pengesahanList'] : [];

        $verifiedCount = 0;
        foreach ($asets as $a) {
            if (!is_array($a)) continue;
            if (($a['desaId'] ?? '') === $desaId && isAsetVerifiedLock($a, $verifikasiListDb, $pengesahanListDb)) {
                $verifiedCount++;
            }
        }
        if ($verifiedCount > 0) {
            releaseDbLock($lockFp);
            http_response_code(409);
            echo json_encode([
                'status' => 'error',
                'code' => 'VERIFIED_ASSETS_EXIST',
                'verifiedCount' => $verifiedCount,
                'message' => "Penghapusan ditolak! Terdapat $verifiedCount aset pada desa ini yang sudah diverifikasi/disahkan. Batalkan pengesahan seluruh aset tersebut terlebih dahulu sebelum mengosongkan data desa."
            ]);
            exit;
        }

        $newAsets = [];
        $deletedIds = isset($db['deletedIds']) && is_array($db['deletedIds']) ? $db['deletedIds'] : [];
        $removedIds = [];

        foreach ($asets as $a) {
            if (!is_array($a)) continue;
            if (($a['desaId'] ?? '') === $desaId) {
                $aid = $a['id'] ?? '';
                if ($aid !== '') {
                    $removedIds[] = $aid;
                    if (!in_array($aid, $deletedIds)) {
                        $deletedIds[] = $aid;
                    }
                }
                if (!empty($a['fotoAset']) && is_array($a['fotoAset'])) {
                    foreach ($a['fotoAset'] as $p) {
                        if (is_string($p) && strpos($p, '/uploads/') === 0) {
                            @unlink(__DIR__ . $p);
                        }
                    }
                }
                if (!empty($a['fotoBast']) && is_string($a['fotoBast']) && strpos($a['fotoBast'], '/uploads/') === 0) {
                    @unlink(__DIR__ . $a['fotoBast']);
                }
            } else {
                $newAsets[] = $a;
            }
        }

        if ($clearVerifikasi) {
            if (isset($db['verifikasiList']) && is_array($db['verifikasiList'])) {
                $db['verifikasiList'] = array_values(array_filter($db['verifikasiList'], function($v) use ($desaId) {
                    if (!is_array($v)) return false;
                    $vDesa = $v['desaId'] ?? ($v['asetSnapshot']['desaId'] ?? '');
                    return $vDesa !== $desaId;
                }));
            }
            if (isset($db['pengesahanList']) && is_array($db['pengesahanList'])) {
                $db['pengesahanList'] = array_values(array_filter($db['pengesahanList'], function($p) use ($desaId) {
                    return is_array($p) && ($p['desaId'] ?? '') !== $desaId;
                }));
            }
        }

        $db['asets'] = $newAsets;
        $db['deletedIds'] = $deletedIds;
        saveDatabase($dbFile, $db);
        releaseDbLock($lockFp);
        echo json_encode([
            'status' => 'success',
            'message' => 'Berhasil mengosongkan ' . count($removedIds) . ' aset desa pada cPanel',
            'desaId' => $desaId,
            'deletedCount' => count($removedIds),
            'deletedIds' => $removedIds,
            'totalAset' => count($newAsets)
        ]);
        break;

    case 'save_announcement':
        if ($method !== 'POST') {
            http_response_code(405);
            echo json_encode(['status' => 'error', 'message' => 'Method not allowed']);
            exit;
        }
        $raw = file_get_contents('php://input');
        $ann = json_decode($raw, true);
        if (!$ann || !is_array($ann) || empty($ann['message'])) {
            http_response_code(400);
            echo json_encode(['status' => 'error', 'message' => 'Isi pesan siaran wajib diisi']);
            exit;
        }
        $lockFp = acquireDbLock($dbFile);
        $db = getDatabase($dbFile) ?: [];
        $annId = !empty($ann['id']) ? (string)$ann['id'] : ('ann-' . time() . '-' . substr(md5(uniqid()), 0, 5));
        $newAnn = [
            'id' => $annId,
            'title' => !empty($ann['title']) ? (string)$ann['title'] : 'Pemberitahuan Penting SIPADES',
            'message' => (string)$ann['message'],
            'senderName' => !empty($ann['senderName']) ? (string)$ann['senderName'] : 'Super Admin Sirombu',
            'createdAt' => !empty($ann['createdAt']) ? (string)$ann['createdAt'] : date('c'),
            'priority' => !empty($ann['priority']) ? (string)$ann['priority'] : 'warning',
            'active' => isset($ann['active']) ? (bool)$ann['active'] : true,
            'targetAudience' => !empty($ann['targetAudience']) ? (string)$ann['targetAudience'] : 'all'
        ];

        $deletedAnnIds = isset($db['deletedAnnouncementIds']) && is_array($db['deletedAnnouncementIds'])
            ? array_values(array_filter($db['deletedAnnouncementIds'], function($did) use ($annId) { return $did !== $annId; }))
            : [];
        $existingAnns = isset($db['announcements']) && is_array($db['announcements']) ? $db['announcements'] : [];
        $filteredAnns = array_values(array_filter($existingAnns, function($a) use ($annId, $deletedAnnIds) {
            return is_array($a) && !empty($a['id']) && $a['id'] !== $annId && !in_array($a['id'], $deletedAnnIds);
        }));
        array_unshift($filteredAnns, $newAnn);

        $db['announcements'] = $filteredAnns;
        $db['deletedAnnouncementIds'] = $deletedAnnIds;
        $db['announcementUpdatedAt'] = date('c');
        saveDatabase($dbFile, $db);
        releaseDbLock($lockFp);
        echo json_encode([
            'status' => 'success',
            'message' => 'Pesan siaran berhasil disimpan dan disebarkan ke seluruh pengguna',
            'announcement' => $newAnn,
            'announcements' => $filteredAnns
        ]);
        break;

    case 'delete_announcement':
        if ($method !== 'POST') {
            http_response_code(405);
            echo json_encode(['status' => 'error', 'message' => 'Method not allowed']);
            exit;
        }
        $raw = file_get_contents('php://input');
        $body = json_decode($raw, true);
        $annId = isset($_GET['id']) ? trim((string)$_GET['id']) : trim((string)($body['id'] ?? ''));
        if (!$annId) {
            http_response_code(400);
            echo json_encode(['status' => 'error', 'message' => 'ID pesan diperlukan']);
            exit;
        }
        $lockFp = acquireDbLock($dbFile);
        $db = getDatabase($dbFile) ?: [];
        $deletedAnnIds = isset($db['deletedAnnouncementIds']) && is_array($db['deletedAnnouncementIds'])
            ? $db['deletedAnnouncementIds']
            : [];
        if (!in_array($annId, $deletedAnnIds)) {
            $deletedAnnIds[] = $annId;
        }
        $existingAnns = isset($db['announcements']) && is_array($db['announcements']) ? $db['announcements'] : [];
        $remainingAnns = array_values(array_filter($existingAnns, function($a) use ($annId, $deletedAnnIds) {
            return is_array($a) && !empty($a['id']) && $a['id'] !== $annId && !in_array($a['id'], $deletedAnnIds);
        }));

        $db['announcements'] = $remainingAnns;
        $db['deletedAnnouncementIds'] = $deletedAnnIds;
        $db['announcementUpdatedAt'] = date('c');
        saveDatabase($dbFile, $db);
        releaseDbLock($lockFp);
        echo json_encode([
            'status' => 'success',
            'message' => 'Pesan siaran berhasil dicabut / dihapus permanen',
            'id' => $annId,
            'announcements' => $remainingAnns
        ]);
        break;

    case 'update_user_password':
        if ($method !== 'POST') {
            http_response_code(405);
            echo json_encode(['status' => 'error', 'message' => 'Method not allowed']);
            exit;
        }
        $raw = file_get_contents('php://input');
        $body = json_decode($raw, true);
        $userId = trim((string)($body['userId'] ?? ''));
        $oldPassword = trim((string)($body['oldPassword'] ?? ''));
        $newPassword = trim((string)($body['newPassword'] ?? ''));
        if (!$userId || !$oldPassword || strlen($newPassword) < 4) {
            http_response_code(400);
            echo json_encode(['status' => 'error', 'message' => 'ID pengguna, kata sandi lama, dan kata sandi baru (minimal 4 karakter) wajib diisi']);
            exit;
        }
        $lockFp = acquireDbLock($dbFile);
        $db = getDatabase($dbFile) ?: [];
        $usersList = isset($db['users']) && is_array($db['users']) ? $db['users'] : [];
        $foundIdx = -1;
        foreach ($usersList as $idx => $u) {
            if (is_array($u) && ($u['id'] ?? '') === $userId) {
                $foundIdx = $idx;
                break;
            }
        }
        if ($foundIdx < 0) {
            // If cPanel users list is empty/uninitialized or doesn't include this user yet, accept fallbackUser only if provided cleanly
            $fallbackUser = isset($body['fallbackUser']) && is_array($body['fallbackUser']) ? $body['fallbackUser'] : null;
            if ($fallbackUser && ($fallbackUser['id'] ?? '') === $userId && ($fallbackUser['role'] ?? '') !== 'inspektorat') {
                if (trim((string)($fallbackUser['password'] ?? '')) !== $oldPassword) {
                    releaseDbLock($lockFp);
                    http_response_code(403);
                    echo json_encode(['status' => 'error', 'message' => 'Kata sandi lama tidak sesuai']);
                    exit;
                }
                $fallbackUser['password'] = $newPassword;
                $usersList[] = $fallbackUser;
                $foundIdx = count($usersList) - 1;
            } else {
                releaseDbLock($lockFp);
                http_response_code(404);
                echo json_encode(['status' => 'error', 'code' => 'USER_NOT_FOUND', 'message' => 'Akun pengguna belum tersimpan di server']);
                exit;
            }
        } else {
            $targetUser = $usersList[$foundIdx];
            if (($targetUser['role'] ?? '') === 'inspektorat') {
                releaseDbLock($lockFp);
                http_response_code(403);
                echo json_encode(['status' => 'error', 'message' => 'Akun Inspektorat tidak diizinkan mengubah data']);
                exit;
            }
            if (trim((string)($targetUser['password'] ?? '')) !== $oldPassword) {
                releaseDbLock($lockFp);
                http_response_code(403);
                echo json_encode(['status' => 'error', 'message' => 'Kata sandi lama tidak sesuai']);
                exit;
            }
            // Hanya perbarui kata sandi; email, role, dan desaId terkunci
            $usersList[$foundIdx]['password'] = $newPassword;
        }
        $db['users'] = $usersList;
        saveDatabase($dbFile, $db);
        releaseDbLock($lockFp);
        echo json_encode([
            'status' => 'success',
            'message' => 'Kata sandi berhasil diperbarui dan tersinkronisasi ke cPanel',
            'user' => $usersList[$foundIdx]
        ]);
        break;

    case 'update_user_photo':
        if ($method !== 'POST') {
            http_response_code(405);
            echo json_encode(['status' => 'error', 'message' => 'Method not allowed']);
            exit;
        }
        $raw = file_get_contents('php://input');
        $body = json_decode($raw, true);
        $userId = trim((string)($body['userId'] ?? ''));
        $fotoPetugas = isset($body['fotoPetugas']) && is_string($body['fotoPetugas']) ? trim($body['fotoPetugas']) : '';
        if (!$userId) {
            http_response_code(400);
            echo json_encode(['status' => 'error', 'message' => 'ID pengguna wajib diisi']);
            exit;
        }
        $lockFp = acquireDbLock($dbFile);
        $db = getDatabase($dbFile) ?: [];
        $usersList = isset($db['users']) && is_array($db['users']) ? $db['users'] : [];
        $foundIdx = -1;
        foreach ($usersList as $idx => $u) {
            if (is_array($u) && ($u['id'] ?? '') === $userId) {
                $foundIdx = $idx;
                break;
            }
        }
        $savedPhoto = !empty($fotoPetugas) ? savePhotoFile($fotoPetugas, 'foto-petugas', $userId . '_petugas') : '';
        if ($foundIdx < 0) {
            $fallbackUser = isset($body['fallbackUser']) && is_array($body['fallbackUser']) ? $body['fallbackUser'] : null;
            if ($fallbackUser && ($fallbackUser['id'] ?? '') === $userId && ($fallbackUser['role'] ?? '') !== 'inspektorat') {
                $fallbackUser['fotoPetugas'] = $savedPhoto;
                $usersList[] = $fallbackUser;
                $foundIdx = count($usersList) - 1;
            } else {
                releaseDbLock($lockFp);
                http_response_code(404);
                echo json_encode(['status' => 'error', 'code' => 'USER_NOT_FOUND', 'message' => 'Akun pengguna belum tersimpan di server']);
                exit;
            }
        } else {
            if (($usersList[$foundIdx]['role'] ?? '') === 'inspektorat') {
                releaseDbLock($lockFp);
                http_response_code(403);
                echo json_encode(['status' => 'error', 'message' => 'Akun Inspektorat tidak diizinkan mengubah data']);
                exit;
            }
            $usersList[$foundIdx]['fotoPetugas'] = $savedPhoto;
        }
        $db['users'] = $usersList;
        saveDatabase($dbFile, $db);
        releaseDbLock($lockFp);
        echo json_encode([
            'status' => 'success',
            'message' => 'Foto petugas berhasil diperbarui di cPanel',
            'user' => $usersList[$foundIdx]
        ]);
        break;

    case 'zip_info':
        $zipFile = __DIR__ . '/sipades-web-sirombu.zip';
        if (!file_exists($zipFile)) {
            http_response_code(404);
            echo json_encode(['exists' => false, 'error' => 'Berkas sipades-web-sirombu.zip belum tersedia']);
            exit;
        }
        $sz = filesize($zipFile);
        echo json_encode([
            'exists' => true,
            'filename' => 'sipades-web-sirombu.zip',
            'sizeBytes' => $sz,
            'sizeMB' => number_format($sz / (1024 * 1024), 2, '.', ''),
            'modified' => date('c', filemtime($zipFile)),
            'integrity' => 'valid_info_zip'
        ]);
        break;

    case 'zip_base64':
        $zipFile = __DIR__ . '/sipades-web-sirombu.zip';
        if (!file_exists($zipFile)) {
            http_response_code(404);
            echo json_encode(['status' => 'error', 'message' => 'Berkas zip tidak ditemukan']);
            exit;
        }
        $data = file_get_contents($zipFile);
        echo json_encode([
            'status' => 'success',
            'filename' => 'sipades-web-sirombu.zip',
            'size' => strlen($data),
            'sizeKB' => round(strlen($data) / 1024, 1),
            'base64' => base64_encode($data)
        ]);
        break;

    case 'full_backup_info':
        $zipFile = __DIR__ . '/sipades-full-backup-sirombu.zip';
        $uploadsDir = __DIR__ . '/uploads';
        $buildRequested = isset($_GET['build']) && $_GET['build'] === '1';

        $dbNow = getDatabase($dbFile);
        $totalAsetsNow = is_array($dbNow['asets'] ?? null) ? count($dbNow['asets']) : 0;

        $countUploadPhotos = function ($dir) {
            if (!is_dir($dir)) return 0;
            $cnt = 0;
            try {
                $it = new RecursiveIteratorIterator(
                    new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS)
                );
                foreach ($it as $f) {
                    if ($f->isFile()) {
                        $bn = strtolower($f->getFilename());
                        if ($bn !== '.htaccess' && $bn !== 'index.html' && $bn !== 'index.php') {
                            $cnt++;
                        }
                    }
                }
            } catch (Throwable $e) {
                return $cnt;
            }
            return $cnt;
        };

        $totalPhotosNow = $countUploadPhotos($uploadsDir);

        $buildFullBackupNow = function () use ($zipFile, $uploadsDir, $totalAsetsNow, $totalPhotosNow) {
            @set_time_limit(180);
            @ini_set('memory_limit', '512M');

            if (!class_exists('ZipArchive')) {
                return ['ok' => false, 'error' => 'Ekstensi PHP ZipArchive tidak aktif di hosting ini'];
            }

            $tmpZip = $zipFile . '.tmp';
            if (file_exists($tmpZip)) {
                @unlink($tmpZip);
            }

            try {
                $zip = new ZipArchive();
                if ($zip->open($tmpZip, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
                    return ['ok' => false, 'error' => 'Gagal membuat berkas arsip ZIP sementara di server'];
                }

                $rootDir = __DIR__;
                $totalFiles = 0;
                $pendingBatch = 0;

                $flushZipIfNeeded = function () use (&$zip, &$pendingBatch, $tmpZip) {
                    if ($pendingBatch >= 150) {
                        $zip->close();
                        $zip = new ZipArchive();
                        if ($zip->open($tmpZip) !== true) {
                            throw new RuntimeException('Gagal membuka kembali arsip ZIP sementara saat penulisan bertahap');
                        }
                        $pendingBatch = 0;
                    }
                };

                $topFiles = [
                    'index.html',
                    'cpanel-api.php',
                    '.htaccess',
                    'sipades_database.json',
                    'favicon.ico',
                    'favicon.png',
                    'favicon.svg',
                    'favicon-16x16.png',
                    'favicon-32x32.png',
                    'apple-touch-icon.png',
                    'logo_nias_barat.png',
                    'logo_nias_barat.svg',
                    'robots.txt',
                    'sitemap.xml',
                ];
                foreach ($topFiles as $tf) {
                    $full = $rootDir . '/' . $tf;
                    if (is_file($full) && is_readable($full)) {
                        $zip->addFile($full, $tf);
                        $totalFiles++;
                        $pendingBatch++;
                    }
                }

                $alreadyCompressedExt = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf', 'zip', 'mp4'];
                $addDirRecursive = function ($absDir, $relPrefix, $skipSubdir = null) use (&$zip, &$totalFiles, &$pendingBatch, $flushZipIfNeeded, $alreadyCompressedExt) {
                    if (!is_dir($absDir)) return;
                    $it = new RecursiveIteratorIterator(
                        new RecursiveDirectoryIterator($absDir, FilesystemIterator::SKIP_DOTS)
                    );
                    $baseLen = strlen(rtrim($absDir, '/\\')) + 1;
                    foreach ($it as $fileInfo) {
                        if (!$fileInfo->isFile() || !$fileInfo->isReadable()) continue;
                        $fullPath = $fileInfo->getPathname();
                        $relInside = str_replace('\\', '/', substr($fullPath, $baseLen));
                        if ($skipSubdir !== null && ($relInside === $skipSubdir || strpos($relInside, $skipSubdir . '/') === 0)) {
                            continue;
                        }
                        $ext = strtolower(pathinfo($fullPath, PATHINFO_EXTENSION));
                        if ($ext === 'zip' || $ext === 'tmp' || $ext === 'lock') continue;
                        $entryName = rtrim($relPrefix, '/') . '/' . $relInside;
                        $zip->addFile($fullPath, $entryName);
                        if (in_array($ext, $alreadyCompressedExt, true) && method_exists($zip, 'setCompressionName')) {
                            @$zip->setCompressionName($entryName, ZipArchive::CM_STORE);
                        }
                        $totalFiles++;
                        $pendingBatch++;
                        $flushZipIfNeeded();
                    }
                };

                $addDirRecursive($rootDir . '/assets', 'assets', 'aistudio');
                $addDirRecursive($uploadsDir, 'uploads');

                $readme = "=================================================================\r\n"
                    . "FULL BACKUP PINDAH HOSTING - SIPADES SIROMBU\r\n"
                    . "Tanggal Backup: " . date('Y-m-d H:i:s') . "\r\n"
                    . "Total Aset: " . $totalAsetsNow . " | Total Foto Uploads: " . $totalPhotosNow . "\r\n"
                    . "=================================================================\r\n\r\n"
                    . "CARA PINDAH KE HOSTING CPANEL BARU:\r\n"
                    . "1. Masuk ke cPanel hosting baru -> File Manager -> public_html.\r\n"
                    . "2. Upload file sipades-full-backup-sirombu.zip ini ke public_html.\r\n"
                    . "3. Klik kanan -> Extract ke /public_html.\r\n"
                    . "4. Pastikan file index.html, cpanel-api.php, .htaccess, sipades_database.json,\r\n"
                    . "   folder assets/, dan folder uploads/ berada langsung di public_html.\r\n"
                    . "5. Akses domain baru Anda — seluruh data aset, akun, dan foto langsung aktif.\r\n";
                $zip->addFromString('PANDUAN-PINDAH-HOSTING.txt', $readme);
                $totalFiles++;

                if (!$zip->close() || !file_exists($tmpZip)) {
                    @unlink($tmpZip);
                    return ['ok' => false, 'error' => 'Gagal menyelesaikan penulisan arsip ZIP di server'];
                }

                if (!@rename($tmpZip, $zipFile)) {
                    @copy($tmpZip, $zipFile);
                    @unlink($tmpZip);
                }

                $sz = @filesize($zipFile) ?: 0;
                return [
                    'ok' => true,
                    'sizeBytes' => $sz,
                    'sizeMB' => number_format($sz / (1024 * 1024), 2, '.', ''),
                    'modified' => date('c', @filemtime($zipFile) ?: time()),
                    'totalFiles' => $totalFiles,
                ];
            } catch (Throwable $e) {
                @unlink($tmpZip);
                return ['ok' => false, 'error' => 'Kesalahan server saat menyusun ZIP: ' . $e->getMessage()];
            }
        };

        if ($buildRequested) {
            // Hindari rebuild berulang jika baru saja dibuat < 10 detik yang lalu
            $recentlyBuilt = file_exists($zipFile) && (time() - (@filemtime($zipFile) ?: 0) < 10) && (@filesize($zipFile) > 50000);
            if ($recentlyBuilt) {
                $sz = filesize($zipFile);
                echo json_encode([
                    'exists' => true,
                    'filename' => 'sipades-full-backup-sirombu.zip',
                    'sizeBytes' => $sz,
                    'sizeMB' => number_format($sz / (1024 * 1024), 2, '.', ''),
                    'modified' => date('c', filemtime($zipFile)),
                    'totalAsets' => $totalAsetsNow,
                    'totalPhotos' => $totalPhotosNow,
                ]);
                exit;
            }
            $built = $buildFullBackupNow();
            if (!$built['ok']) {
                http_response_code(500);
                echo json_encode(['exists' => false, 'error' => $built['error']]);
                exit;
            }
            echo json_encode([
                'exists' => true,
                'filename' => 'sipades-full-backup-sirombu.zip',
                'sizeBytes' => $built['sizeBytes'],
                'sizeMB' => $built['sizeMB'],
                'modified' => $built['modified'],
                'totalAsets' => $totalAsetsNow,
                'totalPhotos' => $totalPhotosNow,
                'totalFiles' => $built['totalFiles'],
            ]);
            exit;
        }

        if (file_exists($zipFile) && (@filesize($zipFile) > 50000)) {
            $sz = filesize($zipFile);
            echo json_encode([
                'exists' => true,
                'filename' => 'sipades-full-backup-sirombu.zip',
                'sizeBytes' => $sz,
                'sizeMB' => number_format($sz / (1024 * 1024), 2, '.', ''),
                'modified' => date('c', filemtime($zipFile)),
                'totalAsets' => $totalAsetsNow,
                'totalPhotos' => $totalPhotosNow,
            ]);
        } else {
            echo json_encode([
                'exists' => true,
                'needsBuild' => true,
                'filename' => 'sipades-full-backup-sirombu.zip',
                'sizeBytes' => 0,
                'sizeMB' => 'Siap Dibuat',
                'modified' => date('c'),
                'totalAsets' => $totalAsetsNow,
                'totalPhotos' => $totalPhotosNow,
            ]);
        }
        break;

    case 'full_backup_chunk':
        $zipFile = __DIR__ . '/sipades-full-backup-sirombu.zip';
        if (!file_exists($zipFile)) {
            header('Content-Type: application/json; charset=utf-8');
            http_response_code(404);
            echo json_encode(['error' => 'Berkas sipades-full-backup-sirombu.zip belum dibuat di server']);
            exit;
        }
        $totalSize = filesize($zipFile);
        $offset = max(0, intval($_GET['offset'] ?? 0));
        $reqLen = intval($_GET['length'] ?? (4 * 1024 * 1024));
        if ($reqLen <= 0) $reqLen = 4 * 1024 * 1024;
        $maxChunk = 8 * 1024 * 1024;
        $length = min(max(1, $reqLen), $maxChunk, max(0, $totalSize - $offset));

        if ($offset >= $totalSize || $length <= 0) {
            header('Content-Type: application/json; charset=utf-8');
            http_response_code(416);
            echo json_encode(['error' => 'Offset melebihi ukuran file', 'totalSize' => $totalSize]);
            exit;
        }

        $fp = @fopen($zipFile, 'rb');
        if (!$fp) {
            header('Content-Type: application/json; charset=utf-8');
            http_response_code(500);
            echo json_encode(['error' => 'Gagal membaca berkas Full Backup']);
            exit;
        }
        fseek($fp, $offset);
        $buf = fread($fp, $length);
        fclose($fp);

        while (ob_get_level()) {
            ob_end_clean();
        }
        header('Content-Type: application/octet-stream');
        header('Content-Length: ' . strlen($buf));
        header('X-Total-Size: ' . $totalSize);
        header('X-Chunk-Offset: ' . $offset);
        header('Access-Control-Expose-Headers: Content-Length, X-Total-Size, X-Chunk-Offset');
        echo $buf;
        exit;

    case 'download_full_backup':
        $zipFile = __DIR__ . '/sipades-full-backup-sirombu.zip';
        if (!file_exists($zipFile)) {
            header('Content-Type: application/json; charset=utf-8');
            http_response_code(404);
            echo json_encode(['error' => 'Berkas sipades-full-backup-sirombu.zip belum dibuat. Jalankan full_backup_info&build=1 terlebih dahulu.']);
            exit;
        }
        $totalSize = filesize($zipFile);
        while (ob_get_level()) {
            ob_end_clean();
        }
        header('Content-Type: application/zip');
        header('Content-Disposition: attachment; filename="sipades-full-backup-sirombu.zip"');
        header('Content-Length: ' . $totalSize);
        header('Access-Control-Expose-Headers: Content-Length, Content-Disposition');
        readfile($zipFile);
        exit;

    default:
        http_response_code(404);
        echo json_encode(['status' => 'error', 'message' => 'Action tidak ditemukan']);
        break;
}
