import { S3Client } from '@aws-sdk/client-s3';

const endpoint = process.env.R2_ENDPOINT ?? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
const usesCloudflareR2 = endpoint.includes('.r2.cloudflarestorage.com');

export const r2Client = new S3Client({
  region: process.env.R2_REGION ?? 'auto',
  endpoint,
  forcePathStyle: !usesCloudflareR2,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
});

export const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME!;
export const R2_PUBLIC_URL = process.env.R2_PUBLIC_URL!;
