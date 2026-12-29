import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from '../config.js';
import { writeGzipBackup } from '../utils/backup.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultBackupDir = path.resolve(__dirname, '../../backups');
const retentionDays = Number(process.env.BACKUP_RETENTION_DAYS) || 14;

async function main() {
  await mongoose.connect(config.mongoUri);
  try {
    const result = await writeGzipBackup({
      outDir: process.env.BACKUP_DIR || defaultBackupDir,
      retentionDays,
      safeForDownload: false,
    });
    console.log(`[backup] Saved ${result.filename} (${Math.round(result.bytes / 1024)} KB)`);
    console.log('[backup] Document counts:', JSON.stringify(result.counts));
    if (result.removed.length) {
      console.log(`[backup] Pruned ${result.removed.length} expired archive(s)`);
    }
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error('[backup] Failed:', err?.message || err);
  process.exit(1);
});
