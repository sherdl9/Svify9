import { db, adminMailboxesTable, adminMailTable, emailTemplatesTable } from "@workspace/db";
import { eq } from "drizzle-orm";

function uuid() { return crypto.randomUUID(); }

function renderTemplate(template: string, data: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_: string, key: string) => data[key] ?? `{{${key}}}`);
}

export async function sendAutomatedEmail(
  type: "welcome" | "password_reset",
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

    await db.insert(adminMailTable).values({
      id: uuid(),
      mailboxId: mailbox.id,
      folder: "sent",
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
