// Định dạng số theo quy tắc của người dùng: dấu CHẤM = thập phân, dấu PHẨY = hàng nghìn (1,234.5).
// Áp dụng mọi nơi, không dùng kiểu Việt (1.234,5).

/** 1234.5 → "1,234.5" (tối đa `maxDecimals` chữ số thập phân, bỏ số 0 thừa) */
export function fmtNum(n: number, maxDecimals = 1): string {
  if (!isFinite(n)) return '–'
  return n.toLocaleString('en-US', { maximumFractionDigits: maxDecimals })
}

/**
 * Đọc số người dùng gõ: phẩy = hàng nghìn, chấm = thập phân. "1,250.5" → 1250.5.
 * Bàn phím số của iPhone (vùng VN) chỉ có dấu phẩy: "62,5" không thể là hàng nghìn
 * (nhóm nghìn luôn đủ 3 số) nên hiểu là 62.5.
 */
export function parseNum(text: string): number | undefined {
  let t = text.trim().replace(/\s/g, '')
  if (!t) return undefined
  if (/^-?\d{1,3}(,\d{3})+(\.\d*)?$/.test(t)) t = t.replace(/,/g, '')
  else if (!t.includes('.') && /^-?\d*,\d{0,2}$/.test(t)) t = t.replace(',', '.')
  const v = Number(t)
  return isNaN(v) ? undefined : v
}
