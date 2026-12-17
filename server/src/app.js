import bcrypt from "bcryptjs";
import { createHmac, randomInt } from "node:crypto";
import cors from "cors";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { AiProviderError, generateQuizFromSelectedText } from "./ai.js";
import { createAccessToken, requireAuth } from "./auth.js";
import {
  isPasswordResetEmailConfigured,
  sendPasswordResetCode,
} from "./email.js";
import { Friendship, Material, User } from "./models.js";
import { BUILTIN_LECTURE_BY_ID } from "./lectures.js";
import {
  accountIdSchema,
  aiRequestSchema,
  formatZodIssues,
  friendInviteCodeSchema,
  friendRequestActionSchema,
  loginSchema,
  materialSchema,
  passwordResetRequestSchema,
  passwordResetSchema,
  profileSchema,
  registerSchema,
  renameSchema,
} from "./validation.js";

function responseError(response, status, code, message, details) {
  return response.status(status).json({
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
  });
}

function toMaterialJson(document) {
  if (!document) return null;
  const record =
    typeof document.toObject === "function" ? document.toObject() : document;
  return {
    id: String(record.materialId),
    kind: record.kind,
    ...(record.noteType === undefined ? {} : { noteType: record.noteType }),
    title: record.title,
    ...(record.notes === undefined ? {} : { notes: record.notes }),
    ...(record.cards === undefined ? {} : { cards: record.cards }),
    ...(record.questions === undefined ? {} : { questions: record.questions }),
    ...(record.updatedAt
      ? { updatedAt: new Date(record.updatedAt).toISOString() }
      : {}),
  };
}

function isDuplicateKey(error) {
  return error?.code === 11000;
}

const PASSWORD_RESET_CODE_TTL_MS = 15 * 60 * 1000;
const PASSWORD_RESET_RESEND_COOLDOWN_MS = 60 * 1000;
const PROFILE_AVATAR_MAX_BYTES = 128 * 1024;
const PROFILE_AVATAR_CONTENT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function hasSupportedImageSignature(buffer, contentType) {
  if (!Buffer.isBuffer(buffer)) return false;
  if (contentType === "image/jpeg") {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (contentType === "image/png") {
    return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  if (contentType === "image/webp") {
    return buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
  }
  return false;
}

function normalizeCompletedLectures(completions) {
  if (!Array.isArray(completions)) return [];
  return completions
    .map((completion) => {
      const lecture = BUILTIN_LECTURE_BY_ID.get(completion?.lessonId);
      const completedAt = completion?.completedAt
        ? new Date(completion.completedAt)
        : null;
      if (!lecture || !completedAt || !Number.isFinite(completedAt.getTime())) {
        return null;
      }
      return {
        lessonId: lecture.id,
        title: lecture.title,
        completedAt: completedAt.toISOString(),
      };
    })
    .filter(Boolean);
}

function toAvatarJson(user) {
  const avatarData = user.avatarData ? Buffer.from(user.avatarData) : null;
  const avatarContentType = PROFILE_AVATAR_CONTENT_TYPES.has(user.avatarContentType)
    ? user.avatarContentType
    : null;
  return {
    avatarDataUrl:
      avatarData?.length && avatarContentType
        ? `data:${avatarContentType};base64,${avatarData.toString("base64")}`
        : null,
    avatarUpdatedAt: user.avatarUpdatedAt
      ? new Date(user.avatarUpdatedAt).toISOString()
      : null,
  };
}

function toProfileJson(user) {
  return {
    id: String(user._id || user.id),
    displayName:
      typeof user.displayName === "string" && user.displayName.trim()
        ? user.displayName.trim()
        : null,
    ...toAvatarJson(user),
    completedLectures: normalizeCompletedLectures(user.completedLectures),
  };
}

function generateFriendCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 10 }, () => alphabet[randomInt(alphabet.length)]).join("");
}

function isFriendCodeCollision(error) {
  return Boolean(
    error?.keyPattern?.friendCode ||
      error?.keyValue?.friendCode ||
      /friendCode_1/.test(error?.message || ""),
  );
}

function normalizeAccountId(value) {
  const id = String(value);
  return /^[0-9a-f]{24}$/i.test(id) ? id.toLowerCase() : id;
}

function canonicalFriendPair(firstUserId, secondUserId) {
  const first = normalizeAccountId(firstUserId);
  const second = normalizeAccountId(secondUserId);
  return first.localeCompare(second) < 0
    ? { lowUserId: firstUserId, highUserId: secondUserId }
    : { lowUserId: secondUserId, highUserId: firstUserId };
}

function otherFriendId(relationship, currentUserId) {
  return normalizeAccountId(relationship.lowUserId) === normalizeAccountId(currentUserId)
    ? relationship.highUserId
    : relationship.lowUserId;
}

function toFriendSummary(user, includeCompletionCount = true) {
  const summary = {
    id: String(user._id || user.id),
    displayName:
      typeof user.displayName === "string" && user.displayName.trim()
        ? user.displayName.trim()
        : "Learner",
  };
  if (includeCompletionCount) {
    // Accepted friends can see the picture; pending requests stay limited to a
    // display name.
    Object.assign(summary, toAvatarJson(user));
    summary.completedLectureCount = normalizeCompletedLectures(user.completedLectures).length;
  }
  return summary;
}

async function findProfileUser(UserModel, userId) {
  const query = UserModel.findOne({ _id: userId });
  return await (typeof query?.select === "function"
    ? query.select("displayName avatarUpdatedAt completedLectures +avatarData +avatarContentType")
    : query);
}

async function findFriendSummary(UserModel, userId, includeCompletionCount = true) {
  const query = UserModel.findOne({ _id: userId });
  const fields = includeCompletionCount
    ? "displayName completedLectures avatarUpdatedAt +avatarData +avatarContentType"
    : "displayName";
  return await (typeof query?.select === "function" ? query.select(fields) : query);
}

async function findFriendProfile(UserModel, userId) {
  const query = UserModel.findOne({ _id: userId });
  return await (typeof query?.select === "function"
    ? query.select("displayName avatarUpdatedAt +avatarData +avatarContentType completedLectures")
    : query);
}

async function findUserWithFriendCode(UserModel, queryFilter) {
  const query = UserModel.findOne(queryFilter);
  return await (typeof query?.select === "function"
    ? query.select("+friendCode")
    : query);
}

async function getOrCreateFriendCode(UserModel, userId) {
  let user = await findUserWithFriendCode(UserModel, { _id: userId });
  if (!user) return null;
  if (typeof user.friendCode === "string" && user.friendCode) return user.friendCode;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const friendCode = generateFriendCode();
    const updateQuery = UserModel.findOneAndUpdate(
      {
        _id: userId,
        $or: [{ friendCode: { $exists: false } }, { friendCode: null }],
      },
      { $set: { friendCode } },
      { new: true, runValidators: true },
    );
    try {
      const updatedUser = await (typeof updateQuery?.select === "function"
        ? updateQuery.select("+friendCode")
        : updateQuery);
      if (updatedUser?.friendCode) return updatedUser.friendCode;
      user = await findUserWithFriendCode(UserModel, { _id: userId });
      if (!user) return null;
      if (user.friendCode) return user.friendCode;
    } catch (error) {
      if (!isFriendCodeCollision(error) || attempt === 4) throw error;
    }
  }
  throw new Error("Could not assign a friend invite code.");
}

export function parseTrustProxyHops(value) {
  if (
    value === undefined ||
    value === null ||
    value === "" ||
    value === false ||
    (typeof value === "string" && ["false", "off", "0"].includes(value.toLowerCase()))
  ) {
    return false;
  }
  if (
    value === true ||
    (typeof value === "string" && value.trim().toLowerCase() === "true")
  ) {
    throw new Error("TRUST_PROXY must be a hop count, not true.");
  }
  const hops = Number(value);
  if (!Number.isInteger(hops) || hops < 0 || hops > 10) {
    throw new Error("TRUST_PROXY must be a whole number from 0 to 10.");
  }
  return hops || false;
}

function rateLimitHandler(scope, windowMs) {
  return (request, response) => {
    const resetTime = request.rateLimit?.resetTime?.getTime();
    const retryAfterSeconds = Number.isFinite(resetTime)
      ? Math.max(1, Math.ceil((resetTime - Date.now()) / 1000))
      : Math.ceil(windowMs / 1000);
    response.setHeader("Retry-After", String(retryAfterSeconds));
    return responseError(
      response,
      429,
      "RATE_LIMITED",
      `Too many ${scope} requests. Try again in about ${retryAfterSeconds} seconds.`,
    );
  };
}
const PASSWORD_RESET_GENERIC_MESSAGE =
  "If an account exists for that email, a reset code will be sent. Check your inbox and spam folder; the code expires in 15 minutes.";

function hashPasswordResetCode(secret, email, code) {
  return createHmac("sha256", secret)
    .update(JSON.stringify([email, code]))
    .digest("hex");
}

export function createApp({
  jwtSecret = process.env.JWT_SECRET ||
    "local-test-secret-please-change-000000000000",
  jwtTtl = process.env.JWT_TTL || "7d",
  UserModel = User,
  MaterialModel = Material,
  FriendshipModel = Friendship,
  aiGenerator = generateQuizFromSelectedText,
  passwordResetEmailConfigured = isPasswordResetEmailConfigured,
  passwordResetEmailSender = sendPasswordResetCode,
  trustProxy = process.env.TRUST_PROXY,
  clientOrigins = (
    process.env.CLIENT_ORIGINS || "http://localhost:8081,http://127.0.0.1:8081"
  )
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  enableRateLimits = true,
} = {}) {
  // Keep the stable production PWA allowed even when a legacy Render
  // CLIENT_ORIGINS value only lists GitHub Pages. Other web origins remain
  // controlled by CLIENT_ORIGINS.
  const allowedClientOrigins = new Set([
    ...clientOrigins,
    "https://studyprep-pwa.vercel.app",
  ]);
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", parseTrustProxyHops(trustProxy));
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        // Native clients generally do not send Origin; JWT auth still applies.
        if (
          !origin ||
          allowedClientOrigins.has("*") ||
          allowedClientOrigins.has(origin)
        ) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: "512kb", strict: true }));

  const authLimiter = enableRateLimits
    ? rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 8,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        handler: rateLimitHandler("authentication", 15 * 60 * 1000),
      })
    : (_request, _response, next) => next();
  const passwordResetLimiter = enableRateLimits
    ? rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 6,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        handler: rateLimitHandler("password-reset", 15 * 60 * 1000),
      })
    : (_request, _response, next) => next();
  const aiLimiter = enableRateLimits
    ? rateLimit({
        windowMs: 60 * 60 * 1000,
        limit: 5,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        handler: rateLimitHandler("AI", 60 * 60 * 1000),
      })
    : (_request, _response, next) => next();
  const profileAvatarLimiter = enableRateLimits
    ? rateLimit({
        windowMs: 60 * 60 * 1000,
        limit: 12,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        handler: rateLimitHandler("profile picture", 60 * 60 * 1000),
      })
    : (_request, _response, next) => next();
  const profileAvatarParser = express.raw({
    type: "image/*",
    limit: PROFILE_AVATAR_MAX_BYTES,
  });
  const friendRequestLimiter = enableRateLimits
    ? rateLimit({
        windowMs: 60 * 60 * 1000,
        limit: 12,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        handler: rateLimitHandler("friend invitation", 60 * 60 * 1000),
      })
    : (_request, _response, next) => next();

  app.get("/api/health", (_request, response) => {
    response.json({ status: "ok", service: "studyprep-api" });
  });

  app.post(
    "/api/auth/register",
    authLimiter,
    async (request, response, next) => {
      try {
        const parsed = registerSchema.safeParse(request.body);
        if (!parsed.success) {
          return responseError(
            response,
            400,
            "VALIDATION_ERROR",
            "Check the account fields. An adult professional-use attestation is required for an account.",
            formatZodIssues(parsed.error),
          );
        }
        const email = parsed.data.email.toLowerCase();
        const existing = await UserModel.findOne({ email });
        if (existing) {
          return responseError(
            response,
            409,
            "ACCOUNT_EXISTS",
            "An account with this email already exists. Sign in instead.",
          );
        }
        const passwordHash = await bcrypt.hash(parsed.data.password, 12);
        let user;
        for (let attempt = 0; attempt < 5; attempt += 1) {
          try {
            user = await UserModel.create({
              email,
              passwordHash,
              adultProfessionalAttested: true,
              friendCode: generateFriendCode(),
            });
            break;
          } catch (error) {
            if (isFriendCodeCollision(error) && attempt < 4) continue;
            if (isDuplicateKey(error)) {
              return responseError(
                response,
                409,
                "ACCOUNT_EXISTS",
                "An account with this email already exists. Sign in instead.",
              );
            }
            throw error;
          }
        }
        if (!user) throw new Error("Could not create an account with an invite code.");
        const userId = String(user._id || user.id);
        const token = createAccessToken(
          userId,
          jwtSecret,
          jwtTtl,
          user.sessionVersion || 0,
        );
        return response.status(201).json({
          token,
          user: {
            id: userId,
            email: user.email,
            adultProfessionalAttested: true,
          },
        });
      } catch (error) {
        return next(error);
      }
    },
  );

  app.post("/api/auth/login", authLimiter, async (request, response, next) => {
    try {
      const parsed = loginSchema.safeParse(request.body);
      if (!parsed.success) {
        return responseError(
          response,
          400,
          "VALIDATION_ERROR",
          "Enter a valid email address and password.",
          formatZodIssues(parsed.error),
        );
      }
      const userQuery = UserModel.findOne({
        email: parsed.data.email.toLowerCase(),
      });
      // Mongoose hides the password hash by default; in-memory route tests return a normal promise.
      const resolvedUser = await (typeof userQuery?.select === "function"
        ? userQuery.select("+passwordHash +sessionVersion")
        : userQuery);
      if (
        !resolvedUser ||
        !resolvedUser.passwordHash ||
        !(await bcrypt.compare(parsed.data.password, resolvedUser.passwordHash))
      ) {
        return responseError(
          response,
          401,
          "INVALID_CREDENTIALS",
          "Email or password is incorrect.",
        );
      }
      if (resolvedUser.adultProfessionalAttested !== true) {
        return responseError(
          response,
          403,
          "ACCOUNT_NOT_ELIGIBLE",
          "This account is not enabled for cloud or AI features.",
        );
      }
      const userId = String(resolvedUser._id || resolvedUser.id);
      const token = createAccessToken(
        userId,
        jwtSecret,
        jwtTtl,
        resolvedUser.sessionVersion || 0,
      );
      return response.json({
        token,
        user: {
          id: userId,
          email: resolvedUser.email,
          adultProfessionalAttested: true,
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  app.post(
    "/api/auth/password/forgot",
    passwordResetLimiter,
    async (request, response, next) => {
      const parsed = passwordResetRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return responseError(
          response,
          400,
          "VALIDATION_ERROR",
          "Enter a valid email address.",
          formatZodIssues(parsed.error),
        );
      }
      if (!passwordResetEmailConfigured()) {
        return responseError(
          response,
          503,
          "PASSWORD_RESET_UNAVAILABLE",
          "Email password reset is not configured on this server. Contact the project administrator.",
        );
      }

      const email = parsed.data.email.toLowerCase();
      const now = new Date();
      try {
        const userQuery = UserModel.findOne({ email });
        const resetUser = await (typeof userQuery?.select === "function"
          ? userQuery.select("+passwordResetSentAt")
          : userQuery);
        const previousSentAt = resetUser?.passwordResetSentAt
          ? new Date(resetUser.passwordResetSentAt).getTime()
          : 0;
        const canSend =
          resetUser &&
          (!previousSentAt ||
            now.getTime() - previousSentAt >= PASSWORD_RESET_RESEND_COOLDOWN_MS);

        if (canSend) {
          const code = randomInt(100_000_000_000, 1_000_000_000_000).toString();
          const codeHash = hashPasswordResetCode(jwtSecret, email, code);
          const resetFields = {
            passwordResetCodeHash: codeHash,
            passwordResetExpiresAt: new Date(
              now.getTime() + PASSWORD_RESET_CODE_TTL_MS,
            ),
            passwordResetSentAt: now,
          };
          if (typeof resetUser.save === "function") {
            Object.assign(resetUser, resetFields);
            await resetUser.save();
          } else {
            await UserModel.findOneAndUpdate(
              { email },
              { $set: resetFields },
              { new: true },
            );
          }

          // Send asynchronously so SMTP latency does not reveal whether an address exists.
          // There is no durable mail queue in this prototype; monitor the redacted failure log.
          void Promise.resolve()
            .then(() => passwordResetEmailSender({ to: email, code }))
            .catch(() => {
              console.error(
                "[studyprep-api] Password reset email delivery failed; details redacted.",
              );
            });
        }

        return response.status(202).json({
          message: PASSWORD_RESET_GENERIC_MESSAGE,
        });
      } catch (error) {
        return next(error);
      }
    },
  );

  app.post(
    "/api/auth/password/reset",
    passwordResetLimiter,
    async (request, response, next) => {
      const parsed = passwordResetSchema.safeParse(request.body);
      if (!parsed.success) {
        return responseError(
          response,
          400,
          "VALIDATION_ERROR",
          "Check the reset code and new password. Use a 12-digit code and a 12–128 character password.",
          formatZodIssues(parsed.error),
        );
      }

      const email = parsed.data.email.toLowerCase();
      const codeHash = hashPasswordResetCode(
        jwtSecret,
        email,
        parsed.data.code,
      );
      try {
        const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
        const updatedUser = await UserModel.findOneAndUpdate(
          {
            email,
            passwordResetCodeHash: codeHash,
            passwordResetExpiresAt: { $gt: new Date() },
          },
          {
            $set: { passwordHash },
            $inc: { sessionVersion: 1 },
            $unset: {
              passwordResetCodeHash: 1,
              passwordResetExpiresAt: 1,
              passwordResetSentAt: 1,
            },
          },
          { new: true, runValidators: true },
        );
        if (!updatedUser) {
          return responseError(
            response,
            400,
            "INVALID_RESET_CODE",
            "That reset code is invalid or expired. Request a new code and try again.",
          );
        }
        return response.json({
          message: "Password reset complete. Sign in with your new password.",
        });
      } catch (error) {
        return next(error);
      }
    },
  );

  const authenticate = requireAuth(jwtSecret, UserModel);

  app.get("/api/auth/me", authenticate, (request, response) => {
    response.json({
      user: {
        id: request.auth.userId,
        adultProfessionalAttested: request.auth.adultProfessionalAttested,
      },
    });
  });

  app.get("/api/profile", authenticate, async (request, response, next) => {
    try {
      const user = await findProfileUser(UserModel, request.auth.userId);
      if (!user) {
        return responseError(response, 404, "NOT_FOUND", "Profile not found.");
      }
      return response.json({ profile: toProfileJson(user) });
    } catch (error) {
      return next(error);
    }
  });

  app.put("/api/profile", authenticate, async (request, response, next) => {
    const parsed = profileSchema.safeParse(request.body);
    if (!parsed.success) {
      return responseError(
        response,
        400,
        "VALIDATION_ERROR",
        "Enter a display name of 1–32 characters.",
        formatZodIssues(parsed.error),
      );
    }
    try {
      const updateQuery = UserModel.findOneAndUpdate(
        { _id: request.auth.userId },
        { $set: { displayName: parsed.data.displayName } },
        { new: true, runValidators: true },
      );
      const user = await (typeof updateQuery?.select === "function"
        ? updateQuery.select("displayName avatarUpdatedAt completedLectures +avatarData +avatarContentType")
        : updateQuery);
      if (!user) {
        return responseError(response, 404, "NOT_FOUND", "Profile not found.");
      }
      return response.json({ profile: toProfileJson(user) });
    } catch (error) {
      return next(error);
    }
  });

  app.put(
    "/api/profile/avatar",
    authenticate,
    profileAvatarLimiter,
    profileAvatarParser,
    async (request, response, next) => {
      const contentType = (request.get("content-type") || "")
        .split(";")[0]
        .trim()
        .toLowerCase();
      if (!PROFILE_AVATAR_CONTENT_TYPES.has(contentType)) {
        return responseError(
          response,
          415,
          "UNSUPPORTED_MEDIA_TYPE",
          "Profile pictures must be JPEG, PNG, or WebP images.",
        );
      }
      if (
        !Buffer.isBuffer(request.body) ||
        !hasSupportedImageSignature(request.body, contentType)
      ) {
        return responseError(
          response,
          400,
          "INVALID_PROFILE_IMAGE",
          "The selected file is not a valid JPEG, PNG, or WebP image.",
        );
      }
      try {
        const updateQuery = UserModel.findOneAndUpdate(
          { _id: request.auth.userId },
          {
            $set: {
              avatarData: request.body,
              avatarContentType: contentType,
              avatarUpdatedAt: new Date(),
            },
          },
          { new: true, runValidators: true },
        );
        const user = await (typeof updateQuery?.select === "function"
          ? updateQuery.select("displayName avatarUpdatedAt completedLectures +avatarData +avatarContentType")
          : updateQuery);
        if (!user) {
          return responseError(response, 404, "NOT_FOUND", "Profile not found.");
        }
        return response.json({ profile: toProfileJson(user) });
      } catch (error) {
        return next(error);
      }
    },
  );

  app.delete(
    "/api/profile/avatar",
    authenticate,
    profileAvatarLimiter,
    async (request, response, next) => {
      try {
        const user = await UserModel.findOneAndUpdate(
          { _id: request.auth.userId },
          {
            $unset: { avatarData: 1, avatarContentType: 1, avatarUpdatedAt: 1 },
          },
          { new: true, runValidators: true },
        );
        if (!user) {
          return responseError(response, 404, "NOT_FOUND", "Profile not found.");
        }
        return response.json({ profile: toProfileJson(user) });
      } catch (error) {
        return next(error);
      }
    },
  );

  app.put(
    "/api/profile/completed-lectures/:lessonId",
    authenticate,
    async (request, response, next) => {
      const lecture = BUILTIN_LECTURE_BY_ID.get(request.params.lessonId);
      if (!lecture) {
        return responseError(
          response,
          404,
          "LECTURE_NOT_FOUND",
          "That built-in lecture is not available for completion tracking.",
        );
      }
      try {
        const updateQuery = UserModel.findOneAndUpdate(
          {
            _id: request.auth.userId,
            "completedLectures.lessonId": { $ne: lecture.id },
          },
          {
            $push: {
              completedLectures: { lessonId: lecture.id, completedAt: new Date() },
            },
          },
          { new: true, runValidators: true },
        );
        let user = await (typeof updateQuery?.select === "function"
          ? updateQuery.select("displayName avatarUpdatedAt completedLectures +avatarData +avatarContentType")
          : updateQuery);
        if (!user) user = await findProfileUser(UserModel, request.auth.userId);
        if (!user) {
          return responseError(response, 404, "NOT_FOUND", "Profile not found.");
        }
        return response.json({ profile: toProfileJson(user) });
      } catch (error) {
        return next(error);
      }
    },
  );

  app.delete(
    "/api/profile/completed-lectures/:lessonId",
    authenticate,
    async (request, response, next) => {
      const lecture = BUILTIN_LECTURE_BY_ID.get(request.params.lessonId);
      if (!lecture) {
        return responseError(
          response,
          404,
          "LECTURE_NOT_FOUND",
          "That built-in lecture is not available for completion tracking.",
        );
      }
      try {
        const updateQuery = UserModel.findOneAndUpdate(
          { _id: request.auth.userId },
          { $pull: { completedLectures: { lessonId: lecture.id } } },
          { new: true, runValidators: true },
        );
        const user = await (typeof updateQuery?.select === "function"
          ? updateQuery.select("displayName avatarUpdatedAt completedLectures +avatarData +avatarContentType")
          : updateQuery);
        if (!user) {
          return responseError(response, 404, "NOT_FOUND", "Profile not found.");
        }
        return response.json({ profile: toProfileJson(user) });
      } catch (error) {
        return next(error);
      }
    },
  );

  app.get("/api/friends/invite-code", authenticate, async (request, response, next) => {
    try {
      const friendCode = await getOrCreateFriendCode(
        UserModel,
        request.auth.userId,
      );
      if (!friendCode) {
        return responseError(response, 404, "NOT_FOUND", "Account not found.");
      }
      return response.json({ inviteCode: friendCode });
    } catch (error) {
      return next(error);
    }
  });

  app.get("/api/friends", authenticate, async (request, response, next) => {
    try {
      const currentUserId = request.auth.userId;
      const relationships = await FriendshipModel.find({
        $or: [{ lowUserId: currentUserId }, { highUserId: currentUserId }],
      });
      const friends = [];
      const incomingRequests = [];
      const outgoingRequests = [];
      for (const relationship of relationships) {
        const otherId = otherFriendId(relationship, currentUserId);
        const isAccepted = relationship.status === "accepted";
        const user = await findFriendSummary(UserModel, otherId, isAccepted);
        if (!user) continue;
        const summary = toFriendSummary(user, isAccepted);
        if (isAccepted) {
          friends.push(summary);
          continue;
        }
        const requestSummary = {
          id: String(relationship._id || relationship.id),
          displayName: summary.displayName,
          createdAt: relationship.createdAt
            ? new Date(relationship.createdAt).toISOString()
            : null,
        };
        if (String(relationship.requesterId) === String(currentUserId)) {
          outgoingRequests.push(requestSummary);
        } else {
          incomingRequests.push(requestSummary);
        }
      }
      friends.sort((left, right) => left.displayName.localeCompare(right.displayName));
      return response.json({ friends, incomingRequests, outgoingRequests });
    } catch (error) {
      return next(error);
    }
  });

  app.post(
    "/api/friends/requests",
    authenticate,
    friendRequestLimiter,
    async (request, response, next) => {
      const parsed = friendInviteCodeSchema.safeParse(request.body);
      if (!parsed.success) {
        return responseError(
          response,
          400,
          "INVALID_INVITE_CODE",
          "Enter a valid 10-character friend invite code.",
          formatZodIssues(parsed.error),
        );
      }
      try {
        const targetQuery = UserModel.findOne({ friendCode: parsed.data.inviteCode });
        const target = await (typeof targetQuery?.select === "function"
          ? targetQuery.select("+friendCode")
          : targetQuery);
        if (!target) {
          return responseError(
            response,
            404,
            "INVITE_CODE_NOT_FOUND",
            "That invite code was not found. Check the code and try again.",
          );
        }
        const currentUserId = request.auth.userId;
        const targetUserId = target._id || target.id;
        if (String(targetUserId) === String(currentUserId)) {
          return responseError(
            response,
            400,
            "CANNOT_FRIEND_SELF",
            "You cannot send a friend request to your own account.",
          );
        }
        const pair = canonicalFriendPair(currentUserId, targetUserId);
        let existing = await FriendshipModel.findOne(pair);
        if (existing) {
          if (existing.status === "accepted") {
            return responseError(
              response,
              409,
              "ALREADY_FRIENDS",
              "You are already friends with this account.",
            );
          }
          if (String(existing.requesterId) === String(currentUserId)) {
            return response.json({
              request: {
                id: String(existing._id || existing.id),
                status: existing.status,
              },
            });
          }
          return responseError(
            response,
            409,
            "INCOMING_REQUEST_EXISTS",
            "This account has already sent you a request. Review it in your incoming requests.",
          );
        }
        try {
          const created = await FriendshipModel.create({
            ...pair,
            requesterId: currentUserId,
            status: "pending",
          });
          return response.status(201).json({
            request: {
              id: String(created._id || created.id),
              status: created.status,
            },
          });
        } catch (error) {
          if (!isDuplicateKey(error)) throw error;
          existing = await FriendshipModel.findOne(pair);
          if (existing?.status === "pending" &&
            String(existing.requesterId) === String(currentUserId)) {
            return response.json({
              request: {
                id: String(existing._id || existing.id),
                status: existing.status,
              },
            });
          }
          if (existing?.status === "accepted") {
            return responseError(response, 409, "ALREADY_FRIENDS", "You are already friends with this account.");
          }
          return responseError(
            response,
            409,
            "FRIEND_REQUEST_CONFLICT",
            "A friend request for this account is already pending.",
          );
        }
      } catch (error) {
        return next(error);
      }
    },
  );

  app.put(
    "/api/friends/requests/:requestId",
    authenticate,
    async (request, response, next) => {
      const parsedId = accountIdSchema.safeParse(request.params.requestId);
      const parsedBody = friendRequestActionSchema.safeParse(request.body);
      if (!parsedId.success || !parsedBody.success) {
        return responseError(
          response,
          400,
          "INVALID_FRIEND_REQUEST",
          "Choose a valid pending friend request and action.",
        );
      }
      try {
        const requestId = normalizeAccountId(parsedId.data);
        const relationship = await FriendshipModel.findOne({ _id: requestId });
        if (!relationship || relationship.status !== "pending") {
          return responseError(
            response,
            404,
            "FRIEND_REQUEST_NOT_FOUND",
            "That pending friend request was not found.",
          );
        }
        const currentUserId = normalizeAccountId(request.auth.userId);
        const requesterId = normalizeAccountId(relationship.requesterId);
        const recipientId =
          requesterId === normalizeAccountId(relationship.lowUserId)
            ? normalizeAccountId(relationship.highUserId)
            : normalizeAccountId(relationship.lowUserId);
        const action = parsedBody.data.action;
        if (action === "accept" || action === "decline") {
          if (currentUserId !== recipientId) {
            return responseError(
              response,
              403,
              "NOT_REQUEST_RECIPIENT",
              "Only the recipient can accept or decline this friend request.",
            );
          }
        } else if (currentUserId !== requesterId) {
          return responseError(
            response,
            403,
            "NOT_REQUEST_SENDER",
            "Only the sender can cancel this friend request.",
          );
        }

        if (action === "accept") {
          const updateQuery = FriendshipModel.findOneAndUpdate(
            { _id: requestId, status: "pending" },
            { $set: { status: "accepted", respondedAt: new Date() } },
            { new: true, runValidators: true },
          );
          const accepted = await updateQuery;
          if (!accepted) {
            return responseError(
              response,
              409,
              "FRIEND_REQUEST_ALREADY_HANDLED",
              "That friend request has already been handled.",
            );
          }
          return response.json({ status: "accepted" });
        }
        const removed = await FriendshipModel.findOneAndDelete({
          _id: requestId,
          status: "pending",
        });
        if (!removed) {
          return responseError(
            response,
            409,
            "FRIEND_REQUEST_ALREADY_HANDLED",
            "That friend request has already been handled.",
          );
        }
        return response.json({ status: action === "decline" ? "declined" : "cancelled" });
      } catch (error) {
        return next(error);
      }
    },
  );

  app.get(
    "/api/friends/:friendId/profile",
    authenticate,
    async (request, response, next) => {
      const parsedId = accountIdSchema.safeParse(request.params.friendId);
      if (!parsedId.success) {
        return responseError(response, 404, "FRIEND_NOT_FOUND", "Friend profile not found.");
      }
      const friendId = normalizeAccountId(parsedId.data);
      if (friendId === normalizeAccountId(request.auth.userId)) {
        return responseError(response, 404, "FRIEND_NOT_FOUND", "Friend profile not found.");
      }
      try {
        const pair = canonicalFriendPair(request.auth.userId, friendId);
        const relationship = await FriendshipModel.findOne({
          ...pair,
          status: "accepted",
        });
        if (!relationship) {
          return responseError(response, 404, "FRIEND_NOT_FOUND", "Friend profile not found.");
        }
        const friend = await findFriendProfile(UserModel, friendId);
        if (!friend) {
          return responseError(response, 404, "FRIEND_NOT_FOUND", "Friend profile not found.");
        }
        return response.json({ profile: toProfileJson(friend) });
      } catch (error) {
        return next(error);
      }
    },
  );

  app.delete(
    "/api/friends/:friendId",
    authenticate,
    async (request, response, next) => {
      const parsedId = accountIdSchema.safeParse(request.params.friendId);
      if (!parsedId.success) {
        return responseError(response, 404, "FRIEND_NOT_FOUND", "Friend not found.");
      }
      const friendId = normalizeAccountId(parsedId.data);
      if (friendId === normalizeAccountId(request.auth.userId)) {
        return responseError(response, 404, "FRIEND_NOT_FOUND", "Friend not found.");
      }
      try {
        const pair = canonicalFriendPair(request.auth.userId, friendId);
        const removed = await FriendshipModel.findOneAndDelete({
          ...pair,
          status: "accepted",
        });
        if (!removed) {
          return responseError(response, 404, "FRIEND_NOT_FOUND", "Friend not found.");
        }
        return response.status(204).end();
      } catch (error) {
        return next(error);
      }
    },
  );

  app.get("/api/materials", authenticate, async (request, response, next) => {
    try {
      const documents = await MaterialModel.find({
        ownerId: request.auth.userId,
      });
      const materials = Array.from(documents, toMaterialJson).sort(
        (left, right) =>
          (right.updatedAt || "").localeCompare(left.updatedAt || ""),
      );
      return response.json(materials);
    } catch (error) {
      return next(error);
    }
  });

  app.post("/api/materials", authenticate, async (request, response, next) => {
    try {
      const parsed = materialSchema.safeParse(request.body);
      if (!parsed.success) {
        return responseError(
          response,
          400,
          "VALIDATION_ERROR",
          "The material did not pass validation.",
          formatZodIssues(parsed.error),
        );
      }
      const record = {
        ownerId: request.auth.userId,
        materialId: parsed.data.id,
        ...parsed.data,
      };
      try {
        const created = await MaterialModel.create(record);
        return response.status(201).json(toMaterialJson(created));
      } catch (error) {
        if (isDuplicateKey(error)) {
          return responseError(
            response,
            409,
            "MATERIAL_EXISTS",
            "A material with this ID already exists in your account.",
          );
        }
        throw error;
      }
    } catch (error) {
      return next(error);
    }
  });

  app.get(
    "/api/materials/:id",
    authenticate,
    async (request, response, next) => {
      try {
        const record = await MaterialModel.findOne({
          ownerId: request.auth.userId,
          materialId: request.params.id,
        });
        if (!record)
          return responseError(
            response,
            404,
            "NOT_FOUND",
            "Material not found.",
          );
        return response.json(toMaterialJson(record));
      } catch (error) {
        return next(error);
      }
    },
  );

  app.put(
    "/api/materials/:id",
    authenticate,
    async (request, response, next) => {
      try {
        const parsed = materialSchema.safeParse(request.body);
        if (!parsed.success || parsed.data?.id !== request.params.id) {
          return responseError(
            response,
            400,
            "VALIDATION_ERROR",
            "The material ID and fields must be valid and match the URL.",
            parsed.success ? undefined : formatZodIssues(parsed.error),
          );
        }
        const fields = { ...parsed.data, materialId: parsed.data.id };
        delete fields.id;
        try {
          const saved = await MaterialModel.findOneAndUpdate(
            { ownerId: request.auth.userId, materialId: request.params.id },
            { $set: fields },
            {
              upsert: true,
              new: true,
              runValidators: true,
              setDefaultsOnInsert: true,
            },
          );
          return response.json(toMaterialJson(saved));
        } catch (error) {
          if (isDuplicateKey(error)) {
            return responseError(
              response,
              409,
              "MATERIAL_EXISTS",
              "A material with this ID already exists.",
            );
          }
          throw error;
        }
      } catch (error) {
        return next(error);
      }
    },
  );

  app.patch(
    "/api/materials/:id",
    authenticate,
    async (request, response, next) => {
      try {
        const parsed = renameSchema.safeParse(request.body);
        if (!parsed.success) {
          return responseError(
            response,
            400,
            "VALIDATION_ERROR",
            "Enter a valid material title.",
            formatZodIssues(parsed.error),
          );
        }
        const updated = await MaterialModel.findOneAndUpdate(
          { ownerId: request.auth.userId, materialId: request.params.id },
          { $set: { title: parsed.data.title } },
          { new: true, runValidators: true },
        );
        if (!updated)
          return responseError(
            response,
            404,
            "NOT_FOUND",
            "Material not found.",
          );
        return response.json(toMaterialJson(updated));
      } catch (error) {
        return next(error);
      }
    },
  );

  app.delete(
    "/api/materials/:id",
    authenticate,
    async (request, response, next) => {
      try {
        const removed = await MaterialModel.findOneAndDelete({
          ownerId: request.auth.userId,
          materialId: request.params.id,
        });
        if (!removed)
          return responseError(
            response,
            404,
            "NOT_FOUND",
            "Material not found.",
          );
        return response.status(204).end();
      } catch (error) {
        return next(error);
      }
    },
  );

  app.post(
    "/api/ai/quiz",
    authenticate,
    aiLimiter,
    async (request, response, next) => {
      if (request.auth.adultProfessionalAttested !== true) {
        return responseError(
          response,
          403,
          "AI_AGE_OR_USE_RESTRICTED",
          "Gemini generation is available only to accounts attesting they are at least 18 and using it for professional or business learning.",
        );
      }
      const parsed = aiRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return responseError(
          response,
          400,
          "VALIDATION_ERROR",
          "Only an explicitly selected text passage (80–8,000 characters) and per-request free-tier consent are accepted. Images, PDFs, and other fields are not accepted.",
          formatZodIssues(parsed.error),
        );
      }
      try {
        const quiz = await aiGenerator(parsed.data.selectedText);
        return response.json({
          quiz,
          provider: "Google Gemini API",
          model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
          inputPolicy: "only-selected-text",
        });
      } catch (error) {
        if (error instanceof AiProviderError) {
          return responseError(
            response,
            error.status,
            error.code,
            error.message,
          );
        }
        return next(error);
      }
    },
  );

  app.use((_request, response) => {
    responseError(response, 404, "NOT_FOUND", "API route not found.");
  });

  app.use((error, _request, response, _next) => {
    if (
      error instanceof SyntaxError &&
      Object.prototype.hasOwnProperty.call(error, "body")
    ) {
      return responseError(
        response,
        400,
        "INVALID_JSON",
        "Request body must be valid JSON.",
      );
    }
    if (error?.type === "entity.too.large") {
      return responseError(
        response,
        413,
        "REQUEST_TOO_LARGE",
        _request.path === "/api/profile/avatar"
          ? "Profile pictures must be 128 KB or smaller after optimization."
          : "Request is too large. Submit only a short selected text passage.",
      );
    }
    // Deliberately log no request body, note text, credentials, or provider response.
    console.error(
      `[studyprep-api] ${error?.name || "Error"} on request; details redacted.`,
    );
    return responseError(
      response,
      500,
      "INTERNAL_ERROR",
      "The server could not complete the request. Your local materials remain available.",
    );
  });

  return app;
}
