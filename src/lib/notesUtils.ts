/**
 * Shared utility functions for formatting operation log notes.
 * Used by OperationLogForm, PublicSubmitForm, ExportDialog, and edge functions.
 */

/**
 * Normalize notes: ensure each non-empty line has exactly one "- " prefix.
 * Skips weather timeline tags [Weather Timeline: ...] and empty lines.
 */
export function formatNotesWithDashes(text: string | null | undefined): string | null {
  if (!text || !text.trim()) return text || null;
  const lines = text.split('\n');
  // Count non-empty, non-system lines
  const contentLines = lines.filter(l => {
    const t = l.trim();
    return t && !/^\[/.test(t);
  });
  const isSingleLine = contentLines.length <= 1;
  return lines
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      // Skip weather timeline tags and system lines starting with [
      if (/^\[/.test(trimmed)) return trimmed;
      // Remove ALL existing leading dashes/bullets (handles "- - " double dash)
      const cleaned = trimmed.replace(/^(?:[-•]\s*)+/, '');
      if (!cleaned) return '';
      // Single line: no dash prefix
      if (isSingleLine) return cleaned;
      return `- ${cleaned}`;
    })
    .join('\n');
}

/**
 * Format notes with bullet points for display (e.g., WhatsApp, PDF).
 * Does NOT double-add bullets to lines that already have them.
 */
export function formatNotesWithBullets(notes: string): string {
  const lines = notes
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length <= 1) return notes;
  return (
    '\n' +
    lines
      .map((l) => {
        // Already has a bullet prefix — leave as-is
        if (/^[-•]/.test(l)) return l;
        return `- ${l}`;
      })
      .join('\n')
  );
}

/**
 * Ensure each line of text ends with a period (or other terminal punctuation).
 */
export function ensurePeriod(text: string | null | undefined): string | null {
  if (!text || !text.trim()) return text || null;
  return text
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      if (/[.!?)\]]$/.test(trimmed)) return trimmed;
      return trimmed + '.';
    })
    .join('\n');
}
