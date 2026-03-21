

## Completed Fixes

### 1. ✅ Fix totalHM showing -3,270 (OperationLogView.tsx)
- Skip equipment with `hm_pending = true`
- Only add positive HM deltas (ignore negative results)

### 2. ✅ Fix equipment with "operasi" status not showing in cards-only view (PublicCardViewsOnly.tsx)
- Added "operasi" to `isMeaningfulStatus` filter alongside breakdown/maintenance

### 3. ✅ Create shared auto-notes generator (autoNotesGenerator.ts)
- New utility `generateFullAutoNotes()` reusable from both forms
- Generates: Ringkasan, Cuaca, Weather timeline, Sumber cuaca, Lokasi pit, HM/KM/Operator pending, BBM pending, Breakdown/Maintenance

### 4. ✅ Fix auto_notes in useShareableLinks approval
- After merge/insert, regenerates full auto_notes using `generateFullAutoNotes`
- Fetches final equipment logs and operation log data from DB

### 5. ✅ Fix auto_notes in PublicSubmitForm auto-approve
- Replaced weather-only auto_notes update with full `generateFullAutoNotes` call
- Now generates complete auto_notes matching OperationLogForm format

### 6. ✅ Fix weather button crash in edit mode (WeatherTimeline.tsx)
- Added Date validation before calling `formatDateLocal`
- Prevents blank page by catching invalid dates early

### 7. ✅ Fix Indonesian number parsing (indonesianNumber.ts)
- Single dot + 3 digits heuristic now also checks digits before dot
- "3241.952" (4 digits before dot) → treated as decimal = 3241.952 ✓
- "1.549" (1 digit before dot) → treated as thousand separator = 1549 ✓

### 9. ✅ Fix pending display in QuickInputTable (Excel mode)
- HM/KM/Fuel inputs now show empty value + "Pending" placeholder when pending is ON
- KM total calculation now checks `!eq.km_pending` (was missing)
- KM total display shows "Pending" text like HM does
- Partial data (only start or only end) no longer produces negative totals

### 10. ✅ Fix PDF/Excel export for pending & partial data
- operationLogExport: KM section checks `km_pending`, shows "Pending"
- operationLogExport: HM/KM totals require both start AND end > 0
- publicExport: Same partial data fix for Excel and PDF exports
- No more -123 KM total in exports
### 8. ✅ Fix pit breakdown volume display (PublicCardViewsOnly.tsx)
- Format numeric volumes as Indonesian format when loading from DB
- Prevents re-parsing from treating decimal dot as thousand separator
### 11. ✅ Fix auto-notes partial HM/KM formatting
- Changed from newline-separated bullets to inline semicolons (stays as one note entry)
### 12. ✅ Split PDF notes into two columns
- PDF "CATATAN & KENDALA" now has separate "Catatan Sistem" and "Catatan / Kendala" columns
- Weather timeline text stripped from manual notes display
### 13. ✅ Fix negative KM/HM totals in detail PDF
- totalKM and totalHMProduction calculations now require both start AND end > 0
### 14. ✅ Fix data sync from admin edits to public submit form
- Reset `hasPrefilledRef` on realtime updates so prefill re-runs with fresh data
- Added `equipment_logs` realtime subscription for deletion sync
- Changed `shouldShowPrefill` to only show "Sblm:" when user changed value away from prefilled
### 15. ✅ Remove duplicate "Cuaca" label in PublicSubmitForm
- Skip outer `<Label>` when fieldId is 'weather' since WeatherTimeline has its own title
### 16. ✅ Modernize PostDownloadReminder dialog
- Added customizable title (stored in localStorage)
- Bullet lines rendered with CheckCircle2 icons instead of plain dashes
- Live preview in settings dialog
- Switch component for enable/disable toggle
### 17. ✅ Fix revision form using stale approvedSubmissionData
- Reversed data priority: live equipment_logs/operation_logs → approvedSubmissionData fallback
- Prefilled values snapshot now uses live DB data first
- Revision mode restores equipment from existingEquipmentLogs first
- Revision mode restores production data from existingData (live) first
### 18. ✅ Fix weather timeline in cards-views-only
- Card view now parses weather timeline from notes/auto_notes tags
- Shows time ranges (e.g., Cerah 06:00-11:00, Hujan 11:00-17:00)
- Falls back to simple weather display for single-entry weather
### 19. ✅ Fix localStorage draft overwriting server data
- Draft restore skipped when existingEquipmentLogs or existingData available
- Prevents stale draft from overriding admin edits
### 20. ✅ Fix weather timeline in revision mode
- Revision mode now parses weather from notes timeline tag → auto_notes tag → weather string
- Ensures multi-segment weather (cerah/hujan/cerah) persists across revision edits
### 21. ✅ Stock Ore Auto-Update + Realtime Sync
- Enabled Realtime on `operation_logs` and `equipment_logs` tables
- Created DB trigger `recalculate_malam_stock_ore` to auto-recalculate stock_ore server-side
- Reduced staleTime from 5min to 30s so realtime invalidation triggers refetch
- Removed redundant client-side stock_ore recalculation from useUpdateOperationLog
### 22. ✅ Fix stock_ore stale data + pagi display
- Batch recalculated ALL malam stock_ore values from earliest date
- Recreated trigger to also fire on `mining_volume` updates
- OperationLogView: pagi shift now fetches and shows same-date malam stock_ore
- PublicCardViewsOnly: pagi shift now fetches malam stock_ore instead of showing 0
### 23. ✅ UI/UX Improvements for Operation Log
- Tabs (Semua/Harian/Mingguan/Bulanan) centered on mobile, left-aligned on desktop
- Search bar separated; Filter button on left, list/chart toggle on right
- Calendar navigation (`< Maret 2026 >`) centered on mobile
- Reminder dialog: left-right justified layout (not centered)
- Public navbar: animated "Laporan Operasional" → "Silica Jayaraya Mineral" transition (sky-blue color)
- Chart shadows removed (left/right fade gradients)
- Desktop chart scroll threshold lowered from 8 to 5 (all charts scrollable)
- WeatherSummaryChart now receives forceFullWidth for PDF export
- Auto-navigate always goes to latest date (overrides stale localStorage)
### 24. ✅ Fix Ringkasan format + Category Edit + Mobile Charts
- Removed "X Data Operasional" from Ringkasan in OperationLogForm, PublicSubmitForm, autoNotesGenerator, operationLogExport
- Changed "Alat Produksi" → "Unit Produksi" in all Ringkasan generators
- CategoryEditDialog: Operator textbox now hidden when toggle is off
- CategoryEditDialog: Added HM/KM default value textboxes (shown per toggle)
- Mobile charts: Increased minWidthPerItem for better mobile rendering
- Status Alat pie chart: Smaller radius + font on mobile to prevent label cutoff
- Export regex updated to match all old Ringkasan formats (Data Operasional, Alat Produksi, Unit)
### 25. ✅ Fix filter/date state persistence + layout + charts + Sblm labels
- OperationLogList: sessionStorage flag prevents auto-navigate to latestDate after first visit
- Desktop layout: filter+display toggle moved to right of tabs row; calendar moved below-left
- Rain chart: added barSize=20 + barCategoryGap for thinner bars matching BBM chart
- Rain chart tooltip: text colors changed to amber-600 (Pagi) and blue-600 (Malam) for visibility
- PublicSubmitForm handleClearAll: keeps prefilledValues so "Sblm:" labels appear after clearing
- PublicSubmitForm "Batal" revision button: resets manualClearRef so auto-redirect works
- PublicEquipmentTable: fuel-link columns (time/HM/KM) Sblm labels now use shouldShowPrefill logic
### 26. ✅ Fix mobile PDF export charts rendering
- OperationLogCharts: Added `forceDesktop` prop to override `isMobile` → all 50+ mobile checks use desktop dimensions
- OperationLogView: `captureCharts()` sets `forceDesktopCharts=true`, waits 800ms for re-render, forces minWidth 1200px + overflow visible on each chart element, passes `windowWidth: 1200` to html2canvas
- OperationLogList: All 4 `OperationLogCharts` instances pass `forceDesktop={isCapturingForExport}`
