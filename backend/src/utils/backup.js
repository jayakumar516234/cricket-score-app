import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import mongoose from 'mongoose';

const USER_SENSITIVE_FIELDS = ['passwordHash', 'sessionToken', 'resetTokenHash', 'resetTokenExpiresAt'];

export function sanitizeUserBackupDoc(doc) {
  if (!doc || typeof doc !== 'object') return doc;
  const copy = { ...doc };
  for (const field of USER_SENSITIVE_FIELDS) {
    delete copy[field];
  }
  return copy;
}

/** Export every MongoDB collection as a plain JSON snapshot. Strips auth secrets when safeForDownload=true. */
export async function buildDatabaseSnapshot({ safeForDownload = true } = {}) {
  const db = mongoose.connection?.db;
  if (!db) throw new Error('Database connection is not active');

  const collectionsInfo = await db.listCollections().toArray();
  const collections = {};
  const counts = {};

  for (const info of collectionsInfo) {
    const name = info?.name;
    if (!name || name.startsWith('system.')) continue;
    const docs = await db.collection(name).find({}).toArray();
    const exported =
      safeForDownload && name === 'users'
        ? docs.map(sanitizeUserBackupDoc)
        : docs;
    collections[name] = exported;
    counts[name] = exported.length;
  }

  return {
    meta: {
      app: 'cricket-score-app',
      exportedAt: new Date().toISOString(),
      safeForDownload: Boolean(safeForDownload),
      counts,
    },
    collections,
  };
}

/** Delete backup archives older than retentionDays and return removed file names. */
export function pruneOldBackups(outDir, retentionDays = 14, nowMs = Date.now()) {
  if (!fs.existsSync(outDir)) return [];
  const maxAgeMs = Math.max(1, Number(retentionDays) || 14) * 24 * 60 * 60 * 1000;
  const removed = [];
  for (const entry of fs.readdirSync(outDir)) {
    if (!entry.startsWith('cricket-backup-') || !entry.endsWith('.json.gz')) continue;
    const fullPath = path.join(outDir, entry);
    const stat = fs.statSync(fullPath);
    if (stat.isFile() && nowMs - stat.mtimeMs > maxAgeMs) {
      fs.unlinkSync(fullPath);
      removed.push(entry);
    }
  }
  return removed;
}

/** Write a gzipped full database backup file into outDir and prune stale archives. */
export async function writeGzipBackup({ outDir, retentionDays = 14, safeForDownload = false } = {}) {
  const targetDir = outDir || path.resolve(process.cwd(), 'backups');
  fs.mkdirSync(targetDir, { recursive: true });

  const snapshot = await buildDatabaseSnapshot({ safeForDownload });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `cricket-backup-${stamp}.json.gz`;
  const filePath = path.join(targetDir, filename);

  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(snapshot), 'utf8'));
  fs.writeFileSync(filePath, gz);

  const removed = pruneOldBackups(targetDir, retentionDays);
  return { filePath, filename, bytes: gz.length, counts: snapshot.meta.counts, removed };
}
