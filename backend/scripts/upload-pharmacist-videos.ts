/**
 * One-off: uploads the pharmacist tip videos to the private R2 bucket and verifies each object's size.
 * Local source: frontend/public/media/Video1.mp4 … Video5.mp4 (tip-1 … tip-5).
 * Run from backend/: npx tsx scripts/upload-pharmacist-videos.ts
 * Prints keys and byte counts only; credentials come from backend/.env.
 */
import 'dotenv/config';
import { readFileSync, statSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { S3Client, PutObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { PHARMACIST_VIDEOS, pharmacistVideoKey } from '@aorta-iq/shared';

// Run from backend/ (see header), so the media folder is one level up.
const MEDIA_DIR = resolve(process.cwd(), '../frontend/public/media');

async function main() {
  for (const k of ['R2_ENDPOINT', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET']) {
    if (!process.env[k]) throw new Error(`missing env ${k}`);
  }
  const s3 = new S3Client({
    region: 'auto',
    endpoint: process.env.R2_ENDPOINT,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  });
  const Bucket = process.env.R2_BUCKET!;

  let failures = 0;
  PHARMACIST_VIDEOS.forEach((v, i) => {
    const file = resolve(MEDIA_DIR, `Video${i + 1}.mp4`);
    if (!existsSync(file)) console.error(`missing local file for ${v.id}: ${file}`);
  });

  for (const [i, v] of PHARMACIST_VIDEOS.entries()) {
    const file = resolve(MEDIA_DIR, `Video${i + 1}.mp4`);
    if (!existsSync(file)) { failures++; continue; }
    const Key = pharmacistVideoKey(v.id);
    const size = statSync(file).size;

    await s3.send(new PutObjectCommand({
      Bucket,
      Key,
      Body: readFileSync(file),
      ContentType: 'video/mp4',
      ContentLength: size,
    }));

    const head = await s3.send(new HeadObjectCommand({ Bucket, Key }));
    const ok = head.ContentLength === size;
    if (!ok) failures++;
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${Key} local=${size} remote=${head.ContentLength}`);
  }

  if (failures > 0) {
    console.error(`${failures} problem(s); local files were NOT removed`);
    process.exit(1);
  }
  console.log('All videos uploaded and verified.');
}

main().catch((e) => {
  console.error('upload failed:', (e as Error).message);
  process.exit(1);
});
