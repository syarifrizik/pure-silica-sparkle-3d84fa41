

## Rencana Perbaikan: Tooltip Duplikat Mobile + Stock Ore Stats

### Masalah
1. **Tooltip duplikat tidak muncul saat tap 1x di mobile** — Tooltip menggunakan `hover` (cursor), jadi di mobile tidak terlihat. Saat ini hanya warna amber berubah tapi user tidak tahu harus tekan lagi.
2. **Stock Ore di card atas `/tools/operation-log` salah** — `OperationLogStats` mengambil stock_ore terbesar/terakhir dari filtered logs, tapi ada nilai stock_ore yang salah tersimpan di DB (misal 15,254.718 padahal seharusnya 11,894.395). Ini karena recalculation logic hanya jalan manual dan beberapa log punya nilai stock_ore lama yang belum di-update.

---

### Fix 1: Tooltip → Toast pada Tap Pertama

**File**: `src/components/operation-log/PublicEquipmentTable.tsx`

- Import `toast` dari sonner
- Di `handleDuplicateEquipment`, pada first tap (line 672), tambahkan `toast.info()` dengan pesan: `"Tekan sekali lagi untuk duplikat ${equipName}. Berguna jika unit ini punya >1 operator."`
- Tooltip tetap ada sebagai fallback desktop, tapi toast menjamin mobile juga terlihat

**File**: `src/components/operation-log/QuickInputTable.tsx`
- Tambahkan fitur duplikat yang sama (double-tap + toast) jika belum ada — saat ini belum ada fitur Copy di QuickInputTable

---

### Fix 2: Stock Ore di OperationLogStats — Gunakan Data Terakhir yang Benar

**File**: `src/components/operation-log/OperationLogStats.tsx`

**Masalah inti**: `latestStockOre` mengambil stock_ore dari log yang paling baru dengan nilai non-zero. Tapi sorting-nya salah — sort descending by date, lalu cari `shift === 'malam'` dulu. Jika ada log malam dengan stock_ore yang salah (misalnya dari recalc lama), itu yang ditampilkan.

**Solusi**: 
- Sort logs ascending by date + shift (pagi=0, malam=1)
- Resolve stock_ore per log: jika log punya stock_ore non-null/non-0, pakai itu; jika tidak, pakai stock_ore dari log sebelumnya
- Tampilkan stock_ore dari log **terakhir** (terbaru) setelah resolving — bukan raw value dari DB

```ts
const shiftRank = (s?: string) => s === 'malam' ? 1 : 0;
const resolvedLogs = [...logs]
  .sort((a, b) => a.date === b.date ? shiftRank(a.shift) - shiftRank(b.shift) : a.date.localeCompare(b.date))
  .reduce((acc, log) => {
    const prevStock = acc.length > 0 ? acc[acc.length - 1].resolved : 0;
    const resolved = (log.stock_ore != null && log.stock_ore !== 0) ? log.stock_ore : prevStock;
    acc.push({ ...log, resolved });
    return acc;
  }, [] as any[]);
const latestStockOre = resolvedLogs.length > 0 ? resolvedLogs[resolvedLogs.length - 1].resolved : 0;
```

Ini memastikan:
- Jika tanggal 22 Maret stock_ore = 0 atau null di DB, dia ambil dari tanggal 21 (11,894.395)
- Jika ada gap tanggal, tetap propagate nilai terakhir
- Card atas selalu menampilkan stock_ore terbaru yang valid

---

### Ringkasan File yang Diubah

| File | Perubahan |
|------|-----------|
| `PublicEquipmentTable.tsx` | Tambah `toast.info()` pada first tap duplikat |
| `QuickInputTable.tsx` | Tambah fitur duplikat double-tap + toast (jika belum ada) |
| `OperationLogStats.tsx` | Fix logika `latestStockOre` — resolve chain dari log terurut |

