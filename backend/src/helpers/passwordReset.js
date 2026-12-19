const { generateToken, hashToken } = require('./emailChange');

// Посилання з листа діє годину. ТЗ не уточнює строк, тож це наше рішення (зафіксоване в README).
const PASSWORD_RESET_TTL_MINUTES = 60;
const PASSWORD_RESET_TTL_MS = PASSWORD_RESET_TTL_MINUTES * 60 * 1000;

// Посилання веде на сторінку фронтенду /auth/reset-password (AuthPage з формою нового паролю),
// а не на бекенд: за ТЗ після переходу з листа користувач потрапляє на сторінку авторизації.
// Адресу беремо з CLIENT_URL (обов'язкова змінна), а не із заголовків запиту, які можна підробити.
function buildResetLink(token) {
  const base = String(process.env.CLIENT_URL || '').replace(/\/+$/, '');
  return `${base}/auth/reset-password?token=${token}`;
}

module.exports = {
  PASSWORD_RESET_TTL_MINUTES,
  PASSWORD_RESET_TTL_MS,
  generateToken,
  hashToken,
  buildResetLink
};
