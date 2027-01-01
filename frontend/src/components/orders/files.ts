/** File types the server accepts for design references (it verifies the content too). */
export const ACCEPTED_FILES = "image/jpeg,image/png,image/webp,application/pdf";
export const ACCEPTED_IMAGES = "image/jpeg,image/png,image/webp";
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function validateFile(file: File, accepted: string = ACCEPTED_FILES): string | undefined {
  if (!accepted.split(",").includes(file.type)) {
    return `${file.name}: upload a JPG, PNG or WebP image${accepted.includes("pdf") ? ", or a PDF" : ""}.`;
  }
  if (file.size > MAX_FILE_BYTES) return `${file.name}: files must be 10 MB or smaller.`;
  if (file.size === 0) return `${file.name}: the file is empty.`;
  return undefined;
}
