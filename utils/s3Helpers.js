import { GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getS3Client } from '../config/s3.js';

const getBucket = () => {
  const bucket = process.env.AWS_S3_BUCKET;
  if (!bucket) throw new Error('AWS_S3_BUCKET not configured in .env');
  return bucket;
};

export const generatePresignedUrl = async (s3Key, expiresInSeconds = 900) => {
  const command = new GetObjectCommand({
    Bucket: getBucket(),
    Key:    s3Key,
  });
  return getSignedUrl(getS3Client(), command, { expiresIn: expiresInSeconds });
};

export const deleteFromS3 = async (s3Key) => {
  if (!s3Key) return;
  const command = new DeleteObjectCommand({
    Bucket: getBucket(),
    Key:    s3Key,
  });
  await getS3Client().send(command);
};
