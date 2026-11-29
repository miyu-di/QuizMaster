const bcrypt = require('bcryptjs');
const createError = require('http-errors');
const Quiz = require('../models/Quiz');
const User = require('../models/User');
const toPublicUser = require('../helpers/publicUser');
const toFilteredQuiz = require('../helpers/publicFilteredQuiz');
const { getSkip, hasMorePages } = require('../helpers/pagination');
const { calculateUserStats } = require('../helpers/userStats');
const {
  EMAIL_CHANGE_TTL_MINUTES,
  EMAIL_CHANGE_TTL_MS,
  generateToken,
  hashToken,
  buildConfirmationLink
} = require('../helpers/emailChange');
const { sendEmailChangeConfirmation } = require('../services/mailer');

function getCurrentUser(req, res) {
  res.status(200).json({ user: toPublicUser(req.user) });
}

// Обрані тести поточного користувача: від останнього доданого до першого.
// Тести, яких уже немає, пропускаємо, щоб total збігався з тим, що можна отримати сторінками.
async function getFavorites(req, res, next) {
  try {
    const { page, limit } = req.validatedQuery;
    const ids = [...new Set(req.user.favorites.map(String))].reverse();

    const quizzes = await Quiz.find({ _id: { $in: ids } })
      .select(toFilteredQuiz.FIELDS)
      .lean();
    const quizById = new Map(quizzes.map((quiz) => [String(quiz._id), quiz]));

    const existing = ids.filter((id) => quizById.has(id));
    const total = existing.length;
    const skip = getSkip({ page, limit });

    res.status(200).json({
      // Усі тут — в обраних, тож isFavorite завжди true.
      quizzes: existing.slice(skip, skip + limit).map((id) => toFilteredQuiz(quizById.get(id), true)),
      total,
      hasMore: hasMorePages({ page, limit, total })
    });
  } catch (error) {
    next(error);
  }
}

// Статистика поточного користувача для HomePage/UserStats: рахуємо з results у профілі.
function getUserStats(req, res) {
  res.status(200).json(calculateUserStats(req.user.results));
}

// Крок 1 зміни email: перевіряємо новий email і надсилаємо посилання на СТАРИЙ.
// Сам email у профілі не змінюється, доки власник старої пошти не перейде за посиланням.
async function requestEmailChange(req, res, next) {
  try {
    const { newEmail } = req.body;

    if (newEmail === req.user.email) {
      throw createError(400, 'The new email must differ from the current one');
    }

    const taken = await User.exists({ email: newEmail, _id: { $ne: req.user._id } });
    if (taken) {
      throw createError(409, 'An account with this email already exists');
    }

    const token = generateToken();
    // Посилання будуємо до запису в базу: якщо не вдасться (немає API_BASE_URL), запиту на зміну не лишиться.
    const link = buildConfirmationLink(req, token);

    // Новий запит замінює попередній, тож старе посилання перестає працювати.
    await User.updateOne(
      { _id: req.user._id },
      {
        $set: {
          'emailChange.newEmail': newEmail,
          'emailChange.tokenHash': hashToken(token),
          'emailChange.expiresAt': new Date(Date.now() + EMAIL_CHANGE_TTL_MS)
        }
      }
    );

    try {
      await sendEmailChangeConfirmation({
        to: req.user.email,
        name: req.user.name,
        newEmail,
        link,
        expiresInMinutes: EMAIL_CHANGE_TTL_MINUTES
      });
    } catch (mailError) {
      // Лист не пішов: прибираємо запит, щоб не лишати «висячий» токен, якого ніхто не отримав.
      await User.updateOne({ _id: req.user._id }, { $unset: { emailChange: 1 } });
      console.error('Failed to send the email change confirmation:', mailError.message);
      throw createError(502, 'Could not send the confirmation email. Please try again later');
    }

    res.status(200).json({ message: 'A confirmation link has been sent to your current email address' });
  } catch (error) {
    next(error);
  }
}

// Крок 2: перехід за посиланням з листа. Публічний, бо відкрити лист можуть і в іншому браузері без cookie;
// захист — одноразовий випадковий токен із обмеженим строком дії.
async function confirmEmailChange(req, res, next) {
  try {
    const tokenHash = hashToken(req.validatedQuery.token);
    const user = await User.findOne({ 'emailChange.tokenHash': tokenHash });
    const pending = user && user.emailChange;

    if (!pending || !pending.newEmail || !pending.expiresAt || pending.expiresAt.getTime() < Date.now()) {
      throw createError(400, 'The confirmation link is invalid or has expired');
    }

    const { newEmail } = pending;

    // Поки лист лежав у пошті, цей email міг зайняти хтось інший.
    const taken = await User.exists({ email: newEmail, _id: { $ne: user._id } });
    if (taken) {
      await User.updateOne({ _id: user._id }, { $unset: { emailChange: 1 } });
      throw createError(409, 'An account with this email already exists');
    }

    // Умова на tokenHash робить підтвердження одноразовим навіть при двох паралельних кліках.
    const result = await User.updateOne(
      { _id: user._id, 'emailChange.tokenHash': tokenHash },
      { $set: { email: newEmail }, $unset: { emailChange: 1 } }
    );
    if (result.modifiedCount === 0) {
      throw createError(400, 'The confirmation link is invalid or has expired');
    }

    res.status(200).json({ message: 'Email has been changed successfully', email: newEmail });
  } catch (error) {
    next(error);
  }
}

// Зміна пароля авторизованого користувача: старий пароль перевіряємо через bcrypt.
// Неправильний старий пароль — 400, а не 401: користувач авторизований, помилка у даних форми,
// а 401 клієнти зазвичай трактують як «сесія закінчилась».
async function changePassword(req, res, next) {
  try {
    const { oldPassword, newPassword } = req.body;

    // authenticate не підвантажує пароль (select: false), тож читаємо його окремо.
    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      throw createError(401, 'User for this token no longer exists');
    }

    if (!(await bcrypt.compare(oldPassword, user.password))) {
      throw createError(400, 'Old password is incorrect');
    }
    if (oldPassword === newPassword) {
      throw createError(400, 'The new password must differ from the old one');
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);
    await User.updateOne({ _id: user._id }, { $set: { password: hashedPassword } });

    res.status(200).json({ message: 'Password updated successfully' });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getCurrentUser,
  getFavorites,
  getUserStats,
  requestEmailChange,
  confirmEmailChange,
  changePassword
};
