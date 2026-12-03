const Joi = require("joi");
const createError = require("http-errors");
const { isValidObjectId } = require("mongoose");
const User = require("../models/User");
const Quiz = require("../models/Quiz");
const toPublicUser = require("../helpers/publicUser");
const { uploadImage } = require("../helpers/uploadImage");
const bcrypt = require('bcryptjs');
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

const updateProfileSchema = Joi.object({
  name: Joi.string().trim().min(1).max(32),
  avatarURL: Joi.string().uri().allow("", null),
}).min(1);

async function updateProfile(req, res, next) {
  try {
    const { error, value } = updateProfileSchema.validate(req.body);
    if (error) throw createError(400, error.message);

    const user = await User.findByIdAndUpdate(req.user._id, value, {
      new: true,
    });

    res.status(200).json({ user: toPublicUser(user) });
  } catch (error) {
    next(error);
  }
}

const checkQuizId = async (quizId) => {
  if (!isValidObjectId(quizId)) throw createError(400, "Invalid quiz id");
  const exists = await Quiz.exists({ _id: quizId });
  if (!exists) throw createError(404, "Quiz not found");
};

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
      quizzes: existing.slice(skip, skip + limit).map((id) => toFilteredQuiz(quizById.get(id), true)),
      total,
      hasMore: hasMorePages({ page, limit, total })
    });
  } catch (error) {
    next(error);
  }
}

async function addFavorite(req, res, next) {
  try {
    const { quizId } = req.params;
    if (!isValidObjectId(quizId)) throw createError(400, "Invalid quiz id");

    const quizExists = await Quiz.exists({ _id: quizId });
    if (!quizExists) throw createError(404, "Quiz not found");

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $addToSet: { favorites: quizId } }, 
      { new: true },
    );

    res.status(200).json({ favorites: user.favorites });
      } catch (error) {
    next(error);
  }
}

function getUserStats(req, res) {
  res.status(200).json(calculateUserStats(req.user.results));
}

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
    const link = buildConfirmationLink(req, token);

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
      await User.updateOne({ _id: req.user._id }, { $unset: { emailChange: 1 } });
      console.error('Failed to send the email change confirmation:', mailError.message);
      throw createError(502, 'Could not send the confirmation email. Please try again later');
    }

    res.status(200).json({ message: 'A confirmation link has been sent to your current email address' });
  } catch (error) {
    next(error);
  }
}

async function removeFavorite(req, res, next) {
  try {
    const { quizId } = req.params;
    if (!isValidObjectId(quizId)) throw createError(400, "Invalid quiz id");

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $pull: { favorites: quizId } },
      { new: true },
    );

    res.status(200).json({ favorites: user.favorites });
      } catch (error) {
    next(error);
  }
}
    
async function confirmEmailChange(req, res, next) {
  try {
    const tokenHash = hashToken(req.validatedQuery.token);
    const user = await User.findOne({ 'emailChange.tokenHash': tokenHash });
    const pending = user && user.emailChange;

    if (!pending || !pending.newEmail || !pending.expiresAt || pending.expiresAt.getTime() < Date.now()) {
      throw createError(400, 'The confirmation link is invalid or has expired');
    }

    const { newEmail } = pending;

    const taken = await User.exists({ email: newEmail, _id: { $ne: user._id } });
    if (taken) {
      await User.updateOne({ _id: user._id }, { $unset: { emailChange: 1 } });
      throw createError(409, 'An account with this email already exists');
    }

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


async function uploadAvatar(req, res, next) {
  try {
    if (!req.file) throw createError(400, "Avatar file is required");

    const { url } = await uploadImage(req.file.buffer, {
      folder: "quizmaster/avatars",
      transformation: [
        { width: 200, height: 200, crop: "fill" },
        { quality: "auto", fetch_format: "auto" },
      ],
    });

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { avatarURL: url },
      { new: true },
    );

    res.status(200).json({ user: toPublicUser(user) });
      } catch (error) {
    next(error);
  }
}

async function changePassword(req, res, next) {
  try {
    const { oldPassword, newPassword } = req.body;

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
  updateProfile,
  checkQuizId,
  addFavorite,
  getFavorites,
  removeFavorite,
  uploadAvatar,
  getUserStats,
  requestEmailChange,
  confirmEmailChange,
  changePassword
}
