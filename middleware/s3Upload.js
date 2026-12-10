import multer from 'multer';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { getS3Client } from '../config/s3.js';

const ALLOWED_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'image/png',
  'image/jpeg',
  'application/zip',
];

const fileFilter = (req, file, cb) => {
  if (ALLOWED_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`File type not allowed: ${file.mimetype}`), false);
  }
};

const isS3Configured = () =>
  process.env.USE_LOCAL_STORAGE !== 'true' &&
  Boolean(
    process.env.AWS_S3_BUCKET &&
    process.env.AWS_ACCESS_KEY_ID &&
    process.env.AWS_SECRET_ACCESS_KEY &&
    process.env.AWS_REGION
  );

const saveBufferLocally = async (file) => {
  const uploadDir = path.resolve('uploads');
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  const ext = path.extname(file.originalname).toLowerCase();
  const filename = `${uuidv4()}${ext}`;
  const fullPath = path.join(uploadDir, filename);
  await fs.promises.writeFile(fullPath, file.buffer);
  file.filename = filename;
  file.path = fullPath;
};

// Middleware factory — tries S3 and falls back to local disk if S3 is not active
export const uploadToS3 = {
  single: (fieldName) => (req, res, next) => {
    const upload = multer({
      storage: multer.memoryStorage(),
      fileFilter,
      limits: { fileSize: 15 * 1024 * 1024 },
    });

    upload.single(fieldName)(req, res, async (err) => {
      if (err) return next(err);
      if (!req.file) return next();

      if (isS3Configured()) {
        const ext = path.extname(req.file.originalname).toLowerCase();
        const key = `documents/${uuidv4()}${ext}`;
        try {
          const client = getS3Client();
          await client.send(
            new PutObjectCommand({
              Bucket: process.env.AWS_S3_BUCKET,
              Key: key,
              Body: req.file.buffer,
              ContentType: req.file.mimetype,
              ServerSideEncryption: 'AES256',
              Metadata: {
                originalName: req.file.originalname,
                uploadedBy: req.user?._id?.toString() || 'unknown',
                uploadedAt: new Date().toISOString(),
              },
            })
          );
          req.file.key = key;
          req.file.location = `https://${process.env.AWS_S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;
          return next();
        } catch (s3Err) {
          console.warn(`S3 upload unavailable (${s3Err.message}); falling back to local uploads/ storage.`);
        }
      }

      try {
        await saveBufferLocally(req.file);
        return next();
      } catch (diskErr) {
        return next(diskErr);
      }
    });
  },
};
