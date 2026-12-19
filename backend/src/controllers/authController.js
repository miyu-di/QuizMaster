const bcrypt = require('bcryptjs');
const createError = require('http-errors');
const User = require('../models/User');
const createToken = require('../helpers/createToken');
const getCookieOptions = require('../helpers/cookieOptions');
const toPublicUser = require('../helpers/publicUser');
const {
  PASSWORD_RESET_TTL_MINUTES,
  PASSWORD_RESET_TTL_MS,
  generateToken,
  hashToken,
  buildResetLink
} = require('../helpers/passwordReset');
const { sendPasswordReset } = require('../services/mailer');

async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;
    const existingUser = await User.findOne({ email });

    if (existingUser) {
      throw createError(409, 'An account with this email already exists');
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const user = await User.create({ name, email, password: hashedPassword });

    const token = createToken(user._id);
    res.cookie('token', token, getCookieOptions());
    res.status(201).json({ user: toPublicUser(user) });
  } catch (error) {
    next(error);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email }).select('+password');

    if (!user || !(await bcrypt.compare(password, user.password))) {
      throw createError(401, 'Invalid email or password');
    }

    const token = createToken(user._id);
    res.cookie('token', token, getCookieOptions());
    res.status(200).json({ user: toPublicUser(user) });
  } catch (error) {
    next(error);
  }
}

function logout(req, res) {
  const options = getCookieOptions();
  delete options.maxAge;
  res.clearCookie('token', options);
  res.status(200).json({ message: 'Logged out successfully' });
}

// Відповідь однакова, чи є акаунт з таким email, чи ні: так не можна перебором дізнатися, хто зареєстрований.
const FORGOT_PASSWORD_MESSAGE =
  'If an account with this email exists, a password reset link has been sent to it';

async function forgotPassword(req, res, next) {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });

    if (user) {
      const token = generateToken();

      await User.updateOne(
        { _id: user._id },
        {
          $set: {
            'passwordReset.tokenHash': hashToken(token),
            'passwordReset.expiresAt': new Date(Date.now() + PASSWORD_RESET_TTL_MS)
          }
        }
      );

      try {
        await sendPasswordReset({
          to: user.email,
          name: user.name,
          link: buildResetLink(token),
          expiresInMinutes: PASSWORD_RESET_TTL_MINUTES
        });
      } catch (mailError) {
        // Помилку не віддаємо клієнту (інакше вона б видала, що акаунт існує), але токен прибираємо.
        await User.updateOne({ _id: user._id }, { $unset: { passwordReset: 1 } });
        console.error('Failed to send the password reset email:', mailError.message);
      }
    }

    res.status(200).json({ message: FORGOT_PASSWORD_MESSAGE });
  } catch (error) {
    next(error);
  }
}

async function resetPassword(req, res, next) {
  try {
    const { token, newPassword } = req.body;
    const tokenHash = hashToken(token);
    const invalid = () => createError(400, 'The password reset link is invalid or has expired');

    const user = await User.findOne({ 'passwordReset.tokenHash': tokenHash });
    const pending = user && user.passwordReset;
    if (!pending || !pending.expiresAt || pending.expiresAt.getTime() < Date.now()) {
      throw invalid();
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);

    // Умова на tokenHash робить посилання одноразовим: другий паралельний запит нічого не змінить.
    const result = await User.updateOne(
      { _id: user._id, 'passwordReset.tokenHash': tokenHash },
      { $set: { password: hashedPassword }, $unset: { passwordReset: 1 } }
    );
    if (result.modifiedCount === 0) {
      throw invalid();
    }

    res.status(200).json({ message: 'Password has been reset successfully' });
  } catch (error) {
    next(error);
  }
}

module.exports = { register, login, logout, forgotPassword, resetPassword };
