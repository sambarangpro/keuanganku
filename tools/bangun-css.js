#!/usr/bin/env node
/* Membuat ulang gaya Tailwind siap pakai di index.html (blok <style id="kp-tw">).
   Pengaturan Tailwind dibaca dari index.html sendiri (penanda KP-TW-CFG), jadi sumbernya hanya satu.
   Cara pakai: cd tools && npm install && node bangun-css.js */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), FILE = path.join(ROOT, 'index.html');

function between(s, a, b) {
  const i = s.indexOf(a); if (i < 0) throw new Error('Penanda tidak ditemukan: ' + a);
  if (s.indexOf(a, i + a.length) >= 0) throw new Error('Penanda muncul lebih dari sekali: ' + a);
  const j = s.indexOf(b, i + a.length); if (j < 0) throw new Error('Penanda tidak ditemukan: ' + b);
  return [i + a.length, j];
}

const html = fs.readFileSync(FILE, 'utf8');
const [c0, c1] = between(html, '/*KP-TW-CFG*/', '/*KP-TW-CFG-END*/');
const [u0, u1] = between(html, '/*KP-TW-UTIL*/', '/*KP-TW-UTIL-END*/');
const [n0, n1] = between(html, '/*KP-TW-NOOP*/', '/*KP-TW-NOOP-END*/');
const [s0, s1] = between(html, '<!--KP-TW:START-->', '<!--KP-TW:END-->');
if (!(c1 < n0 && u1 < n0 && n1 < s0)) throw new Error('Urutan penanda di index.html tidak seperti yang diharapkan.');
const cfg = JSON.parse(html.slice(c0, c1));
const UTIL = new Function('return ' + html.slice(u0, u1).trim())();

/* Yang dipindai: index.html tanpa blok gaya lama & tanpa daftar lama, supaya hasilnya tidak bergantung pada hasil sebelumnya */
const isi = html.slice(0, n0) + '[]' + html.slice(n1, s0) + html.slice(s1);
const T = n => path.join(__dirname, '.tmp-' + n);
fs.writeFileSync(T('isi.html'), isi);
fs.writeFileSync(T('in.css'), '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n');
fs.writeFileSync(T('tailwind.config.js'),
  'module.exports = Object.assign(' + JSON.stringify(cfg) + ', { content: [' + JSON.stringify(T('isi.html')) + '],' +
  ' plugins: [require("@tailwindcss/forms"), require("@tailwindcss/container-queries")] });\n');
try {
  execFileSync(process.execPath, [require.resolve('tailwindcss/lib/cli.js'), '-c', T('tailwind.config.js'), '-i', T('in.css'), '-o', T('out.css'), '--minify'],
    { cwd: __dirname, stdio: ['ignore', 'ignore', 'inherit'] });
  const css = fs.readFileSync(T('out.css'), 'utf8').trim();
  if (/<\/style/i.test(css) || css.length < 20000) throw new Error('Hasil CSS tidak wajar, index.html tidak diubah.');

  /* Kelas yang ada di CSS hasil */
  const known = new Set(); let m; const re = /\.((?:\\[0-9a-fA-F]{1,6} ?|\\.|[\w-])+)/g;
  while ((m = re.exec(css))) known.add(m[1].replace(/\\([0-9a-fA-F]{1,6}) ?/g, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/\\(.)/g, '$1'));
  /* Kata di sumber yang mirip kelas Tailwind tetapi memang tidak menghasilkan gaya (mis. salah ketik lama, kelas buatan sendiri).
     Didaftar agar pengaman di aplikasi tidak memuat mesin Tailwind hanya karena kata-kata ini. */
  const noop = [...new Set(isi.split(/[\s"'`<>]+/))]
    .filter(t => t.length <= 60 && /^[A-Za-z0-9_\-:.\/\[\]()%#!,&>~+*=@]+$/.test(t) && UTIL.test(t) && !known.has(t)).sort();

  const out = html.slice(0, n0) + JSON.stringify(noop) + html.slice(n1, s0) + '<style id="kp-tw">' + css + '</style>' + html.slice(s1);
  if (out !== html) fs.writeFileSync(FILE, out);
  console.log((out !== html ? 'index.html diperbarui' : 'Tidak ada perubahan') + ': ' + known.size + ' kelas, ' + Math.round(css.length / 1024) + ' KB, ' + noop.length + ' kata diabaikan.');
} finally {
  for (const n of ['isi.html', 'in.css', 'tailwind.config.js', 'out.css']) { try { fs.unlinkSync(T(n)); } catch (e) {} }
}
