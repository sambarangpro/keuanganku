# Alat bantu pengembang

Folder ini **tidak dipakai oleh aplikasi**. Isinya alat untuk menyiapkan gaya tampilan (Tailwind) lebih dulu,
supaya aplikasi tidak perlu menghitung gaya di HP pengguna setiap kali layar berubah.

## Kapan dijalankan
Setiap kali kelas Tailwind di `index.html` ditambah atau diubah (misalnya `class="mt-3 text-sm"`).

## Cara menjalankan
```
cd tools
npm install        (sekali saja)
node bangun-css.js
```
Hasilnya langsung ditulis ke `index.html`, di blok `<style id="kp-tw">`.

## Kalau lupa dijalankan
Aplikasi tetap aman: bila ada kelas Tailwind yang belum ada di blok itu, aplikasi otomatis memuat mesin
Tailwind seperti dulu (lebih lambat, tetapi tampilan tetap benar). Di konsol browser muncul peringatan `[kpTw]`.
