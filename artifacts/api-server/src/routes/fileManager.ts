import { Router, type IRouter } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { db, adminSessionsTable, adminAccountsTable } from "@workspace/db";
import { eq, and, gt } from "drizzle-orm";

const router: IRouter = Router();

// ── Auth helper ────────────────────────────────────────────────────────────
async function getAdminFromRequest(req: any): Promise<any | null> {
  const token = (req.headers.authorization || "").replace("Bearer ", "").trim();
  if (!token) return null;
  const now = new Date();
  const [session] = await db.select().from(adminSessionsTable)
    .where(and(eq(adminSessionsTable.id, token), gt(adminSessionsTable.expiresAt, now))).limit(1);
  if (!session) return null;
  const [admin] = await db.select().from(adminAccountsTable)
    .where(eq(adminAccountsTable.id, session.adminId)).limit(1);
  return admin?.isActive ? admin : null;
}

async function requireAdminSession(req: any, res: any, next: any) {
  const admin = await getAdminFromRequest(req);
  if (!admin) { res.status(401).json({ error: "Unauthorized" }); return; }
  req.adminUser = admin;
  next();
}

// ── Safe root ─────────────────────────────────────────────────────────────
const WORKSPACE_ROOT = path.resolve(process.cwd(), "../..");

function safePath(rel: string): string | null {
  const normalized = path.normalize(rel || "/").replace(/^(\.\.\/|\.\.\\)+/, "");
  const full = path.join(WORKSPACE_ROOT, normalized);
  // Ensure it stays within workspace root
  if (!full.startsWith(WORKSPACE_ROOT)) return null;
  return full;
}

function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

// Multer storage — upload to a temp directory first
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const tmp = path.join(WORKSPACE_ROOT, ".upload_tmp");
    if (!fs.existsSync(tmp)) fs.mkdirSync(tmp, { recursive: true });
    cb(null, tmp);
  },
  filename: (_req, file, cb) => {
    cb(null, `${Date.now()}_${file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_")}`);
  },
});

const upload = multer({ storage, limits: { fileSize: 100 * 1024 * 1024 } }); // 100MB

// GET /api/admin/files — list directory contents
router.get("/admin/files", requireAdminSession, (req: any, res) => {
  try {
    const rel = (req.query.path as string) || "/";
    const fullPath = safePath(rel);
    if (!fullPath) { res.status(400).json({ error: "Invalid path" }); return; }
    if (!fs.existsSync(fullPath)) { res.status(404).json({ error: "Path not found" }); return; }

    const stat = fs.statSync(fullPath);
    if (!stat.isDirectory()) { res.status(400).json({ error: "Not a directory" }); return; }

    const entries = fs.readdirSync(fullPath).map(name => {
      try {
        const entryPath = path.join(fullPath, name);
        const s = fs.statSync(entryPath);
        return {
          name,
          type: s.isDirectory() ? "dir" : "file",
          size: s.isFile() ? s.size : 0,
          sizeHuman: s.isFile() ? humanSize(s.size) : "",
          modified: s.mtime.toISOString(),
          ext: s.isFile() ? path.extname(name).toLowerCase() : "",
        };
      } catch { return null; }
    }).filter(Boolean);

    // Sort: dirs first, then files, both alphabetically
    entries.sort((a: any, b: any) => {
      if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    // Build breadcrumb
    const parts = rel.replace(/\\/g, "/").split("/").filter(Boolean);
    const breadcrumb = [{ name: "root", path: "/" }];
    let cur = "";
    for (const p of parts) {
      cur += "/" + p;
      breadcrumb.push({ name: p, path: cur });
    }

    res.set("Cache-Control", "no-store");
    res.json({ path: rel, entries, breadcrumb });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/files/download — download a file
router.get("/admin/files/download", requireAdminSession, (req: any, res) => {
  try {
    const rel = req.query.path as string;
    if (!rel) { res.status(400).json({ error: "path required" }); return; }
    const fullPath = safePath(rel);
    if (!fullPath || !fs.existsSync(fullPath)) { res.status(404).json({ error: "File not found" }); return; }
    const stat = fs.statSync(fullPath);
    if (!stat.isFile()) { res.status(400).json({ error: "Not a file" }); return; }
    res.download(fullPath, path.basename(fullPath));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/files/upload — upload a file to a directory
router.post("/admin/files/upload", requireAdminSession, upload.single("file"), (req: any, res) => {
  try {
    if (!req.file) { res.status(400).json({ error: "No file uploaded" }); return; }
    const targetDir = (req.body.path as string) || "/";
    const fullDir = safePath(targetDir);
    if (!fullDir) { fs.unlinkSync(req.file.path); res.status(400).json({ error: "Invalid target path" }); return; }
    if (!fs.existsSync(fullDir)) { fs.mkdirSync(fullDir, { recursive: true }); }

    const dest = path.join(fullDir, req.file.originalname.replace(/[^a-zA-Z0-9._\- ]/g, "_"));
    fs.renameSync(req.file.path, dest);
    res.json({ ok: true, name: path.basename(dest) });
  } catch (err: any) {
    if (req.file?.path) { try { fs.unlinkSync(req.file.path); } catch {} }
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/admin/files — delete file or directory
router.delete("/admin/files", requireAdminSession, (req: any, res) => {
  try {
    const rel = req.query.path as string;
    if (!rel || rel === "/") { res.status(400).json({ error: "Cannot delete root" }); return; }
    const fullPath = safePath(rel);
    if (!fullPath || !fs.existsSync(fullPath)) { res.status(404).json({ error: "Not found" }); return; }
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      fs.rmSync(fullPath, { recursive: true, force: true });
    } else {
      fs.unlinkSync(fullPath);
    }
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/files/mkdir — create directory
router.post("/admin/files/mkdir", requireAdminSession, (req: any, res) => {
  try {
    const { path: rel, name } = req.body;
    if (!name || !/^[a-zA-Z0-9._\- ]+$/.test(name)) { res.status(400).json({ error: "Invalid directory name" }); return; }
    const fullDir = safePath(`${rel || "/"}/${name}`);
    if (!fullDir) { res.status(400).json({ error: "Invalid path" }); return; }
    if (fs.existsSync(fullDir)) { res.status(409).json({ error: "Already exists" }); return; }
    fs.mkdirSync(fullDir, { recursive: true });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/files/rename — rename file or directory
router.post("/admin/files/rename", requireAdminSession, (req: any, res) => {
  try {
    const { path: rel, newName } = req.body;
    if (!rel || !newName) { res.status(400).json({ error: "path and newName required" }); return; }
    const fullPath = safePath(rel);
    if (!fullPath || !fs.existsSync(fullPath)) { res.status(404).json({ error: "Not found" }); return; }
    const newPath = path.join(path.dirname(fullPath), newName);
    if (!newPath.startsWith(WORKSPACE_ROOT)) { res.status(400).json({ error: "Invalid target" }); return; }
    if (fs.existsSync(newPath)) { res.status(409).json({ error: "Target already exists" }); return; }
    fs.renameSync(fullPath, newPath);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/files/read — read file contents (text files only, max 1MB)
router.get("/admin/files/read", requireAdminSession, (req: any, res) => {
  try {
    const rel = req.query.path as string;
    if (!rel) { res.status(400).json({ error: "path required" }); return; }
    const fullPath = safePath(rel);
    if (!fullPath || !fs.existsSync(fullPath)) { res.status(404).json({ error: "Not found" }); return; }
    const stat = fs.statSync(fullPath);
    if (!stat.isFile()) { res.status(400).json({ error: "Not a file" }); return; }
    if (stat.size > 1024 * 1024) { res.status(413).json({ error: "File too large to preview (max 1MB)" }); return; }
    const content = fs.readFileSync(fullPath, "utf8");
    res.json({ content, size: stat.size, modified: stat.mtime.toISOString() });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/files/write — write/save file content
router.post("/admin/files/write", requireAdminSession, (req: any, res) => {
  try {
    const { path: rel, content } = req.body;
    if (!rel || content === undefined) { res.status(400).json({ error: "path and content required" }); return; }
    const fullPath = safePath(rel);
    if (!fullPath) { res.status(400).json({ error: "Invalid path" }); return; }
    fs.writeFileSync(fullPath, content, "utf8");
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/files/zip — compress files/dirs, save to destDir, stream NDJSON progress
router.post("/admin/files/zip", requireAdminSession, async (req: any, res) => {
  try {
    const { paths, archiveName = "archive.zip", destDir = "/" } = req.body;
    if (!Array.isArray(paths) || paths.length === 0) {
      res.status(400).json({ error: "paths array required" });
      return;
    }

    const destDirFull = safePath(destDir);
    if (!destDirFull) { res.status(400).json({ error: "Invalid destination" }); return; }
    if (!fs.existsSync(destDirFull)) fs.mkdirSync(destDirFull, { recursive: true });

    const safeName = archiveName.replace(/[^a-zA-Z0-9._\- ]/g, "_").replace(/\.zip$/i, "") + ".zip";
    const outPath = path.join(destDirFull, safeName);

    // Set up streaming NDJSON response
    res.setHeader("Content-Type", "application/x-ndjson");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();

    const send = (obj: object) => {
      res.write(JSON.stringify(obj) + "\n");
    };

    const archiver = (await import("archiver")).default;
    const archive = archiver("zip", { zlib: { level: 6 } });
    const output = fs.createWriteStream(outPath);

    // Count total bytes upfront for an accurate initial estimate
    let totalBytes = 0;
    const resolvedPaths: Array<{ full: string; isDir: boolean; name: string }> = [];
    for (const relPath of paths) {
      const fullPath = safePath(relPath);
      if (!fullPath || !fs.existsSync(fullPath)) continue;
      const stat = fs.statSync(fullPath);
      const entryName = path.basename(fullPath);
      if (stat.isDirectory()) {
        const walk = (dir: string): number => {
          let s = 0;
          try {
            for (const f of fs.readdirSync(dir)) {
              const fp = path.join(dir, f);
              const fs2 = fs.statSync(fp);
              s += fs2.isDirectory() ? walk(fp) : fs2.size;
            }
          } catch {}
          return s;
        };
        totalBytes += walk(fullPath);
        resolvedPaths.push({ full: fullPath, isDir: true, name: entryName });
      } else {
        totalBytes += stat.size;
        resolvedPaths.push({ full: fullPath, isDir: false, name: entryName });
      }
    }

    send({ type: "start", totalEntries: resolvedPaths.length, totalBytes });

    let processedBytes = 0;
    let processedEntries = 0;
    let currentFile = "";
    const startTime = Date.now();

    archive.on("entry", (entry: any) => {
      currentFile = entry.name || "";
      processedEntries++;
      processedBytes = archive.pointer();
      const elapsed = (Date.now() - startTime) / 1000 || 1;
      const bytesPerSec = Math.round(processedBytes / elapsed);
      const percent = totalBytes > 0 ? Math.min(99, Math.round((processedBytes / totalBytes) * 100)) : 0;
      send({ type: "progress", percent, processedBytes, totalBytes, processedEntries, totalEntries: resolvedPaths.length, currentFile, bytesPerSec });
    });

    archive.on("error", (err: Error) => {
      send({ type: "error", message: err.message });
      res.end();
    });

    archive.pipe(output);

    for (const { full, isDir, name } of resolvedPaths) {
      if (isDir) archive.directory(full, name);
      else archive.file(full, { name });
    }

    await archive.finalize();

    await new Promise<void>((resolve, reject) => {
      output.on("close", resolve);
      output.on("error", reject);
    });

    const finalSize = fs.statSync(outPath).size;
    const relOut = outPath.replace(WORKSPACE_ROOT, "") || "/";
    send({ type: "done", archiveName: safeName, size: finalSize, sizeHuman: humanSize(finalSize), path: relOut });
    res.end();
  } catch (err: any) {
    try { res.write(JSON.stringify({ type: "error", message: err.message }) + "\n"); } catch {}
    res.end();
  }
});

// POST /api/admin/files/move — move a file or directory to a different directory
router.post("/admin/files/move", requireAdminSession, (req: any, res) => {
  try {
    const { path: from, destDir } = req.body;
    if (!from || !destDir) { res.status(400).json({ error: "path and destDir required" }); return; }
    const fromFull = safePath(from);
    if (!fromFull || !fs.existsSync(fromFull)) { res.status(404).json({ error: "Source not found" }); return; }
    const destFull = safePath(destDir);
    if (!destFull) { res.status(400).json({ error: "Invalid destination" }); return; }
    if (!fs.existsSync(destFull)) { fs.mkdirSync(destFull, { recursive: true }); }
    const newFull = path.join(destFull, path.basename(fromFull));
    if (fs.existsSync(newFull)) { res.status(409).json({ error: "A file with that name already exists at the destination" }); return; }
    fs.renameSync(fromFull, newFull);
    res.json({ ok: true, newPath: newFull.replace(WORKSPACE_ROOT, "") || "/" });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/files/unzip — extract a zip file in place
router.post("/admin/files/unzip", requireAdminSession, async (req: any, res) => {
  try {
    const { path: rel, targetDir } = req.body;
    if (!rel) { res.status(400).json({ error: "path required" }); return; }

    const fullPath = safePath(rel);
    if (!fullPath || !fs.existsSync(fullPath)) { res.status(404).json({ error: "File not found" }); return; }
    if (!fullPath.toLowerCase().endsWith(".zip")) { res.status(400).json({ error: "Not a .zip file" }); return; }

    // Extract to same dir as the zip, or to specified targetDir
    const extractTo = targetDir ? safePath(targetDir) : path.dirname(fullPath);
    if (!extractTo) { res.status(400).json({ error: "Invalid target directory" }); return; }
    if (!fs.existsSync(extractTo)) { fs.mkdirSync(extractTo, { recursive: true }); }

    const AdmZip = (await import("adm-zip")).default;
    const zip = new AdmZip(fullPath);
    zip.extractAllTo(extractTo, true);

    const entries = zip.getEntries().length;
    res.json({ ok: true, entries, extractedTo: extractTo.replace(WORKSPACE_ROOT, "") || "/" });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
