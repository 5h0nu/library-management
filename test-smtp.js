import 'dotenv/config';
import {
  getConfigurationErrorReason,
  sendMailViaBrevo,
  validateEmailAddress,
  verifySmtpConnection,
} from './config/mailer.js';

async function runSmtpTest() {
  const host = (process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const from = (process.env.SMTP_FROM || '').trim();

  console.log('LIBRAVERSE Brevo SMTP Test');
  console.log(`Target Host : ${host || '(unset)'}:${port}`);
  console.log(`Sender Email: ${from && validateEmailAddress(from) ? from : '(not set)'}`);
  // Intentionally never log SMTP_USER or SMTP_PASS credentials

  const configIssue = getConfigurationErrorReason();
  if (configIssue) {
    console.error(`\nFAILURE: ${configIssue}`);
    console.error(
      'Update SMTP_PASS and SMTP_FROM in your root .env file, then re-run: npm run test:smtp'
    );
    process.exit(1);
  }

  console.log('\n1. Verifying Brevo SMTP connection...');
  const verify = await verifySmtpConnection();
  if (!verify.ok) {
    console.error(`FAILURE: SMTP connection verification failed: ${verify.error}`);
    process.exit(1);
  }
  console.log('   SUCCESS: Brevo SMTP connection verified.');

  console.log(`\n2. Sending test email to ${from}...`);
  try {
    const res = await sendMailViaBrevo({
      to: from,
      subject: 'LIBRAVERSE – Brevo SMTP Configuration Verified',
      text: 'Your LIBRAVERSE backend Brevo SMTP integration verified successfully.',
      html: `
        <div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #cbd5e1;border-radius:12px;">
          <h2 style="margin:0 0 12px;color:#0369a1;">LIBRAVERSE – Brevo SMTP Test Passed</h2>
          <p style="margin:0 0 10px;color:#1e293b;">
            Your Node.js backend is successfully connected to Brevo SMTP (<strong>${host}:${port}</strong>).
          </p>
          <p style="margin:0;color:#475569;font-size:13px;">
            Automated receipts for Student Welcome, Library Check-In, Book Borrowing, Book Return, and Due Reminders are ready.
          </p>
        </div>
      `,
    });
    console.log(
      `   SUCCESS: Test email accepted cleanly (Message ID: ${res.messageId || 'queued'}).`
    );
    process.exit(0);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`FAILURE: Failed to send test email: ${message}`);
    process.exit(1);
  }
}

void runSmtpTest();
