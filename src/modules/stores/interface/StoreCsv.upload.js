import multer from 'multer';
import { ValidationException } from '../../../shared/domain/AppError.js';

const CSV_MIMES = ['text/csv', 'application/csv', 'application/vnd.ms-excel', 'text/plain'];
export const MAX_STORE_CSV_BYTES = 1 * 1024 * 1024;

export const storeCsvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_STORE_CSV_BYTES, files: 1 },
  fileFilter(_req, file, cb) {
    if (CSV_MIMES.includes(String(file?.mimetype ?? '').toLowerCase())) return cb(null, true);
    return cb(new ValidationException('Upload a CSV file'));
  },
});
