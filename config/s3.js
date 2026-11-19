import { S3Client } from '@aws-sdk/client-s3';

let _client = null;

export const getS3Client = () => {
  if (!_client) {
    _client = new S3Client({
      region: process.env.AWS_REGION || 'eu-west-2',
      credentials: {
        accessKeyId:     process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
      },
    });
  }
  return _client;
};
