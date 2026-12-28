/**
 * TAMBAHAN SERVER LISENSI: membaca hitungan tulisan tangan (Kalkulator > mode Tulis Tangan).
 *
 * Cara pasang:
 * 1. Buka proyek Apps Script server lisensi.
 * 2. Tambah FILE BARU (tombol +, pilih Skrip), beri nama "hitung-tulisan". Jangan menimpa file yang
 *    sudah ada, dan biarkan file ini di urutan paling bawah.
 * 3. Tempel seluruh isi berkas ini, lalu Simpan.
 * 4. Terapkan > Kelola penerapan > ikon pensil > Versi: Versi baru > Terapkan.
 *    (Jangan membuat penerapan baru, supaya alamat server tidak berubah.)
 *
 * Hanya menjawab akun pemilik. Memakai kunci AI Gemini yang sudah ada di server (dipakai fitur baca
 * foto nota). Kalau kunci tidak ketemu, tambahkan Properti Skrip bernama GEMINI_API_KEY
 * (Setelan Proyek > Properti Skrip). Berkas ini tidak berisi kunci atau data pribadi.
 */
var HT_MODEL_ = ["gemini-flash-latest", "gemini-3.8-flash", "gemini-3.6-flash", "gemini-2.5-flash"];
var HT_NAMA_KUNCI_ = ["GEMINI_API_KEY", "GEMINI_KEY", "GEMINI_APIKEY", "GOOGLE_AI_KEY", "GOOGLE_API_KEY", "AI_API_KEY", "API_KEY_GEMINI", "GEMINI"];

var HT_PERINTAH_ = [
  "Gambar ini berisi hitungan yang ditulis tangan (jari atau pena) oleh pengguna Indonesia.",
  "Baca setiap hitungan secara terpisah. Biasanya satu baris satu hitungan. Urutkan dari atas ke bawah, lalu dari kiri ke kanan.",
  "Untuk tiap hitungan isi:",
  "- baca: hitungan dalam bentuk yang bisa dihitung mesin. Hanya boleh berisi angka (titik sebagai desimal, TANPA pemisah ribuan), operator + - * / ^ ( ) % !, fungsi sqrt( cbrt( sin( cos( tan( asin( acos( atan( ln( log( abs(, serta konstanta pi dan e. Jangan sertakan tanda = dan apa pun sesudahnya.",
  "- jawab: hasil hitungan itu sebagai angka (titik sebagai desimal, tanpa pemisah ribuan).",
  "- samaDengan: true bila pengguna sudah menulis tanda = di akhir hitungan itu, selain itu false.",
  "- box: kotak pembatas tulisan hitungan itu, [ymin, xmin, ymax, xmax], skala 0 sampai 1000 terhadap ukuran gambar.",
  "Aturan angka Indonesia: titik di antara kelompok tiga angka adalah pemisah ribuan (12.500 berarti 12500), koma adalah desimal (2,5 berarti 2.5).",
  "Singkatan: rb atau ribu berarti dikali 1000, jt atau juta dikali 1000000, M atau miliar dikali 1000000000. Tulis hasil kalinya langsung (50rb menjadi 50000, 1,5jt menjadi 1500000). Abaikan tulisan Rp.",
  "Tanda x, tanda silang, atau titik tengah berarti kali (*). Tanda titik dua atau tanda bagi berarti bagi (/). Pecahan bertingkat ditulis (atas)/(bawah). Pangkat ditulis ^. Sudut dalam derajat.",
  "Kalau hitungan berupa persamaan dengan huruf yang dicari (misalnya 2x + 3 = 11), isi baca dengan persamaannya apa adanya dan jawab dengan penyelesaiannya (misalnya x = 4).",
  "Kalau pengguna sudah menulis jawaban sendiri setelah tanda =, abaikan jawaban itu dan hitung sendiri.",
  "Jangan menebak tulisan yang tidak ada. Kalau tidak ada hitungan yang terbaca, kembalikan items kosong.",
  "Jawab HANYA dengan JSON, tanpa kalimat lain, persis berbentuk:",
  '{"items":[{"baca":"12500*3+4000","jawab":"41500","samaDengan":true,"box":[120,40,260,810]}]}'
].join("\n");

function htMiripKunci_(v) { return typeof v === "string" && /^AIza[0-9A-Za-z_\-]{30,}$/.test(v.trim()); }

/** Cari kunci AI Gemini yang sudah ada di server: Properti Skrip lebih dulu, lalu variabel di kode. */
function htKunciAi_() {
  var props = {};
  try { props = PropertiesService.getScriptProperties().getProperties() || {}; } catch (e) {}
  var i, k;
  for (i = 0; i < HT_NAMA_KUNCI_.length; i++) { k = props[HT_NAMA_KUNCI_[i]]; if (k && String(k).trim()) return String(k).trim(); }
  for (k in props) { if (/gemini|genai|generative/i.test(k) && /key|kunci/i.test(k) && String(props[k]).trim()) return String(props[k]).trim(); }
  for (k in props) { if (htMiripKunci_(props[k])) return props[k].trim(); }
  for (i = 0; i < HT_NAMA_KUNCI_.length; i++) {
    try { var v = eval(HT_NAMA_KUNCI_[i]); if (htMiripKunci_(v)) return v.trim(); } catch (e2) {}
  }
  try { for (k in this) { if (/gemini/i.test(k) && htMiripKunci_(this[k])) return this[k].trim(); } } catch (e3) {}
  return "";
}

function htPanggil_(model, kunci, isi) {
  return UrlFetchApp.fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
    method: "post", contentType: "application/json", headers: { "x-goog-api-key": kunci },
    payload: JSON.stringify(isi), muteHttpExceptions: true
  });
}

/** Daftar model yang dicoba: yang terakhir berhasil, model fitur nota (bila ada), lalu cadangan. */
function htDaftarModel_() {
  var d = [], cache = CacheService.getScriptCache();
  try { var c = cache.get("HT_MODEL_OK"); if (c) d.push(c); } catch (e) {}
  ["GEMINI_MODEL", "GEMINI_MODEL_NAME", "AI_MODEL"].forEach(function (n) {
    try { var v = eval(n); if (typeof v === "string" && /^gemini/i.test(v)) d.push(v.replace(/^models\//, "")); } catch (e2) {}
  });
  try { var p = PropertiesService.getScriptProperties().getProperty("GEMINI_MODEL"); if (p) d.push(String(p).trim().replace(/^models\//, "")); } catch (e3) {}
  HT_MODEL_.forEach(function (m) { d.push(m); });
  return d.filter(function (m, i) { return m && d.indexOf(m) === i; });
}

/** Kalau semua nama model di atas sudah tidak ada, tanyakan daftar model ke Google lalu pilih "flash" terbaru. */
function htModelDariDaftar_(kunci) {
  try {
    var r = UrlFetchApp.fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": kunci }, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) return "";
    var ms = (JSON.parse(r.getContentText()).models || []).filter(function (m) {
      var n = String(m.name || "");
      return (m.supportedGenerationMethods || []).indexOf("generateContent") >= 0 && /flash/i.test(n) &&
        !/lite|image|tts|audio|live|embed|8b/i.test(n);
    }).map(function (m) { return String(m.name).replace(/^models\//, ""); });
    var versi = function (a) { return parseFloat((a.match(/(\d+(\.\d+)?)/) || [0, 0])[1]) || 0; };
    var coba = function (a) { return /preview|exp|thinking/i.test(a) ? 1 : 0; };
    ms.sort(function (a, b) { return coba(a) - coba(b) || versi(b) - versi(a) || a.length - b.length; });
    return ms[0] || "";
  } catch (e) { return ""; }
}

function htAmbilTeks_(json) {
  var c = json && json.candidates && json.candidates[0];
  var parts = (c && c.content && c.content.parts) || [];
  return parts.map(function (p) { return p && typeof p.text === "string" && !p.thought ? p.text : ""; }).join("").trim();
}

function htRapikan_(teks) {
  var t = String(teks || "").replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  var o = JSON.parse(t);
  var arr = Array.isArray(o) ? o : (o && Array.isArray(o.items) ? o.items : []);
  return arr.slice(0, 20).map(function (x) {
    x = x || {};
    var box = Array.isArray(x.box) && x.box.length === 4 ? x.box.map(Number) : null;
    if (box && box.some(function (n) { return !isFinite(n); })) box = null;
    return { baca: String(x.baca == null ? "" : x.baca).slice(0, 300), jawab: String(x.jawab == null ? "" : x.jawab).slice(0, 120), samaDengan: x.samaDengan === true, box: box };
  }).filter(function (x) { return x.baca || x.jawab; });
}

function hitungTulisan_(params) {
  var pemilik = false;
  try { pemilik = typeof isOwnerToken_ === "function" && isOwnerToken_(params.token); } catch (e) {}
  if (!pemilik) return { success: false, code: "BUKAN_PEMILIK", message: "Mode tulis tangan hanya untuk akun pemilik." };

  var img = String(params.image || ""), mime = String(params.mime || "image/jpeg");
  if (!img) return { success: false, message: "Tulisan tidak terkirim." };
  if (img.length > 2500000) return { success: false, message: "Gambar tulisan terlalu besar." };
  if (!/^image\/(jpeg|png|webp)$/.test(mime)) mime = "image/jpeg";

  // Batas wajar agar tidak ada permintaan beruntun tanpa henti
  try {
    var cache = CacheService.getScriptCache(), kMenit = "HT_N_" + Math.floor(Date.now() / 60000);
    var n = Number(cache.get(kMenit) || 0) + 1;
    cache.put(kMenit, String(n), 120);
    if (n > 40) return { success: false, code: "SIBUK", message: "Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi." };
  } catch (e1) {}

  var kunci = htKunciAi_();
  if (!kunci) return { success: false, code: "KUNCI_AI", message: "Kunci AI tidak ditemukan di server. Tambahkan Properti Skrip GEMINI_API_KEY." };

  var isi = {
    contents: [{ role: "user", parts: [{ text: HT_PERINTAH_ }, { inline_data: { mime_type: mime, data: img } }] }],
    generationConfig: { temperature: 0, responseMimeType: "application/json" }
  };

  var models = htDaftarModel_(), sudahTanya = false, pesan = "";
  for (var i = 0; i < models.length; i++) {
    var r, kode, teks;
    try {
      r = htPanggil_(models[i], kunci, isi); kode = r.getResponseCode(); teks = r.getContentText();
      // Bila versi API menolak setelan tambahan, ulangi tanpa setelan itu (bentuk JSON sudah diminta di perintah)
      if (kode === 400 && /unknown name|invalid json payload|generation_?config|response_?mime/i.test(teks) && isi.generationConfig) {
        delete isi.generationConfig;
        r = htPanggil_(models[i], kunci, isi); kode = r.getResponseCode(); teks = r.getContentText();
      }
    } catch (eF) { pesan = "Server tidak bisa menghubungi AI."; continue; }

    if (kode === 200) {
      var items;
      try { items = htRapikan_(htAmbilTeks_(JSON.parse(teks))); }
      catch (eP) { pesan = "Jawaban AI tidak terbaca. Coba tulis lebih jelas."; continue; }
      try { CacheService.getScriptCache().put("HT_MODEL_OK", models[i], 21600); } catch (eC) {}
      return { success: true, data: { items: items } };
    }
    if (kode === 404 || (kode === 400 && /model|not found|not supported/i.test(teks))) {
      pesan = "Model AI tidak tersedia.";
      if (i === models.length - 1 && !sudahTanya) { sudahTanya = true; var m = htModelDariDaftar_(kunci); if (m && models.indexOf(m) < 0) models.push(m); }
      continue;
    }
    if (kode === 429) return { success: false, code: "SIBUK", message: "AI sedang penuh (batas pemakaian). Coba lagi sebentar." };
    if (kode === 401 || kode === 403 || (kode === 400 && /api key/i.test(teks))) return { success: false, code: "KUNCI_AI", message: "Kunci AI di server ditolak Google. Periksa kuncinya." };
    if (kode >= 500) { pesan = "AI sedang gangguan. Coba lagi sebentar."; continue; }
    return { success: false, message: "AI menolak permintaan (kode " + kode + ")." };
  }
  return { success: false, message: pesan || "Tulisan belum bisa dibaca." };
}

// Sisipkan aksi baru tanpa mengubah file utama. Aksi lain diteruskan ke fungsi aslinya.
if (typeof handleRequest === "function" && !handleRequest.denganHitungTulisan) {
  var handleRequestAsliHT_ = handleRequest;
  handleRequest = function (params) {
    if (params && params.action === "hitung_tulisan") {
      var res;
      try { res = hitungTulisan_(params); }
      catch (e) { res = { success: false, message: "Server gagal membaca tulisan." }; }
      return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
    }
    return handleRequestAsliHT_(params);
  };
  handleRequest.denganHitungTulisan = true;
}
