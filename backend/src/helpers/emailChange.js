const crypto = require('crypto');

// Посилання з листа діє годину. ТЗ не уточнює строк, тож це наше рішення (зафіксоване в README).
const EMAIL_CHANGE_TTL_MINUTES = 60;
const EMAIL_CHANGE_TTL_MS = EMAIL_CHANGE_TTL_MINUTES * 60 * 1000;

// 32 випадкові байти = 64 hex-символи; вгадати неможливо.
function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

// У базі зберігаємо лише хеш: якщо база витече, з неї не можна підтвердити чужу зміну email.
function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

// Посилання веде на бекенд (фронтенд сторінки підтвердження не має).
// У production базовий URL береться тільки з API_BASE_URL, а не із заголовка Host, який можна підробити.
function buildConfirmationLink(req, token) {
  let base = process.env.API_BASE_URL;

  if (!base || base === '/') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Missing required environment variable: API_BASE_URL');
    }
    base = `${req.protocol}://${req.get('host')}`;
  }

  return `${base.replace(/\/+$/, '')}/api/users/email/confirm?token=${token}`;
}

module.exports = {
  EMAIL_CHANGE_TTL_MINUTES,
  EMAIL_CHANGE_TTL_MS,
  generateToken,
  hashToken,
  buildConfirmationLink
};
