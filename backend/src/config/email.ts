import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

// ==========================================
// Sending email
// ==========================================
// Reminders are sent from the platform's address with the store's name, and replies go to the store.
// Any email service that offers SMTP works (Amazon SES, Postmark, SendGrid, Resend, Mailgun, Gmail...).
//
//   EMAIL_TRANSPORT  smtp | log | off
//                    Default: smtp when SMTP_HOST is set; otherwise log in development and off in production.
//                    log prints the email instead of sending it (development and tests). An address ending in
//                    @fail.test fails, to try out how failures look.
//   SMTP_HOST, SMTP_PORT (587), SMTP_SECURE (true for port 465), SMTP_USER, SMTP_PASS
//   EMAIL_FROM       the address reminders come from, e.g. reminders@yourdomain.com (that domain must be
//                    verified with the email service so messages aren't marked as spam)

export type Email = {
    fromName: string;
    to: string;
    replyTo?: string | null;
    subject: string;
    text: string;
    html: string;
    headers?: Record<string, string>;
};

type Mode = 'smtp' | 'log' | 'off';

export const emailMode = (): Mode => {
    const configured = process.env.EMAIL_TRANSPORT;
    if (configured === 'smtp' || configured === 'log' || configured === 'off') return configured;
    if (process.env.SMTP_HOST) return 'smtp';
    return process.env.NODE_ENV === 'production' ? 'off' : 'log';
};

export const emailFrom = () => process.env.EMAIL_FROM || 'reminders@localhost';

let transporter: Transporter | null = null;
const smtp = () =>
    (transporter ??= nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === 'true',
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    }));

/** Quotes a display name for the From header ("Joe's Phones" <reminders@...>). */
const displayName = (name: string) => `"${name.replace(/["\\\r\n]/g, '').slice(0, 80)}"`;

/** Sends one email. Throws with a readable message when it can't be sent. */
export const sendEmail = async (email: Email): Promise<void> => {
    const mode = emailMode();
    if (mode === 'off') throw new Error('Email is not set up on this server (EMAIL_TRANSPORT / SMTP_HOST)');

    if (mode === 'log') {
        if (email.to.toLowerCase().endsWith('@fail.test')) throw new Error('Test address: delivery failed');
        console.log(`📧 [email not sent: log mode] To: ${email.to} | From: ${email.fromName} | Subject: ${email.subject}`);
        return;
    }

    await smtp().sendMail({
        from: `${displayName(email.fromName)} <${emailFrom()}>`,
        to: email.to,
        replyTo: email.replyTo || undefined,
        subject: email.subject,
        text: email.text,
        html: email.html,
        headers: email.headers,
    });
};
