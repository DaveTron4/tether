import type { Email } from '../config/email.js';

// The "Reset your password" email. Plain and short: it says which store and login it's for (people
// forget their username too), how long the link works, and what to do if they didn't ask for it.

const escapeHtml = (text: string) =>
    text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const passwordResetEmail = (p: { to: string; storeName: string; storeId: string; username: string; link: string }): Email => {
    const subject = `Reset your password for ${p.storeName}`;
    const text = [
        `Someone asked to reset the password for your login at ${p.storeName}.`,
        '',
        `Store ID: ${p.storeId}`,
        `Username: ${p.username}`,
        '',
        'Set a new password here (the link works for 1 hour, once):',
        p.link,
        '',
        "If you didn't ask for this, ignore this email. Your password stays the same.",
    ].join('\n');

    const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#111827">
<div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px">
<h1 style="margin:0 0 16px;font-size:22px">Reset your password</h1>
<p style="margin:0 0 14px;font-size:16px;line-height:1.5">Someone asked to reset the password for your login at <strong>${escapeHtml(p.storeName)}</strong>.</p>
<p style="margin:0 0 20px;font-size:16px;line-height:1.6">Store ID: <strong>${escapeHtml(p.storeId)}</strong><br>Username: <strong>${escapeHtml(p.username)}</strong></p>
<p style="margin:0 0 20px"><a href="${escapeHtml(p.link)}" style="display:inline-block;background:#1E8BF0;color:#ffffff;text-decoration:none;font-weight:bold;font-size:16px;padding:14px 22px;border-radius:10px">Set a new password</a></p>
<p style="margin:0 0 14px;font-size:14px;line-height:1.5;color:#4b5563">The link works for 1 hour, once. If the button doesn't work, copy this address into your browser:<br><span style="word-break:break-all">${escapeHtml(p.link)}</span></p>
<p style="margin:0;font-size:14px;line-height:1.5;color:#4b5563">If you didn't ask for this, ignore this email. Your password stays the same.</p>
</div></body></html>`;

    return { fromName: p.storeName, to: p.to, subject, text, html };
};
