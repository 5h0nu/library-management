import type { Transporter } from 'nodemailer';

export function validateEmailAddress(email: string): boolean;
export function isMailerConfigured(): boolean;
export function getConfigurationErrorReason(): string | null;
export function getSenderAddress(libraryName?: string): string;
export function getMailer(): Transporter;
export function verifySmtpConnection(): Promise<{
  ok: boolean;
  configured: boolean;
  host: string;
  port: number;
  error: string | null;
}>;
export function sendMailViaBrevo(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
  fromName?: string;
}): Promise<{
  messageId: string | null;
  accepted: unknown[];
}>;
