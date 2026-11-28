# Benak — Mind Map & Diagram Editor

Editor mind map dan diagram (flowchart) berbasis web (frontend saja). React + TypeScript + Vite + Zustand.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build
```

## Tampilan

![Mode mind map](docs/screenshots/mindmap-light.png)

![Mode diagram](docs/screenshots/diagram-light.png)

<details>
<summary>Tema gelap</summary>

| Mind map | Diagram |
|---|---|
| ![Mind map, tema gelap](docs/screenshots/mindmap-dark.png) | ![Diagram, tema gelap](docs/screenshots/diagram-dark.png) |

</details>

## Mode Mind map
- Kanvas tak terbatas: geser (seret / scroll), zoom (Ctrl + scroll, pinch), muat ke layar
- Layout otomatis kiri–kanan, garis bezier berwarna per cabang
- Tambah / edit / hapus node lewat keyboard, lipat-buka cabang
- Seret node ke induk lain (termasuk pindah sisi kiri/kanan root)
- Warna cabang, undo/redo (200 langkah), simpan otomatis ke localStorage
- Impor/ekspor JSON, ekspor PNG & SVG, dark mode

## Mode Diagram
- Bentuk: kotak, kotak bulat, elips, diamond, catatan tempel, teks
- Klik titik biru di sisi bentuk → bentuk baru langsung tersambung; seret titik → sambungkan ke bentuk lain
- Garis siku / lengkung / lurus, panah awal/akhir, label di garis
- Pilih banyak (Shift+klik, seret area), geser dengan snap grid, resize (Shift kunci rasio)
- Salin/tempel/duplikat, urutan depan/belakang, warna, undo/redo
- Ekspor PNG/SVG/JSON; impor JSON otomatis berpindah ke mode yang sesuai

Font: [Outfit](https://fonts.google.com/specimen/Outfit) dari Google Fonts (ikut tertanam di ekspor PNG/SVG).
Tema: tombol matahari/bulan di kanan atas — terang, gelap, atau ikuti sistem (tersimpan).

Saklar mode ada di kanan atas; tiap mode punya dokumen sendiri (tersimpan terpisah).
Tekan `?` di aplikasi untuk daftar pintasan keyboard tiap mode.

## Struktur
| File | Isi |
|---|---|
| `src/types.ts` | Model data (`MindMap`, `MindNode`) — tree datar `Record<id, node>` |
| `src/store.ts` | State Zustand: semua operasi dokumen, riwayat undo/redo, autosave |
| `src/measure.ts` | Ukur & bungkus teks via canvas `measureText` |
| `src/layout.ts` | Algoritma layout tree + path garis |
| `src/navigation.ts` | Navigasi panah antar node |
| `src/viewport.ts`, `src/actions.ts` | Pan/zoom/fit |
| `src/keyboard.ts` | Pintasan keyboard global |
| `src/export.ts` | Ekspor SVG/PNG/JSON |
| `src/components/` | Mind map (`Canvas`, `NodeView`, `Panels`) + komponen bersama (`Common`, `Icon`) |
| `src/diagram/` | Mode diagram: `types`, `store`, `geometry` (anchor, routing garis, resize), `DiagramCanvas`, `DiagramEditor`, `keyboard`, `export` |
| `src/mode.ts`, `src/importFile.ts` | Saklar mode & impor file |
| `src/theme.ts` | Tema terang/gelap/sistem |

Ukuran node dihitung dari teks (bukan dari DOM), sehingga layout bersifat deterministik
dan sama persis antara kanvas dan hasil ekspor.
