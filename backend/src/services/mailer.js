const nodemailer = require('nodemailer');

let transporter;

function isConfigured() {
  return Boolean(process.env.SMTP_HOST);
}

// Транспорт створюємо при першому листі, щоб відсутність SMTP-налаштувань не заважала запуску сервера.
function getTransporter() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT) || 587;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
    });
  }
  return transporter;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function sendMail(message) {
  if (!isConfigured()) {
    // Локально SMTP може не бути: виводимо лист у консоль, щоб посилання можна було відкрити вручну.
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Email is not configured: set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and MAIL_FROM');
    }
    console.log(`[mail] SMTP is not configured, the email was not sent.\nTo: ${message.to}\n${message.text}`);
    return;
  }

  await getTransporter().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    ...message
  });
}

// Лист на СТАРИЙ email із посиланням для підтвердження зміни на newEmail.
function sendEmailChangeConfirmation({ to, name, newEmail, link, expiresInMinutes }) {
  const text = [
    `Hello, ${name}!`,
    '',
    `We received a request to change the email of your QuizMaster account to ${newEmail}.`,
    `To confirm the change, open this link (valid for ${expiresInMinutes} minutes):`,
    link,
    '',
    'If you did not request this, ignore this email: your address will stay the same.'
  ].join('\n');

  const html = [
    `<p>Hello, ${escapeHtml(name)}!</p>`,
    `<p>We received a request to change the email of your QuizMaster account to <b>${escapeHtml(newEmail)}</b>.</p>`,
    `<p><a href="${escapeHtml(link)}">Confirm the email change</a> (the link is valid for ${expiresInMinutes} minutes).</p>`,
    '<p>If you did not request this, ignore this email: your address will stay the same.</p>'
  ].join('');

  return sendMail({ to, subject: 'Confirm your email change', text, html });
}

// Лист на email акаунта із посиланням на сторінку введення нового паролю.
function sendPasswordReset({ to, name, link, expiresInMinutes }) {
  const text = [
    `Hello, ${name}!`,
    '',
    'We received a request to reset the password of your QuizMaster account.',
    `To set a new password, open this link (valid for ${expiresInMinutes} minutes):`,
    link,
    '',
    'If you did not request this, ignore this email: your password will stay the same.'
  ].join('\n');

  const html = [
    `<p>Hello, ${escapeHtml(name)}!</p>`,
    '<p>We received a request to reset the password of your QuizMaster account.</p>',
    `<p><a href="${escapeHtml(link)}">Set a new password</a> (the link is valid for ${expiresInMinutes} minutes).</p>`,
    '<p>If you did not request this, ignore this email: your password will stay the same.</p>'
  ].join('');

  return sendMail({ to, subject: 'Reset your password', text, html });
}

module.exports = { sendEmailChangeConfirmation, sendPasswordReset };
