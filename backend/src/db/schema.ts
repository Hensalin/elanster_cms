// Central CMS database. Every piece of website content carries a websiteId and the
// backend always filters by it, so one site can never see another site's content.
import { relations, sql } from "drizzle-orm";
import {
  pgTable, pgEnum, text, boolean, integer, timestamp, jsonb, primaryKey,
  uniqueIndex, index, customType,
} from "drizzle-orm/pg-core";
import { createId } from "@/lib/id";

export const roleEnum = pgEnum("role", ["SUPER_ADMIN", "WEBSITE_ADMIN", "EDITOR"]);
export const statusEnum = pgEnum("content_status", [
  "DRAFT", "IN_REVIEW", "SCHEDULED", "PUBLISHED", "UNPUBLISHED",
]);

const id = () => text("id").primaryKey().$defaultFn(createId);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date());
const deletedAt = () => timestamp("deleted_at", { withTimezone: true });

export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull().default("EDITOR"),
  active: boolean("active").notNull().default(true),
  // Sign-ins issued before this moment no longer work (set when the password changes or is reset: "sign out everywhere").
  sessionsValidAfter: timestamp("sessions_valid_after", { withTimezone: true }),
  createdAt: createdAt(), updatedAt: updatedAt(), deletedAt: deletedAt(),
});

export const websites = pgTable("websites", {
  id: id(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(), // short key, e.g. "elanster"
  domain: text("domain").notNull().default(""),
  active: boolean("active").notNull().default(true),
  // Git publishing: on Publish the CMS writes the website's real files to this GitHub repo ("owner/name"). Empty = off.
  gitRepo: text("git_repo").notNull().default(""),
  gitBranch: text("git_branch").notNull().default("main"),
  gitStatus: text("git_status").notNull().default(""),   // "" | RUNNING | OK | WARN | FAILED
  gitMessage: text("git_message").notNull().default(""),
  gitCommit: text("git_commit").notNull().default(""),
  gitAt: timestamp("git_at", { withTimezone: true }),
  gitAgain: boolean("git_again").notNull().default(false), // something was published while a run was busy
  createdAt: createdAt(), updatedAt: updatedAt(), deletedAt: deletedAt(),
});

// Which users may manage which website, and with what role there.
export const websiteUsers = pgTable("website_users", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  websiteId: text("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  role: roleEnum("role").notNull().default("EDITOR"),
}, (t) => [primaryKey({ columns: [t.userId, t.websiteId] })]);

export const categories = pgTable("blog_categories", {
  id: id(),
  websiteId: text("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  color: text("color").notNull().default(""),
}, (t) => [uniqueIndex("categories_site_slug").on(t.websiteId, t.slug)]);

export const tags = pgTable("blog_tags", {
  id: id(),
  websiteId: text("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
}, (t) => [uniqueIndex("tags_site_slug").on(t.websiteId, t.slug)]);

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

export const media = pgTable("media", {
  id: id(),
  websiteId: text("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  filename: text("filename").notNull(),       // name of the stored file
  originalName: text("original_name").notNull(),
  mimeType: text("mime_type").notNull(),
  size: integer("size").notNull(),
  width: integer("width"), height: integer("height"),
  altText: text("alt_text").notNull().default(""),
  folder: text("folder").notNull().default(""),
  data: bytea("data"),                         // the image itself (stored in the database so it works on Vercel)
  createdAt: createdAt(), deletedAt: deletedAt(),
});

const seoColumns = () => ({
  seoTitle: text("seo_title").notNull().default(""),
  metaDescription: text("meta_description").notNull().default(""),
  canonicalUrl: text("canonical_url").notNull().default(""),
  robots: text("robots").notNull().default("index,follow"),
  ogTitle: text("og_title").notNull().default(""),
  ogDescription: text("og_description").notNull().default(""),
  ogImageId: text("og_image_id").references(() => media.id, { onDelete: "set null" }),
});

export const blogs = pgTable("blogs", {
  id: id(),
  websiteId: text("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  slug: text("slug").notNull(),
  excerpt: text("excerpt").notNull().default(""),
  content: text("content").notNull().default(""), // sanitized HTML
  status: statusEnum("status").notNull().default("DRAFT"),
  authorId: text("author_id").references(() => users.id, { onDelete: "set null" }),
  authorName: text("author_name").notNull().default(""), // name shown on the website; empty = the author's account name
  // Suggested changes to a live article (an editor's copy). The live article stays as it is until an admin approves.
  pending: text("pending"),                                     // JSON of the edited fields, or null
  pendingState: text("pending_state").notNull().default(""),   // "" (being edited), "WAITING" (sent for review), "CHANGES" (sent back)
  pendingBy: text("pending_by").references(() => users.id, { onDelete: "set null" }),
  pendingAt: timestamp("pending_at", { withTimezone: true }),
  categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
  featuredImageId: text("featured_image_id").references(() => media.id, { onDelete: "set null" }),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  reviewNote: text("review_note").notNull().default(""), // why an admin sent it back
  ...seoColumns(),
  createdAt: createdAt(), updatedAt: updatedAt(), deletedAt: deletedAt(),
}, (t) => [
  uniqueIndex("blogs_site_slug").on(t.websiteId, t.slug),
  index("blogs_site_status").on(t.websiteId, t.status),
]);

export const blogTags = pgTable("blog_tag_links", {
  blogId: text("blog_id").notNull().references(() => blogs.id, { onDelete: "cascade" }),
  tagId: text("tag_id").notNull().references(() => tags.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.blogId, t.tagId] })]);

export const pages = pgTable("pages", {
  id: id(),
  websiteId: text("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  slug: text("slug").notNull(),
  description: text("description").notNull().default(""),
  content: text("content").notNull().default(""),
  status: statusEnum("status").notNull().default("DRAFT"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  // Review of the unpublished changes: "" (none), "WAITING" (an editor sent them), "CHANGES" (an admin sent them back).
  reviewState: text("review_state").notNull().default(""),
  reviewNote: text("review_note").notNull().default(""),
  reviewBy: text("review_by").references(() => users.id, { onDelete: "set null" }),
  reviewAt: timestamp("review_at", { withTimezone: true }),
  editedBy: text("edited_by").references(() => users.id, { onDelete: "set null" }), // last person who saved a draft
  ...seoColumns(),
  createdAt: createdAt(), updatedAt: updatedAt(), deletedAt: deletedAt(),
}, (t) => [uniqueIndex("pages_site_slug").on(t.websiteId, t.slug)]);

// A block of a page (hero, FAQ, CTA ...). `type` decides which fields exist; the values
// live in `data` (JSON) so every website can keep its own layout.
export const pageSections = pgTable("page_sections", {
  id: id(),
  pageId: text("page_id").notNull().references(() => pages.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  position: integer("position").notNull().default(0),
  data: jsonb("data").notNull().default(sql`'{}'::jsonb`),
  visible: boolean("visible").notNull().default(true),
}, (t) => [index("sections_page_pos").on(t.pageId, t.position)]);

// Every publish / unpublish / schedule action, for audit.
export const publishingHistory = pgTable("publishing_history", {
  id: id(),
  blogId: text("blog_id").references(() => blogs.id, { onDelete: "cascade" }),
  pageId: text("page_id").references(() => pages.id, { onDelete: "cascade" }),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(), // PUBLISH | UNPUBLISH | SCHEDULE | UPDATE | SUBMIT_REVIEW
  note: text("note").notNull().default(""),
  createdAt: createdAt(),
});

export const activityLogs = pgTable("activity_logs", {
  id: id(),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  websiteId: text("website_id").references(() => websites.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  entity: text("entity").notNull().default(""),
  entityId: text("entity_id").notNull().default(""),
  summary: text("summary").notNull().default(""),
  createdAt: createdAt(),
}, (t) => [index("activity_created").on(t.createdAt)]);

// Saved copies of articles and pages, so an older version can be restored.
export const versions = pgTable("content_versions", {
  id: id(),
  entity: text("entity").notNull(), // blog | page
  entityId: text("entity_id").notNull(),
  websiteId: text("website_id").references(() => websites.id, { onDelete: "cascade" }),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  data: jsonb("data").notNull(),
  createdAt: createdAt(),
}, (t) => [index("versions_entity").on(t.entity, t.entityId, t.createdAt)]);

// Login / sign-up / contact-form attempt counters (kept in the database so they survive redeploys).
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});

// One key per website connection. Only the SHA-256 hash is stored, never the key itself.
export const apiKeys = pgTable("api_keys", {
  id: id(),
  websiteId: text("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  prefix: text("prefix").notNull(),
  keyHash: text("key_hash").notNull().unique(),
  active: boolean("active").notNull().default(true),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const blogRelations = relations(blogs, ({ one, many }) => ({
  website: one(websites, { fields: [blogs.websiteId], references: [websites.id] }),
  author: one(users, { fields: [blogs.authorId], references: [users.id] }),
  category: one(categories, { fields: [blogs.categoryId], references: [categories.id] }),
  featuredImage: one(media, { fields: [blogs.featuredImageId], references: [media.id] }),
  tagLinks: many(blogTags),
}));
export const blogTagRelations = relations(blogTags, ({ one }) => ({
  blog: one(blogs, { fields: [blogTags.blogId], references: [blogs.id] }),
  tag: one(tags, { fields: [blogTags.tagId], references: [tags.id] }),
}));
export const activityRelations = relations(activityLogs, ({ one }) => ({
  user: one(users, { fields: [activityLogs.userId], references: [users.id] }),
  website: one(websites, { fields: [activityLogs.websiteId], references: [websites.id] }),
}));

export const pageRelations = relations(pages, ({ one }) => ({
  website: one(websites, { fields: [pages.websiteId], references: [websites.id] }),
}));

export const versionRelations = relations(versions, ({ one }) => ({
  user: one(users, { fields: [versions.userId], references: [users.id] }),
}));

// What the CMS last wrote to a website's repo. `original` is the file as it was before any CMS edit (pages), so edits are always
// applied to the untouched original; `lastSha` tells us if someone changed the file in Git behind the CMS's back.
export const gitFiles = pgTable("git_files", {
  websiteId: text("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  path: text("path").notNull(),
  kind: text("kind").notNull(),                // page | article | asset | sitemap
  original: text("original"),
  lastSha: text("last_sha").notNull().default(""),
  updatedAt: updatedAt(),
}, (t) => [primaryKey({ columns: [t.websiteId, t.path] })]);

// Notifications a person has already seen (the bell hides them). key = "<item id>@<time of the event>", so a new event on the
// same item (sent for review again, new changes requested) shows up as new.
export const notificationSeen = pgTable("notification_seen", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  noteKey: text("note_key").notNull(),
  seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.noteKey] })]);

// A website being built in the CMS (from a template or by AI) before it is connected to GitHub and published.
// `source` = what it was made from (template + answers, or the AI brief); `files` = the website's files (binary files are base64).
export type DraftFile = { path: string; content: string; b64?: boolean };
export const siteDrafts = pgTable("site_drafts", {
  id: id(),
  name: text("name").notNull(),
  kind: text("kind").notNull(), // template | ai
  source: jsonb("source").notNull().default(sql`'{}'::jsonb`),
  files: jsonb("files").$type<DraftFile[]>().notNull().default(sql`'[]'::jsonb`),
  websiteId: text("website_id").references(() => websites.id, { onDelete: "set null" }), // set once it is published
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  historySeq: integer("history_seq"), // which saved version the draft's files currently are (null = the newest)
  createdAt: createdAt(), updatedAt: updatedAt(), deletedAt: deletedAt(),
});

// Undo / redo / restore for a draft (lib/drafthistory.ts). One row per saved state; pictures are kept once in the blobs table and
// referenced by hash, so many versions do not multiply photo storage.
export type VersionFile = DraftFile & { hash?: string };
export const siteDraftVersions = pgTable("site_draft_versions", {
  id: id(),
  draftId: text("draft_id").notNull().references(() => siteDrafts.id, { onDelete: "cascade" }),
  seq: integer("seq").notNull(),
  label: text("label").notNull(),
  files: jsonb("files").$type<VersionFile[]>().notNull(),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("site_draft_versions_seq").on(t.draftId, t.seq)]);
export const siteDraftBlobs = pgTable("site_draft_blobs", {
  draftId: text("draft_id").notNull().references(() => siteDrafts.id, { onDelete: "cascade" }),
  hash: text("hash").notNull(),
  content: text("content").notNull(),
}, (t) => [primaryKey({ columns: [t.draftId, t.hash] })]);

// Template gallery activity: a row for every time a template is previewed (view) or turned into a draft (use). Drives "Trending" and "Best".
export const templateEvents = pgTable("template_events", {
  id: id(),
  slug: text("slug").notNull(),
  type: text("type").notNull(), // view | use
  createdAt: createdAt(),
});

// Design observations about a Framer Inspiration Library reference (written by the AI from the reference's public page; kept so it is only done once).
export const referenceAnalyses = pgTable("reference_analyses", {
  slug: text("slug").primaryKey(),
  analysis: jsonb("analysis").notNull().default(sql`'{}'::jsonb`),
  createdAt: createdAt(),
});
