import nodemailer, { type Transporter } from "nodemailer";
import { db, adminMailboxesTable, adminMailTable, emailTemplatesTable, appSettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

function uuid() { return crypto.randomUUID(); }

function renderTemplate(template: string, data: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_: string, key: string) => data[key] ?? `{{${key}}}`);
}

// ── SMTP Config ────────────────────────────────────────────────────────────

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
  secure: boolean;
  enabled: boolean;
}

export async function getSmtpConfig(): Promise<SmtpConfig | null> {
  const rows = await db.select().from(appSettingsTable);
  const s: Record<string, string> = {};
  for (const r of rows) s[r.key] = r.value;

  const enabled = s["smtp_enabled"] === "true";
  const host = s["smtp_host"] || "";
  const user = s["smtp_user"] || "";

  if (!enabled || !host || !user) return null;

  return {
    host,
    port: Number(s["smtp_port"] || "587"),
    user,
    pass: s["smtp_pass"] || "",
    from: s["smtp_from"] || user,
    secure: s["smtp_secure"] === "true",
    enabled: true,
  };
}

export function createTransporter(cfg: SmtpConfig): Transporter {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: { user: cfg.user, pass: cfg.pass },
    tls: { rejectUnauthorized: false },
  });
}

/** Test SMTP connection — resolves with null on success, or error message on failure */
export async function testSmtpConnection(cfg: SmtpConfig): Promise<string | null> {
  try {
    const transporter = createTransporter(cfg);
    await transporter.verify();
    return null;
  } catch (err: any) {
    return err?.message || "Connection failed";
  }
}

// ── Core send function ─────────────────────────────────────────────────────

export async function sendMail(opts: {
  from: string;
  fromName?: string;
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
}): Promise<{ ok: true } | { ok: false; error: string; smtpMissing?: boolean }> {
  const cfg = await getSmtpConfig();
  if (!cfg) {
    return { ok: false, error: "SMTP is not configured. Go to Admin → Config → Email (SMTP) to set it up.", smtpMissing: true };
  }

  try {
    const transporter = createTransporter(cfg);
    await transporter.sendMail({
      from: opts.fromName ? `"${opts.fromName}" <${cfg.from}>` : cfg.from,
      to: Array.isArray(opts.to) ? opts.to.join(", ") : opts.to,
      subject: opts.subject,
      text: opts.text,
      html: opts.html,
    });
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || "Failed to send email" };
  }
}

// ── Automated system emails (welcome, password_reset, etc.) ─────────────────

export async function sendAutomatedEmail(
  type: "welcome" | "password_reset" | string,
  toEmail: string,
  data: Record<string, string>
): Promise<void> {
  try {
    const [tmpl] = await db
      .select()
      .from(emailTemplatesTable)
      .where(eq(emailTemplatesTable.type, type))
      .limit(1);

    if (!tmpl || !tmpl.isEnabled || !tmpl.mailboxId) return;

    const [mailbox] = await db
      .select()
      .from(adminMailboxesTable)
      .where(eq(adminMailboxesTable.id, tmpl.mailboxId))
      .limit(1);

    if (!mailbox || !mailbox.isActive) return;

    const subject = renderTemplate(tmpl.subject, data);
    const bodyText = renderTemplate(tmpl.bodyText, data);

    // ── Actually send via SMTP ──────────────────────────────────────────────
    const result = await sendMail({
      from: mailbox.address,
      fromName: mailbox.name,
      to: toEmail,
      subject,
      text: bodyText,
    });

    if (!result.ok) {
      if ((result as any).smtpMissing) {
        console.warn(`[mailService] SMTP not configured — skipping ${type} email to ${toEmail}`);
      } else {
        console.error(`[mailService] SMTP send failed for ${type} to ${toEmail}: ${result.error}`);
      }
    }

    // ── Record in admin inbox regardless of send result ─────────────────────
    await db.insert(adminMailTable).values({
      id: uuid(),
      mailboxId: mailbox.id,
      folder: result.ok ? "sent" : "drafts",
      fromAddress: mailbox.address,
      fromName: mailbox.name,
      toAddresses: JSON.stringify([toEmail]),
      subject,
      bodyText,
      isRead: true,
      recipientType: "system",
      recipientCount: 1,
    });
  } catch (e) {
    console.error(`[mailService] Failed to send ${type} email to ${toEmail}:`, e);
  }
}

// ── Bulk send helper (used by admin /mail/send route) ──────────────────────

export async function sendBulkMail(opts: {
  mailbox: { address: string; name: string };
  toAddresses: string[];
  subject: string;
  bodyText?: string;
  bodyHtml?: string;
}): Promise<{ sent: number; failed: number; error?: string; smtpMissing?: boolean }> {
  const cfg = await getSmtpConfig();

  if (!cfg) {
    return { sent: 0, failed: opts.toAddresses.length, error: "SMTP is not configured", smtpMissing: true };
  }

  if (opts.toAddresses.length === 0) {
    return { sent: 0, failed: 0 };
  }

  try {
    const transporter = createTransporter(cfg);
    await transporter.sendMail({
      from: `"${opts.mailbox.name}" <${cfg.from}>`,
      to: opts.toAddresses.join(", "),
      subject: opts.subject,
      text: opts.bodyText,
      html: opts.bodyHtml,
    });
    return { sent: opts.toAddresses.length, failed: 0 };
  } catch (err: any) {
    return { sent: 0, failed: opts.toAddresses.length, error: err?.message || "Send failed" };
  }
}
