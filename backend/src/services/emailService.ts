import type { RowDataPacket } from 'mysql2/promise';
import {
  getConfigurationErrorReason,
  isMailerConfigured,
  sendMailViaBrevo,
  validateEmailAddress,
  verifySmtpConnection,
} from '../../../config/mailer.js';
import { pool } from '../../../server/src/db/pool.js';
import type {
  EmailDeliveryStatus,
  EmailNotificationRecord,
  LibrarySettings,
  PaymentMethod,
} from '../../../src/types/library.js';

export const BORROW_EMAIL_SUBJECT =
  'LIBRAVERSE – Book Borrowing Confirmation & Rental Receipt';
export const RETURN_EMAIL_SUBJECT =
  'LIBRAVERSE – Book Return Confirmation & Receipt';
export const WELCOME_EMAIL_SUBJECT =
  'Welcome to LIBRAVERSE – Student Library Account Activated';
export const VISIT_EMAIL_SUBJECT =
  'LIBRAVERSE – Library Visit Check-In Confirmation';
export const DUE_REMINDER_SUBJECT =
  'LIBRAVERSE – Book Due-Date Reminder';
export const OVERDUE_NOTICE_SUBJECT =
  'LIBRAVERSE – Overdue Book Return Notice';

export interface BorrowEmailBookItem {
  recordCode: string;
  bookId: string;
  copyCode: string;
  title: string;
  author: string;
  isbn: string;
  borrowedAt: string;
  dueDate: string;
  rentalFee: number;
  borrowDays: number;
}

export interface BorrowEmailPayload {
  studentDbId: number;
  visitId: number;
  studentName: string;
  usn: string;
  department: string;
  semester: number;
  recipientEmail: string;
  receiptNumber: string;
  transactionId: string;
  paymentMethod: string;
  paymentStatus: string;
  borrowedAt: string;
  totalRentalPaid: number;
  items: BorrowEmailBookItem[];
}

export interface ReturnEmailBookItem {
  recordCode: string;
  bookId: string;
  copyCode: string;
  title: string;
  borrowedAt: string;
  dueDate: string;
  returnDate: string;
  rentalFeePaid: number;
  lateDays: number;
  lateFine: number;
  damageFee: number;
  condition: 'GOOD' | 'DAMAGED' | 'LOST';
  finalStatus: string;
}

export interface ReturnEmailPayload {
  studentDbId: number;
  studentName: string;
  usn: string;
  recipientEmail: string;
  returnReceiptNumber: string;
  transactionId: string;
  paymentMethod: PaymentMethod | 'NONE';
  returnDate: string;
  totalFinePaid: number;
  items: ReturnEmailBookItem[];
}

export interface StudentWelcomeEmailPayload {
  studentDbId: number;
  studentCode: string;
  studentName: string;
  usn: string;
  department: string;
  branch: string;
  semester: number;
  recipientEmail: string;
}

export interface VisitConfirmationEmailPayload {
  studentDbId: number;
  visitId: number;
  studentName: string;
  usn: string;
  department: string;
  recipientEmail: string;
  entryTime: string;
}

export interface BookReminderEmailPayload {
  studentDbId: number;
  studentName: string;
  usn: string;
  recipientEmail: string;
  recordCode: string;
  bookId: string;
  copyCode: string;
  title: string;
  dueDate: string;
  daysDelta: number; // positive = overdue days; 0 or negative = remaining days * -1
  lateFeePerDay: number;
}

export interface EmailSendResult {
  status: EmailDeliveryStatus;
  receiptNumber: string;
  recipientEmail: string;
  errorMessage: string | null;
  sentAt: string | null;
  duplicatePrevented?: boolean;
}

const DEFAULT_SETTINGS: LibrarySettings = {
  libraryName: 'LIBRAVERSE Smart College Library',
  contactEmail: 'library@libraverse.edu',
  contactPhone: '+91-80-4092-1100',
  campusAddress: 'Central Knowledge Block, Main University Campus',
  returnDeskLocation:
    'Ground Floor (Floor 1) — East Atrium Book Return Counter',
  latePolicySummary:
    'Late fee applies per overdue day as per book tariff (default ₹5/day).',
};

function escapeHtml(text: string | number | null | undefined): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function getLibrarySettingsFromDb(): Promise<LibrarySettings> {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM library_settings WHERE id = 1 LIMIT 1'
    );
    const r = rows[0];
    if (!r) return DEFAULT_SETTINGS;
    return {
      libraryName: String(r.library_name || DEFAULT_SETTINGS.libraryName),
      contactEmail: String(r.contact_email || DEFAULT_SETTINGS.contactEmail),
      contactPhone: String(r.contact_phone || DEFAULT_SETTINGS.contactPhone),
      campusAddress: String(r.campus_address || DEFAULT_SETTINGS.campusAddress),
      returnDeskLocation: String(
        r.return_desk_location || DEFAULT_SETTINGS.returnDeskLocation
      ),
      latePolicySummary: String(
        r.late_policy_summary || DEFAULT_SETTINGS.latePolicySummary
      ),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function isSmtpConfigured(): boolean {
  return isMailerConfigured();
}

export { verifySmtpConnection };

function wrapEmailLayout(params: {
  title: string;
  heading: string;
  accentLabel?: string;
  bodyHtml: string;
  settings: LibrarySettings;
}): string {
  const { title, heading, accentLabel, bodyHtml, settings } = params;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="640" cellspacing="0" cellpadding="0" style="max-width:640px;width:100%;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #cbd5e1;">
          <tr>
            <td style="background:linear-gradient(135deg,#071326 0%,#0c2544 100%);padding:26px 28px;color:#ffffff;">
              <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#38bdf8;font-weight:700;">
                ${escapeHtml(accentLabel || settings.libraryName)}
              </p>
              <h1 style="margin:6px 0 0;font-size:21px;font-weight:700;color:#ffffff;">
                ${escapeHtml(heading)}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px;color:#1e293b;font-size:14px;line-height:1.6;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background:#0f172a;padding:18px 28px;color:#cbd5e1;font-size:12px;text-align:center;">
              <p style="margin:0;font-weight:600;color:#f8fafc;">Thank you for using LIBRAVERSE Smart College Library.</p>
              <p style="margin:4px 0 8px;color:#38bdf8;font-weight:600;">Explore. Discover. Learn.</p>
              <p style="margin:0;font-size:11px;color:#94a3b8;">
                ${escapeHtml(settings.campusAddress)} &bull; ${escapeHtml(settings.contactEmail)} &bull; ${escapeHtml(settings.contactPhone)}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildBorrowConfirmationHtml(
  payload: BorrowEmailPayload,
  settings: LibrarySettings
): string {
  const earliestReturn =
    payload.items.map((i) => i.dueDate).sort()[0] || 'As scheduled';
  const rowsHtml = payload.items
    .map(
      (item) => `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;">
          <strong>${escapeHtml(item.title)}</strong><br/>
          <span style="color:#475569;font-size:12px;">by ${escapeHtml(item.author)}</span><br/>
          <span style="color:#64748b;font-size:11px;font-family:monospace;">ISBN: ${escapeHtml(item.isbn)}</span>
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-size:12px;font-family:monospace;color:#0f172a;">
          ${escapeHtml(item.bookId)}<br/>
          <span style="color:#0284c7;">Copy: ${escapeHtml(item.copyCode)}</span>
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-size:12px;color:#334155;">
          Borrowed: ${escapeHtml(new Date(item.borrowedAt).toLocaleDateString())}<br/>
          <strong>Due: ${escapeHtml(item.dueDate)}</strong>
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-size:13px;font-weight:700;text-align:right;color:#0369a1;font-family:monospace;">
          ₹${item.rentalFee.toFixed(2)}
        </td>
      </tr>`
    )
    .join('');

  const bodyHtml = `
    <p style="margin:0 0 10px;">Dear <strong>${escapeHtml(payload.studentName)}</strong>,</p>
    <p style="margin:0 0 18px;color:#334155;">
      Your book borrowing has been successfully registered.
    </p>

    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;margin-bottom:20px;">
      <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#0284c7;">
        Student Details
      </p>
      <table width="100%" cellspacing="0" cellpadding="3" style="font-size:13px;">
        <tr><td style="color:#64748b;width:155px;">Student Name:</td><td><strong>${escapeHtml(payload.studentName)}</strong></td></tr>
        <tr><td style="color:#64748b;">USN:</td><td style="font-family:monospace;">${escapeHtml(payload.usn)}</td></tr>
        <tr><td style="color:#64748b;">Department:</td><td>${escapeHtml(payload.department)}</td></tr>
        <tr><td style="color:#64748b;">Semester:</td><td>Semester ${payload.semester}</td></tr>
        <tr><td style="color:#64748b;">Registered Email:</td><td>${escapeHtml(payload.recipientEmail)}</td></tr>
        <tr><td style="color:#64748b;">Library Visit ID:</td><td style="font-family:monospace;">VIS-${payload.visitId}</td></tr>
      </table>
    </div>

    <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#0284c7;">
      Borrowed Book Details
    </p>
    <table width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:10px;border-collapse:collapse;margin-bottom:20px;">
      <thead>
        <tr style="background:#f1f5f9;">
          <th align="left" style="padding:10px 12px;font-size:11px;color:#475569;text-transform:uppercase;">Book / Author / ISBN</th>
          <th align="left" style="padding:10px 12px;font-size:11px;color:#475569;text-transform:uppercase;">Book &amp; Copy ID</th>
          <th align="left" style="padding:10px 12px;font-size:11px;color:#475569;text-transform:uppercase;">Dates</th>
          <th align="right" style="padding:10px 12px;font-size:11px;color:#475569;text-transform:uppercase;">Rental Fee</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div style="background:#ecfeff;border:1px solid #a5f3fc;border-radius:10px;padding:14px 16px;margin-bottom:18px;">
      <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#0e7490;">
        Payment Details
      </p>
      <table width="100%" cellspacing="0" cellpadding="3" style="font-size:13px;">
        <tr><td style="color:#475569;width:165px;">Receipt Number:</td><td style="font-family:monospace;font-weight:700;">${escapeHtml(payload.receiptNumber)}</td></tr>
        <tr><td style="color:#475569;">Transaction ID:</td><td style="font-family:monospace;">${escapeHtml(payload.transactionId)}</td></tr>
        <tr><td style="color:#475569;">Payment Method:</td><td>${escapeHtml(payload.paymentMethod)}</td></tr>
        <tr><td style="color:#475569;">Payment Status:</td><td><strong style="color:#059669;">${escapeHtml(payload.paymentStatus)}</strong></td></tr>
        <tr><td style="color:#475569;">Total Rental Amount:</td><td style="font-size:16px;font-weight:800;color:#0369a1;font-family:monospace;">₹${payload.totalRentalPaid.toFixed(2)}</td></tr>
      </table>
    </div>

    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;">
      <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#475569;">
        Return Information
      </p>
      <table width="100%" cellspacing="0" cellpadding="3" style="font-size:12.5px;color:#334155;">
        <tr><td style="color:#64748b;width:165px;">Expected Return Date:</td><td><strong>${escapeHtml(earliestReturn)}</strong></td></tr>
        <tr><td style="color:#64748b;">Return Desk Location:</td><td>${escapeHtml(settings.returnDeskLocation)}</td></tr>
        <tr><td style="color:#64748b;">Late Return Policy:</td><td>${escapeHtml(settings.latePolicySummary)}</td></tr>
      </table>
    </div>`;

  return wrapEmailLayout({
    title: BORROW_EMAIL_SUBJECT,
    heading: 'Book Borrowing Confirmation & Rental Receipt',
    bodyHtml,
    settings,
  });
}

export function buildReturnConfirmationHtml(
  payload: ReturnEmailPayload,
  settings: LibrarySettings
): string {
  const rowsHtml = payload.items
    .map(
      (item) => `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;">
          <strong>${escapeHtml(item.title)}</strong><br/>
          <span style="color:#64748b;font-size:11px;font-family:monospace;">${escapeHtml(item.bookId)} &bull; Copy: ${escapeHtml(item.copyCode)}</span><br/>
          <span style="color:${item.condition === 'GOOD' ? '#059669' : '#d97706'};font-size:11px;font-weight:700;">${escapeHtml(item.finalStatus)}</span>
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-size:12px;color:#334155;">
          Due: ${escapeHtml(item.dueDate)}<br/>
          Returned: <strong>${escapeHtml(item.returnDate)}</strong>
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-size:12px;color:#334155;">
          Overdue: <strong>${item.lateDays} day(s)</strong>
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-size:12.5px;font-weight:700;text-align:right;font-family:monospace;color:#0f172a;">
          Late: ₹${item.lateFine.toFixed(2)}<br/>
          ${item.damageFee > 0 ? `<span style="color:#b45309;">Dmg: ₹${item.damageFee.toFixed(2)}</span>` : ''}
        </td>
      </tr>`
    )
    .join('');

  const bodyHtml = `
    <p style="margin:0 0 10px;">Dear <strong>${escapeHtml(payload.studentName)}</strong>,</p>
    <p style="margin:0 0 18px;color:#334155;">
      Your book return has been processed and recorded at ${escapeHtml(settings.returnDeskLocation)}.
    </p>

    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;margin-bottom:20px;">
      <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#0284c7;">
        Return Summary &amp; Student Details
      </p>
      <table width="100%" cellspacing="0" cellpadding="3" style="font-size:13px;">
        <tr><td style="color:#64748b;width:170px;">Return Receipt Number:</td><td style="font-family:monospace;font-weight:700;">${escapeHtml(payload.returnReceiptNumber)}</td></tr>
        <tr><td style="color:#64748b;">Student Name:</td><td><strong>${escapeHtml(payload.studentName)}</strong></td></tr>
        <tr><td style="color:#64748b;">USN:</td><td style="font-family:monospace;">${escapeHtml(payload.usn)}</td></tr>
        <tr><td style="color:#64748b;">Return Date:</td><td>${escapeHtml(payload.returnDate)}</td></tr>
      </table>
    </div>

    <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#0284c7;">
      Returned Book Details
    </p>
    <table width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:10px;border-collapse:collapse;margin-bottom:20px;">
      <thead>
        <tr style="background:#f1f5f9;">
          <th align="left" style="padding:10px 12px;font-size:11px;color:#475569;text-transform:uppercase;">Book &amp; Copy</th>
          <th align="left" style="padding:10px 12px;font-size:11px;color:#475569;text-transform:uppercase;">Due / Return Date</th>
          <th align="left" style="padding:10px 12px;font-size:11px;color:#475569;text-transform:uppercase;">Overdue</th>
          <th align="right" style="padding:10px 12px;font-size:11px;color:#475569;text-transform:uppercase;">Fines</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:10px;padding:14px 16px;">
      <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#047857;">
        Payment Details
      </p>
      <table width="100%" cellspacing="0" cellpadding="3" style="font-size:13px;">
        <tr><td style="color:#475569;width:170px;">Transaction ID:</td><td style="font-family:monospace;">${escapeHtml(payload.transactionId)}</td></tr>
        <tr><td style="color:#475569;">Payment Method:</td><td>${escapeHtml(payload.paymentMethod)}</td></tr>
        <tr><td style="color:#475569;">Total Fine Paid:</td><td style="font-size:16px;font-weight:800;color:#047857;font-family:monospace;">₹${payload.totalFinePaid.toFixed(2)}</td></tr>
      </table>
    </div>`;

  return wrapEmailLayout({
    title: RETURN_EMAIL_SUBJECT,
    heading: 'Book Return Confirmation & Receipt',
    bodyHtml,
    settings,
  });
}

async function dispatchAndLog(params: {
  studentDbId: number;
  eventRef: string;
  idempotencyKey: string;
  recipientEmail: string;
  subject: string;
  html: string;
  text: string;
  payloadSnapshot: unknown;
  libraryName: string;
}): Promise<EmailSendResult> {
  const {
    studentDbId,
    eventRef,
    idempotencyKey,
    recipientEmail,
    subject,
    html,
    text,
    payloadSnapshot,
    libraryName,
  } = params;

  const cleanEmail = (recipientEmail || '').trim();

  // Prevent duplicate emails using unique idempotencyKey
  const [existingRows] = await pool.query<RowDataPacket[]>(
    `SELECT * FROM email_notifications WHERE idempotency_key = ? LIMIT 1`,
    [idempotencyKey]
  );
  const existing = existingRows[0];
  if (existing && existing.status === 'SENT') {
    return {
      status: 'SENT',
      receiptNumber: eventRef,
      recipientEmail: String(existing.recipient_email),
      errorMessage: null,
      sentAt: existing.sent_at
        ? new Date(existing.sent_at as string).toISOString()
        : null,
      duplicatePrevented: true,
    };
  }

  let status: EmailDeliveryStatus = 'PENDING';
  let errorMessage: string | null = null;
  let sentAt: string | null = null;

  if (!validateEmailAddress(cleanEmail)) {
    status = 'FAILED';
    errorMessage = `Invalid recipient email address: "${cleanEmail}"`;
  } else if (!isMailerConfigured()) {
    status = 'NOT_CONFIGURED';
    errorMessage =
      getConfigurationErrorReason() ||
      'Brevo SMTP credentials or verified sender are not configured in .env.';
    console.warn(
      `[LIBRAVERSE Brevo SMTP] ${errorMessage} Event ${eventRef} stored for later retry.`
    );
  } else {
    try {
      await sendMailViaBrevo({
        to: cleanEmail,
        subject,
        html,
        text,
        fromName: libraryName,
      });
      status = 'SENT';
      sentAt = new Date().toISOString();
    } catch (err) {
      status = 'FAILED';
      errorMessage = err instanceof Error ? err.message : String(err);
      console.error(
        `[LIBRAVERSE Brevo SMTP] Delivery failed for ${eventRef}:`,
        errorMessage
      );
    }
  }

  const storedPayload = JSON.stringify({
    subject,
    html,
    text,
    recipientEmail: cleanEmail,
    libraryName,
    data: payloadSnapshot,
  });

  if (existing) {
    await pool.query(
      `UPDATE email_notifications
       SET status = ?, error_message = ?, payload_json = ?, sent_at = ?, retry_count = retry_count + 1
       WHERE id = ?`,
      [
        status,
        errorMessage,
        storedPayload,
        sentAt ? new Date(sentAt) : null,
        existing.id,
      ]
    );
  } else {
    await pool.query(
      `INSERT INTO email_notifications
       (student_id, receipt_number, recipient_email, subject, status, error_message, idempotency_key, payload_json, sent_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        studentDbId,
        eventRef,
        cleanEmail || 'invalid@local',
        subject,
        status,
        errorMessage,
        idempotencyKey,
        storedPayload,
        sentAt ? new Date(sentAt) : null,
      ]
    );
  }

  return {
    status,
    receiptNumber: eventRef,
    recipientEmail: cleanEmail,
    errorMessage,
    sentAt,
  };
}

export async function sendAndRecordBorrowEmail(
  payload: BorrowEmailPayload
): Promise<EmailSendResult> {
  const settings = await getLibrarySettingsFromDb();
  const html = buildBorrowConfirmationHtml(payload, settings);
  const text = `Dear ${payload.studentName}, your LIBRAVERSE borrowing (${payload.receiptNumber}) totaling ₹${payload.totalRentalPaid.toFixed(2)} is confirmed. Books: ${payload.items.map((i) => `${i.title} (Due ${i.dueDate})`).join('; ')}.`;

  return dispatchAndLog({
    studentDbId: payload.studentDbId,
    eventRef: payload.receiptNumber,
    idempotencyKey: `email-${payload.receiptNumber}`,
    recipientEmail: payload.recipientEmail,
    subject: BORROW_EMAIL_SUBJECT,
    html,
    text,
    payloadSnapshot: payload,
    libraryName: settings.libraryName,
  });
}

export async function sendAndRecordReturnEmail(
  payload: ReturnEmailPayload
): Promise<EmailSendResult> {
  const settings = await getLibrarySettingsFromDb();
  const html = buildReturnConfirmationHtml(payload, settings);
  const text = `Dear ${payload.studentName}, return receipt ${payload.returnReceiptNumber} confirmed on ${payload.returnDate}. Fine paid: ₹${payload.totalFinePaid.toFixed(2)} (${payload.paymentMethod}).`;

  return dispatchAndLog({
    studentDbId: payload.studentDbId,
    eventRef: payload.returnReceiptNumber,
    idempotencyKey: `return-${payload.returnReceiptNumber}`,
    recipientEmail: payload.recipientEmail,
    subject: RETURN_EMAIL_SUBJECT,
    html,
    text,
    payloadSnapshot: payload,
    libraryName: settings.libraryName,
  });
}

export async function sendStudentWelcomeEmail(
  payload: StudentWelcomeEmailPayload
): Promise<EmailSendResult> {
  const settings = await getLibrarySettingsFromDb();
  const ref = `WELCOME-${payload.studentCode}`;
  const html = wrapEmailLayout({
    title: WELCOME_EMAIL_SUBJECT,
    heading: `Welcome to LIBRAVERSE, ${payload.studentName}!`,
    bodyHtml: `
      <p style="margin:0 0 12px;">Dear <strong>${escapeHtml(payload.studentName)}</strong>,</p>
      <p style="margin:0 0 16px;color:#334155;">
        Your student account is now registered in the Two-Floor 3D Smart College Library.
      </p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;margin-bottom:16px;">
        <table width="100%" cellspacing="0" cellpadding="3" style="font-size:13px;">
          <tr><td style="color:#64748b;width:140px;">Student ID:</td><td style="font-family:monospace;">${escapeHtml(payload.studentCode)}</td></tr>
          <tr><td style="color:#64748b;">USN:</td><td style="font-family:monospace;font-weight:700;">${escapeHtml(payload.usn)}</td></tr>
          <tr><td style="color:#64748b;">Department:</td><td>${escapeHtml(payload.department)} (${escapeHtml(payload.branch)})</td></tr>
          <tr><td style="color:#64748b;">Semester:</td><td>Semester ${payload.semester}</td></tr>
        </table>
      </div>
      <p style="margin:0;color:#475569;font-size:13px;">
        Verify your USN at the Ground Floor Check-In Desk anytime to reserve seats, explore both floors, and borrow books.
      </p>`,
    settings,
  });
  const text = `Welcome to LIBRAVERSE, ${payload.studentName}! USN: ${payload.usn}, Department: ${payload.department}.`;

  return dispatchAndLog({
    studentDbId: payload.studentDbId,
    eventRef: ref,
    idempotencyKey: `welcome-${payload.studentDbId}`,
    recipientEmail: payload.recipientEmail,
    subject: WELCOME_EMAIL_SUBJECT,
    html,
    text,
    payloadSnapshot: payload,
    libraryName: settings.libraryName,
  });
}

export async function sendVisitCheckInEmail(
  payload: VisitConfirmationEmailPayload
): Promise<EmailSendResult> {
  const settings = await getLibrarySettingsFromDb();
  const ref = `VIS-${payload.visitId}`;
  const html = wrapEmailLayout({
    title: VISIT_EMAIL_SUBJECT,
    heading: 'Library Check-In Confirmed',
    bodyHtml: `
      <p style="margin:0 0 12px;">Dear <strong>${escapeHtml(payload.studentName)}</strong>,</p>
      <p style="margin:0 0 16px;color:#334155;">
        Your visit check-in at the Ground Floor Entry Desk has been recorded.
      </p>
      <div style="background:#ecfeff;border:1px solid #a5f3fc;border-radius:10px;padding:14px 16px;">
        <table width="100%" cellspacing="0" cellpadding="3" style="font-size:13px;">
          <tr><td style="color:#475569;width:140px;">Visit ID:</td><td style="font-family:monospace;font-weight:700;">${escapeHtml(ref)}</td></tr>
          <tr><td style="color:#475569;">USN:</td><td style="font-family:monospace;">${escapeHtml(payload.usn)}</td></tr>
          <tr><td style="color:#475569;">Department:</td><td>${escapeHtml(payload.department)}</td></tr>
          <tr><td style="color:#475569;">Entry Time:</td><td>${escapeHtml(new Date(payload.entryTime).toLocaleString())}</td></tr>
        </table>
      </div>`,
    settings,
  });
  const text = `LIBRAVERSE Check-In Confirmed (${ref}) for ${payload.studentName} (${payload.usn}) at ${payload.entryTime}.`;

  return dispatchAndLog({
    studentDbId: payload.studentDbId,
    eventRef: ref,
    idempotencyKey: `visit-${payload.visitId}`,
    recipientEmail: payload.recipientEmail,
    subject: VISIT_EMAIL_SUBJECT,
    html,
    text,
    payloadSnapshot: payload,
    libraryName: settings.libraryName,
  });
}

export async function sendDueOrOverdueEmail(
  kind: 'DUE_REMINDER' | 'OVERDUE_NOTICE',
  payload: BookReminderEmailPayload
): Promise<EmailSendResult> {
  const settings = await getLibrarySettingsFromDb();
  const isOverdue = kind === 'OVERDUE_NOTICE';
  const subject = isOverdue ? OVERDUE_NOTICE_SUBJECT : DUE_REMINDER_SUBJECT;
  const todayStr = new Date().toISOString().slice(0, 10);
  const eventRef = isOverdue
    ? `OVR-${payload.recordCode}-${todayStr}`
    : `DUE-${payload.recordCode}-${payload.dueDate}`;
  const idempotencyKey = isOverdue
    ? `overdue-${payload.recordCode}-${todayStr}`
    : `due-${payload.recordCode}-${payload.dueDate}`;
  const estimatedFine = isOverdue
    ? Math.max(0, payload.daysDelta) * payload.lateFeePerDay
    : 0;

  const html = wrapEmailLayout({
    title: subject,
    heading: isOverdue
      ? 'Overdue Book Return Notice'
      : 'Upcoming Book Due-Date Reminder',
    bodyHtml: `
      <p style="margin:0 0 12px;">Dear <strong>${escapeHtml(payload.studentName)}</strong> (${escapeHtml(payload.usn)}),</p>
      <p style="margin:0 0 16px;color:#334155;">
        ${
          isOverdue
            ? `Your borrowed book is <strong>${payload.daysDelta} day(s) overdue</strong>. Please return it promptly to avoid additional late charges.`
            : `This is a friendly reminder that your borrowed book is due on <strong>${escapeHtml(payload.dueDate)}</strong>.`
        }
      </p>
      <div style="background:${isOverdue ? '#fff1f2' : '#fefce8'};border:1px solid ${isOverdue ? '#fecdd3' : '#fde68a'};border-radius:10px;padding:14px 16px;">
        <table width="100%" cellspacing="0" cellpadding="3" style="font-size:13px;">
          <tr><td style="color:#64748b;width:150px;">Book Title:</td><td><strong>${escapeHtml(payload.title)}</strong></td></tr>
          <tr><td style="color:#64748b;">Book / Copy ID:</td><td style="font-family:monospace;">${escapeHtml(payload.bookId)} &bull; ${escapeHtml(payload.copyCode)}</td></tr>
          <tr><td style="color:#64748b;">Borrow Record:</td><td style="font-family:monospace;">${escapeHtml(payload.recordCode)}</td></tr>
          <tr><td style="color:#64748b;">Due Date:</td><td><strong>${escapeHtml(payload.dueDate)}</strong></td></tr>
          ${
            isOverdue
              ? `<tr><td style="color:#9f1239;">Estimated Late Fine:</td><td style="font-family:monospace;font-weight:700;color:#be123c;">₹${estimatedFine.toFixed(2)} (₹${payload.lateFeePerDay}/day)</td></tr>`
              : ''
          }
          <tr><td style="color:#64748b;">Return Location:</td><td>${escapeHtml(settings.returnDeskLocation)}</td></tr>
        </table>
      </div>`,
    settings,
  });

  const text = `${subject}: ${payload.title} (${payload.recordCode}), Due: ${payload.dueDate}${isOverdue ? `, Overdue: ${payload.daysDelta} days, Fine: ₹${estimatedFine.toFixed(2)}` : ''}.`;

  return dispatchAndLog({
    studentDbId: payload.studentDbId,
    eventRef,
    idempotencyKey,
    recipientEmail: payload.recipientEmail,
    subject,
    html,
    text,
    payloadSnapshot: payload,
    libraryName: settings.libraryName,
  });
}

export async function retryBorrowEmailByReceipt(
  receiptOrKey: string
): Promise<EmailSendResult> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT * FROM email_notifications
     WHERE receipt_number = ? OR idempotency_key = ?
     ORDER BY id DESC LIMIT 1`,
    [receiptOrKey, receiptOrKey]
  );
  const row = rows[0];
  if (!row) {
    throw new Error(
      `Email notification record not found for reference ${receiptOrKey}.`
    );
  }
  if (row.status === 'SENT') {
    return {
      status: 'SENT',
      receiptNumber: String(row.receipt_number),
      recipientEmail: String(row.recipient_email),
      errorMessage: null,
      sentAt: row.sent_at
        ? new Date(row.sent_at as string).toISOString()
        : null,
      duplicatePrevented: true,
    };
  }

  const stored = JSON.parse(String(row.payload_json)) as Record<string, unknown>;
  const settings = await getLibrarySettingsFromDb();

  // Support both new unified snapshots ({ html, text, subject }) and legacy BorrowEmailPayload snapshots
  if (typeof stored.html === 'string' && typeof stored.subject === 'string') {
    return dispatchAndLog({
      studentDbId: Number(row.student_id),
      eventRef: String(row.receipt_number),
      idempotencyKey: String(row.idempotency_key),
      recipientEmail: String(row.recipient_email),
      subject: stored.subject,
      html: stored.html,
      text: typeof stored.text === 'string' ? stored.text : stored.subject,
      payloadSnapshot: stored.data ?? stored,
      libraryName:
        typeof stored.libraryName === 'string'
          ? stored.libraryName
          : settings.libraryName,
    });
  }

  return sendAndRecordBorrowEmail(stored as unknown as BorrowEmailPayload);
}

export async function listEmailNotificationsForStudent(
  studentId: number
): Promise<EmailNotificationRecord[]> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, student_id, receipt_number, recipient_email, subject, status, error_message, idempotency_key, retry_count, sent_at, created_at
     FROM email_notifications
     WHERE student_id = ?
     ORDER BY created_at DESC`,
    [studentId]
  );
  return rows.map((r) => ({
    id: Number(r.id),
    studentId: Number(r.student_id),
    receiptNumber: String(r.receipt_number),
    recipientEmail: String(r.recipient_email),
    subject: String(r.subject),
    status: r.status as EmailDeliveryStatus,
    errorMessage: r.error_message ? String(r.error_message) : null,
    idempotencyKey: String(r.idempotency_key),
    retryCount: Number(r.retry_count ?? 0),
    sentAt: r.sent_at ? new Date(r.sent_at as string).toISOString() : null,
    createdAt: new Date(r.created_at as string).toISOString(),
  }));
}
