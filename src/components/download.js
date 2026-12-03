// Browser-only helpers for saving files.
export async function saveWorkbook(wb, filename) {
  const XLSX = await import('xlsx');
  XLSX.writeFile(wb, filename, { compression: true });
}

export function saveBytes(bytes, filename, type = 'application/pdf') {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function pdfUrl(bytes) { return URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })); }
