-- Hapus duplikat data, pertahankan hanya record dengan data lengkap yang baru diinsert
WITH duplicates AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY date, shift 
           ORDER BY 
             -- Prioritaskan record dengan mining_volume yang TIDAK NULL
             CASE WHEN mining_volume IS NOT NULL THEN 1 ELSE 2 END,
             -- Lalu prioritaskan yang terbaru
             created_at DESC
         ) as rn
  FROM operation_logs
  WHERE date >= '2026-01-01' AND date <= '2026-01-19'
)
DELETE FROM operation_logs
WHERE id IN (SELECT id FROM duplicates WHERE rn > 1)