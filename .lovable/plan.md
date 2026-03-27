

## Rencana Perbaikan: Stock Ore, Duplikat Unit, dan WhatsApp Notes

### Ringkasan Masalah
1. **Stock Ore salah perhitungan** — hanya mengambil dari `malam shift hari sebelumnya` (H-1), tidak fallback ke tanggal sebelumnya yang ada datanya
2. **Duplikat unit terhitung sebagai unit baru** di operasiCount, x/35 list, auto_notes, dan PDF/XLSX
3. **Delete button di admin edit** — semua row bisa dihapus termasuk bawaan template; seharusnya hanya duplikat yang bisa dihapus
4. **Duplikat di /submit (hm_km)** — tidak ada icon duplikat; textbox duplikat saling terhubung (edit 1 berubah semua)
5. **WhatsApp notes terpotong "..."** — mode formal truncate ke 150 karakter
6. **Fitur UX duplikat** — konfirmasi/info saat menekan tombol Copy, auto-notes mencatat unit yang diduplikat
7. **Re-implementasi fix yang sudah di-undo** — prefill 0→kosong, single-line no dash, weather prediksi/historis, tooltip, mobile scroll, dll

---

### 1. Fix Stock Ore Calculation

**File**: `src/hooks/useOperationLogs.tsx` — `usePreviousDayStockOre`

**Masalah**: Hanya query `previousDate + shift=malam`. Jika H-1 tidak ada laporan malam, return 0.

**Solusi**: Query stock_ore dari laporan terakhir yang tanggal+shift ≤ tanggal saat ini. Gunakan ordering `date DESC, shift DESC` (malam > pagi) dengan `limit(1)`:

```sql
SELECT stock_ore FROM operation_logs 
WHERE deleted_at IS NULL 
  AND stock_ore IS NOT NULL AND stock_ore != 0
  AND (date < currentDate OR (date = currentDate AND shift < currentShift))
ORDER BY date DESC, (CASE shift WHEN 'malam' THEN 1 ELSE 0 END) DESC
LIMIT 1
```

Ini memastikan jika ada gap tanggal, tetap mengambil stock_ore terakhir yang tersedia.

---

### 2. Fix Duplikat Unit Counting

**Files**: 
- `src/pages/OperationLogList.tsx` line 2153 — `operasiCount` menghitung raw rows
- `src/utils/autoNotesGenerator.ts` — `generateFullAutoNotes` sudah gunakan `Set` by code (benar), tapi verifikasi ulang
- `src/components/operation-log/ExportDialog.tsx` — WhatsApp message unit count
- `src/utils/operationLogExport.ts` — PDF/XLSX export

**Solusi**: 
- Di `OperationLogList.tsx` line 2153: ganti `eqLogs.filter(eq => eq.is_production && eq.status === 'operasi').length` → count unique `equipment_code` yang status operasi
- Di `autoNotesGenerator.ts`: pastikan `operasiCount` dan total unit menggunakan `Set` by `equipment_code` (sudah ada tapi verifikasi `getUniqueCountByStatus`)
- Di export: sama, unique by equipment_code

---

### 3. Fix Delete Protection di Admin Edit (`/tools/operation-log/.../edit`)

**File**: `src/components/operation-log/EquipmentLogForm.tsx`, `src/components/operation-log/QuickInputTable.tsx`

**Masalah**: Di admin form, semua row bisa dihapus. Tidak ada `_isDuplicate` flag.

**Solusi**:
- Tambahkan `_isDuplicate` flag ke `EquipmentLogInput` type
- Di `EquipmentLogForm.tsx`: saat load dari existing data, detect duplikat berdasarkan `equipment_code` yang sama berurutan → tandai row ke-2+ sebagai `_isDuplicate`
- Row bawaan template (non-duplikat) tidak bisa dihapus; hanya duplikat dan manual yang bisa dihapus
- Di `QuickInputTable.tsx`: sama — row pertama per equipment_code tidak bisa dihapus

---

### 4. Fix Duplikat di `/submit` (hm_km link type)

**File**: `src/components/operation-log/PublicEquipmentTable.tsx`

**Masalah**: 
- Link type `hm_km` tidak tampilkan icon Copy
- Textbox duplikat saling terhubung (referensi objek sama)

**Solusi**:
- Tampilkan icon Copy untuk link type `production` dan `hm_km` (bukan hanya `production`)
- Di `handleDuplicateEquipment`: pastikan `structuredClone` atau spread yang deep — saat ini sudah buat objek baru, tapi cek apakah `onDataChange` menyebabkan referensi terhubung
- Pastikan setiap row duplikat adalah objek independen

---

### 5. Fix WhatsApp Notes Truncation

**File**: `src/components/operation-log/ExportDialog.tsx` line 353

**Masalah**: `isFormal && malamNote.length > 150 ? malamNote.substring(0, 150) + '...'`

**Solusi**: Hapus truncation — tampilkan catatan lengkap di kedua mode (formal dan lengkap). Atau naikkan limit signifikan (500+ karakter).

---

### 6. UX Duplikat — Konfirmasi & Auto-Notes

**Files**: `PublicEquipmentTable.tsx`, `QuickInputTable.tsx`, `EquipmentLogForm.tsx`, `autoNotesGenerator.ts`

**Solusi**:
- **Tekan 1x → tampilkan toast info**: "Tekan sekali lagi untuk menduplikat [EXC 01]. Berguna jika unit ini dioperasikan oleh lebih dari 1 operator/shift."
- **Tekan 2x (dalam 3 detik) → duplikat terjadi**: Row baru muncul
- **Auto-notes**: Tambahkan line seperti "EXC 01: 2 operator (duplikat)" jika ada unit yang diduplikat
- **No. column**: Baris duplikat tampilkan "↳" bukan angka (sudah ada di PublicEquipmentTable, perlu tambah di QuickInputTable dan EquipmentLogForm)

---

### 7. Re-implementasi Fix yang Di-Undo

**Files yang terpengaruh**:

| Fix | File | Perubahan |
|-----|------|-----------|
| Prefill 0→kosong | `OperationLogForm.tsx`, `PublicSubmitForm.tsx` | Gunakan falsy check untuk production fields |
| Single-line no dash | `notesUtils.ts`, `PublicSubmitForm.tsx` | Hitung content lines, skip dash jika 1 line |
| Double-dash regex | `notesUtils.ts` | Regex `^(?:[-•]\s*)+` |
| Tooltip "?" text | `PublicCardViewsOnly.tsx` | Update teks popover |
| Card view description | `PublicCardViewsOnly.tsx` | Singkat menjadi "Revisi? Klik 'Edit Perubahan' di bawah." |
| Weather Prediksi/Historis | `PublicSubmitForm.tsx` | Cek apakah shift sudah selesai |
| Mobile scroll template | `EquipmentTemplateSelector.tsx` | Tambah `overflow-y-auto` |

---

### Detail Teknis

```text
Stock Ore Fix Flow:
  Form opens → usePreviousDayStockOre(date, shift)
    OLD: query date=H-1, shift=malam → miss if H-1 has no data
    NEW: query date < current OR (date=current AND shift before)
         ORDER BY date DESC, shift_order DESC
         LIMIT 1 → always gets latest available stock_ore

Duplicate Count Fix:
  OLD: eqLogs.filter(eq => status === 'operasi').length  →  counts raw rows
  NEW: new Set(eqLogs.filter(eq => status === 'operasi').map(eq => eq.equipment_code)).size

Double-tap Duplicate:
  State: lastDupClick = { index, timestamp }
  1st click → toast info, save timestamp
  2nd click within 3s → execute duplicate
  After 3s → reset
```

### Urutan Implementasi

1. Fix stock ore query (`useOperationLogs.tsx`)
2. Fix duplikat counting di semua tempat (`OperationLogList`, `autoNotesGenerator`, `ExportDialog`, exports)
3. Tambah `_isDuplicate` ke admin form + delete protection
4. Fix duplikat di /submit hm_km + textbox independence
5. Fix WhatsApp truncation
6. Implement double-tap UX + auto-notes duplikat
7. Re-implement semua fix yang di-undo

