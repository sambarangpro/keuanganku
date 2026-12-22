/**
 * TAMBAHAN SERVER LISENSI: pemantau penyimpanan Google.
 * Pasang sebagai FILE BARU di proyek Apps Script (jangan menimpa file yang sudah ada), lalu
 * Terapkan > Kelola penerapan > Versi baru. Hasilnya tampil di Dev Portal.
 *
 * Saat penyimpanan Google penuh, Google menolak semua penulisan, sehingga lisensi baru tidak tercatat.
 */
function cekPenyimpananGoogle_() {
  var cache = CacheService.getScriptCache();
  try { var c = cache.get("CEK_PENYIMPANAN"); if (c) return JSON.parse(c); } catch (e) {}

  var h = { used: 0, limit: 0, writable: null, checkedAt: Date.now() };
  // Drive + Gmail + Foto (angka yang sama dengan one.google.com/storage)
  try {
    var r = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/about?fields=storageQuota", {
      headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() }, muteHttpExceptions: true
    });
    if (r.getResponseCode() === 200) {
      var q = JSON.parse(r.getContentText()).storageQuota || {};
      h.used = Number(q.usage) || 0;
      h.limit = Number(q.limit) || 0;
    }
  } catch (e1) {}
  if (!h.used) {
    try { h.used = Number(DriveApp.getStorageUsed()) || 0; h.limit = Number(DriveApp.getStorageLimit()) || 0; } catch (e2) {}
  }
  // Bukti langsung: coba menulis ke spreadsheet lisensi, lalu baca lagi
  try {
    var ss = getSpreadsheet();
    var sh = ss.getSheetByName("Status_Sistem");
    if (!sh) { sh = ss.insertSheet("Status_Sistem", ss.getNumSheets()); sh.hideSheet(); }
    var tanda = "cek-" + h.checkedAt;
    sh.getRange(1, 1).setValue(tanda);
    SpreadsheetApp.flush();
    h.writable = String(sh.getRange(1, 1).getValue()) === tanda;
  } catch (e3) { h.writable = false; }

  try { cache.put("CEK_PENYIMPANAN", JSON.stringify(h), 600); } catch (e4) {}
  return h;
}

// Sisipkan hasilnya ke data Dev Portal (kata sandi admin tetap diperiksa oleh fungsi aslinya)
if (typeof adminGetData === "function" && !adminGetData.denganPenyimpanan) {
  var adminGetDataAsli_ = adminGetData;
  adminGetData = function (params) {
    var res = adminGetDataAsli_(params);
    if (res && res.success) { try { res.googleStorage = cekPenyimpananGoogle_(); } catch (e) {} }
    return res;
  };
  adminGetData.denganPenyimpanan = true;
}
