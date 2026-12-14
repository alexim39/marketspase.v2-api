import multer from 'multer';
import { ValidationException } from '../../../shared/domain/AppError.js';

/** Store product/variant media: images and short videos. */
export const STORE_MEDIA_IMAGE_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
];
export const STORE_MEDIA_VIDEO_MIMES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
];
export const STORE_MEDIA_MIMES = [...STORE_MEDIA_IMAGE_MIMES, ...STORE_MEDIA_VIDEO_MIMES];
export const MAX_STORE_MEDIA_BYTES = 50 * 1024 * 1024;

export function storeMediaFileFilter(_req, file, cb) {
  if (STORE_MEDIA_MIMES.includes(file?.mimetype)) return cb(null, true);
  return cb(new ValidationException(
    `Only store images or videos are allowed (${STORE_MEDIA_MIMES.join(', ')})`,
  ));
}

export const storeMediaUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: storeMediaFileFilter,
  limits: { fileSize: MAX_STORE_MEDIA_BYTES, files: 1 },
});
