import { createHash } from "node:crypto";
import { and, asc, desc, eq, gt, inArray, lt } from "drizzle-orm";
import type { PgDatabase } from "drizzle-orm/pg-core";
import { db as defaultDb, schema } from "@/db";
import type { DraftFile, VersionFile } from "@/db/schema";

/* Undo / redo / restore for a draft. Every change to a draft's files goes through commitDraft(), which saves the NEW state as a
   numbered version (the first change also saves the original). The draft remembers which version it is at (historySeq), so:
   - Undo / Redo move one step back / forward; Restore jumps to any listed version.
   - A new change after an undo drops the steps that were undone (like any editor).
   - The newest 30 versions are kept. Pictures are stored once per draft in site_draft_blobs and referenced by hash. */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = PgDatabase<any, any, any>;
export const MAX_VERSIONS = 30;
const COALESCE_MS = 90_000;

export type DraftRow = { id: string; files: DraftFile[]; historySeq: number | null };
const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 40);
const V = schema.siteDraftVersions, B = schema.siteDraftBlobs, D = schema.siteDrafts;

/** Pictures and fonts (base64) become {hash} references; their content goes to the blobs table once. */
async function toStored(db: Db, draftId: string, files: DraftFile[]): Promise<VersionFile[]> {
  const bin = files.filter((f) => f.b64);
  const hashes = new Map(bin.map((f) => [f, sha(f.content)] as const));
  if (bin.length) {
    const have = new Set((await db.select({ h: B.hash }).from(B).where(and(eq(B.draftId, draftId), inArray(B.hash, [...new Set(hashes.values())])))).map((r) => r.h));
    const fresh = new Map<string, string>();
    for (const f of bin) { const h = hashes.get(f)!; if (!have.has(h)) fresh.set(h, f.content); }
    if (fresh.size) await db.insert(B).values([...fresh].map(([hash, content]) => ({ draftId, hash, content }))).onConflictDoNothing();
  }
  return files.map((f) => (f.b64 ? { path: f.path, content: "", b64: true, hash: hashes.get(f)! } : { path: f.path, content: f.content }));
}

async function fromStored(db: Db, draftId: string, files: VersionFile[]): Promise<DraftFile[]> {
  const need = [...new Set(files.filter((f) => f.hash).map((f) => f.hash!))];
  const blobs = new Map<string, string>();
  if (need.length) for (const r of await db.select({ h: B.hash, c: B.content }).from(B).where(and(eq(B.draftId, draftId), inArray(B.hash, need)))) blobs.set(r.h, r.c);
  return files.map((f) => {
    if (!f.hash) return { path: f.path, content: f.content, ...(f.b64 ? { b64: true } : {}) };
    const c = blobs.get(f.hash); if (c === undefined) throw new Error("A picture in this version is no longer stored, so it cannot be restored.");
    return { path: f.path, content: c, b64: true };
  });
}

const latestSeq = async (db: Db, draftId: string) => (await db.select({ s: V.seq }).from(V).where(eq(V.draftId, draftId)).orderBy(desc(V.seq)).limit(1))[0]?.s ?? 0;
const cursorOf = async (db: Db, cur: DraftRow) => cur.historySeq ?? (await latestSeq(db, cur.id));

/** Blobs no remaining version uses any more. */
async function dropOrphanBlobs(db: Db, draftId: string) {
  const used = new Set<string>();
  for (const r of await db.select({ f: V.files }).from(V).where(eq(V.draftId, draftId))) for (const f of r.f) if (f.hash) used.add(f.hash);
  const all = (await db.select({ h: B.hash }).from(B).where(eq(B.draftId, draftId))).map((r) => r.h);
  const gone = all.filter((h) => !used.has(h));
  if (gone.length) await db.delete(B).where(and(eq(B.draftId, draftId), inArray(B.hash, gone)));
}

/** Saves a change: the draft's files become `files`, and the new state is recorded as a version.
    `coalesce`: a repeat of the same kind of change within 90 seconds updates the newest version instead of adding one (typing). */
export async function commitDraft(cur: DraftRow, files: DraftFile[], label: string, opts: { coalesce?: boolean; set?: Partial<typeof D.$inferInsert>; db?: Db } = {}): Promise<{ seq: number }> {
  const db = opts.db ?? defaultDb;
  let cursor = await cursorOf(db, cur);
  if (cursor === 0) { // first recorded change: keep the original so it can be returned to
    await db.insert(V).values({ draftId: cur.id, seq: 1, label: "Original", files: await toStored(db, cur.id, cur.files) });
    cursor = 1;
  }
  let dropped = false;
  if (await latestSeq(db, cur.id) > cursor) { await db.delete(V).where(and(eq(V.draftId, cur.id), gt(V.seq, cursor))); dropped = true; }
  let seq = cursor + 1;
  const stored = await toStored(db, cur.id, files);
  const head = (await db.select({ label: V.label, at: V.createdAt }).from(V).where(and(eq(V.draftId, cur.id), eq(V.seq, cursor))))[0];
  if (opts.coalesce && cursor > 1 && head && head.label === label && Date.now() - head.at.getTime() < COALESCE_MS) {
    await db.update(V).set({ files: stored, createdAt: new Date() }).where(and(eq(V.draftId, cur.id), eq(V.seq, cursor))); seq = cursor;
  } else await db.insert(V).values({ draftId: cur.id, seq, label: label.slice(0, 120), files: stored });
  await db.update(D).set({ ...opts.set, files, historySeq: seq, updatedAt: new Date() }).where(eq(D.id, cur.id));
  const cut = seq - MAX_VERSIONS;
  if (cut > 0) { await db.delete(V).where(and(eq(V.draftId, cur.id), lt(V.seq, cut + 1))); dropped = true; }
  if (dropped) await dropOrphanBlobs(db, cur.id);
  return { seq };
}

export type VersionInfo = { seq: number; label: string; at: string };
export async function listHistory(cur: DraftRow, db: Db = defaultDb): Promise<{ versions: VersionInfo[]; cursor: number; canUndo: boolean; canRedo: boolean }> {
  const rows = await db.select({ seq: V.seq, label: V.label, at: V.createdAt }).from(V).where(eq(V.draftId, cur.id)).orderBy(asc(V.seq));
  const cursor = cur.historySeq ?? rows[rows.length - 1]?.seq ?? 0;
  return { versions: rows.map((r) => ({ seq: r.seq, label: r.label, at: r.at.toISOString() })), cursor, canUndo: rows.some((r) => r.seq < cursor), canRedo: rows.some((r) => r.seq > cursor) };
}

/** Moves the draft to another saved version. Nothing is deleted: Redo and Restore still work afterwards. */
export async function moveTo(cur: DraftRow, action: "undo" | "redo" | "restore", target?: number, db: Db = defaultDb): Promise<{ files: DraftFile[]; seq: number } | { error: string }> {
  const cursor = await cursorOf(db, cur);
  if (!cursor) return { error: "There is nothing to undo yet." };
  let want = target;
  if (action !== "restore") {
    const rows = await db.select({ s: V.seq }).from(V).where(eq(V.draftId, cur.id)).orderBy(asc(V.seq));
    want = action === "undo" ? rows.filter((r) => r.s < cursor).pop()?.s : rows.find((r) => r.s > cursor)?.s;
    if (want === undefined) return { error: action === "undo" ? "There is nothing to undo." : "There is nothing to redo." };
  }
  const row = (await db.select().from(V).where(and(eq(V.draftId, cur.id), eq(V.seq, want!))))[0];
  if (!row) return { error: "That version no longer exists." };
  let files: DraftFile[]; try { files = await fromStored(db, cur.id, row.files); } catch (e) { return { error: (e as Error).message }; }
  await db.update(D).set({ files, historySeq: row.seq, updatedAt: new Date() }).where(eq(D.id, cur.id));
  return { files, seq: row.seq };
}
