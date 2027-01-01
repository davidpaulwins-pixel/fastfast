export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

export function fileMimeType(file: File): string {
  if (file.type) return file.type.toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'pdf') return 'application/pdf';
  return '';
}

export function validateUploadFile(file: File, allowPdf: boolean): string | null {
  if (file.size <= 0) return 'The file is empty.';
  if (file.size > MAX_UPLOAD_BYTES) return 'The file is larger than 2 MB.';
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (allowPdf) allowed.push('application/pdf');
  if (!allowed.includes(fileMimeType(file))) {
    return allowPdf ? 'Use a JPG, PNG, WEBP or PDF file.' : 'Use a JPG, PNG or WEBP file.';
  }
  return null;
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the file. Try again.'));
    reader.readAsDataURL(file);
  });
}
