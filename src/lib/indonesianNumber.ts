/**
 * Helper functions for handling Indonesian number format
 * In Indonesia: 
 * - Dot (.) is used as thousand separator
 * - Comma (,) is used as decimal separator
 * Example: 1.234,56 = one thousand two hundred thirty four point fifty six
 */

/**
 * Parse Indonesian number format to standard number
 * Handles various formats:
 * - "2.821,00" -> 2821.00 (Indonesian format: dot=thousand, comma=decimal)
 * - "2821,00" -> 2821.00 (comma as decimal, no thousand separator)
 * - "2821.00" -> 2821.00 (standard format)
 * - "2821" -> 2821 (integer)
 */
export function parseIndonesianNumber(value: string): number {
  if (!value || value.trim() === '') return 0;
  
  const str = value.toString().trim();
  
  // Check if it's Indonesian format (has both dot and comma, with comma after dot)
  const hasDot = str.includes('.');
  const hasComma = str.includes(',');
  
  let normalized = str;
  
  if (hasDot && hasComma) {
    // Indonesian format: "2.821,00" -> remove dots (thousand separator), replace comma with dot
    normalized = str.replace(/\./g, '').replace(',', '.');
  } else if (hasComma && !hasDot) {
    // Only comma - treat as decimal separator: "2821,00" -> "2821.00"
    normalized = str.replace(',', '.');
  } else if (hasDot && !hasComma) {
    // Only dot - could be thousand separator or decimal
    // If there are multiple dots, they're thousand separators
    const dotCount = (str.match(/\./g) || []).length;
    if (dotCount > 1) {
      // Multiple dots = thousand separators: "2.821.000" -> "2821000"
      normalized = str.replace(/\./g, '');
    } else {
      // Single dot - check if it's a thousand separator or decimal separator
      const dotIndex = str.indexOf('.');
      const beforeDot = str.substring(0, dotIndex);
      const afterDot = str.substring(dotIndex + 1);
      // It's a thousand separator only if:
      // - exactly 3 digits after dot AND
      // - 1-3 digits before dot (e.g. "1.549", "12.500", "123.456")
      // If there are 4+ digits before dot (e.g. "3241.952"), treat as decimal
      if (/^\d{3}$/.test(afterDot) && /^\d{1,3}$/.test(beforeDot)) {
        // It's a thousand separator: "1.549" -> "1549"
        normalized = str.replace('.', '');
      }
      // Otherwise treat as decimal (standard format): "3241.952" stays as is
    }
  }
  
  const result = parseFloat(normalized);
  return isNaN(result) ? 0 : result;
}

/**
 * Format number to Indonesian string (with comma as decimal separator)
 * Converts 1234.56 -> "1.234,56"
 */
export function formatIndonesianNumber(value: number | string, decimals: number = 2): string {
  const num = typeof value === 'string' ? parseIndonesianNumber(value) : value;
  if (isNaN(num)) return '0';
  
  return num.toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

/**
 * Format calculation result to Indonesian format
 * Used specifically for displaying calculated totals (Total Jam, Total KM)
 * Converts 10.00 -> "10,00" (always shows exact decimals)
 */
export function formatIndonesianDecimal(value: number, decimals: number = 2): string {
  if (isNaN(value)) return '0';
  
  return value.toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/**
 * Normalize input value - allows both dot and comma as decimal separator
 * Used for controlled input fields
 * Returns the string value that can be stored and later parsed
 * NOTE: Do NOT use this in onChange - let user type what they want
 */
export function normalizeNumberInput(value: string): string {
  // Allow digits, comma, dot, and minus sign
  // Replace comma with dot for consistency in storage
  return value.replace(',', '.');
}

/**
 * Check if a string represents a valid number (allowing Indonesian format)
 */
export function isValidNumber(value: string): boolean {
  if (!value || value.trim() === '') return true; // Empty is valid
  const parsed = parseIndonesianNumber(value);
  return !isNaN(parsed);
}
