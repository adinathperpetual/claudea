// Indian number formatting and amount-in-words (lakh / crore system).

export function inr(n, { symbol = '₹', decimals = 0 } = {}) {
  const v = Number(n || 0);
  return symbol + v.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigits(n) {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
}
function threeDigits(n) {
  const h = Math.floor(n / 100), r = n % 100;
  return [h ? ONES[h] + ' Hundred' : '', r ? twoDigits(r) : ''].filter(Boolean).join(' ');
}

/** 1234567 → "Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven" */
export function numberToWordsIndian(num) {
  let n = Math.floor(Math.abs(Number(num) || 0));
  if (n === 0) return 'Zero';
  const parts = [];
  const crore = Math.floor(n / 10000000); n %= 10000000;
  const lakh = Math.floor(n / 100000); n %= 100000;
  const thousand = Math.floor(n / 1000); n %= 1000;
  if (crore) parts.push((crore >= 100 ? numberToWordsIndian(crore) : twoDigits(crore)) + ' Crore');
  if (lakh) parts.push(twoDigits(lakh) + ' Lakh');
  if (thousand) parts.push(twoDigits(thousand) + ' Thousand');
  if (n) parts.push(threeDigits(n));
  return parts.join(' ');
}

/** "Rupees Twelve Thousand Five Hundred Only" (with paise when present). */
export function amountInWords(amount) {
  const v = Math.round(Number(amount || 0) * 100) / 100;
  const rupees = Math.floor(Math.abs(v));
  const paise = Math.round((Math.abs(v) - rupees) * 100);
  let s = 'Rupees ' + numberToWordsIndian(rupees);
  if (paise) s += ' and ' + twoDigits(paise) + ' Paise';
  return (v < 0 ? 'Minus ' : '') + s + ' Only';
}
