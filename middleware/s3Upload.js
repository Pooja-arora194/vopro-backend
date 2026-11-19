import multer from 'multer';
import multerS3 from 'multer-s3';
import { S3Client } from '@aws-sdk/client-s3';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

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

// Create a fresh S3Client at request time using a custom multer storage
const createS3Storage = () => {
  const client = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
      accessKeyId:     process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
  });

  return multerS3({
    s3: client,
    bucket: (req, file, cb) => cb(null, process.env.AWS_S3_BUCKET),
    serverSideEncryption: 'AES256',
    contentType: multerS3.AUTO_CONTENT_TYPE,
    key: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `documents/${uuidv4()}${ext}`);
    },
    metadata: (req, file, cb) => {
      cb(null, {
        originalName: file.originalname,
        uploadedBy:   req.user?._id?.toString() || 'unknown',
        uploadedAt:   new Date().toISOString(),
      });
    },
  });
};

// Middleware factory — creates storage fresh on each use
export const uploadToS3 = {
  single: (fieldName) => (req, res, next) => {
    const upload = multer({
      storage: createS3Storage(),
      fileFilter,
      limits: { fileSize: 15 * 1024 * 1024 },
    });
    upload.single(fieldName)(req, res, next);
  },
};
