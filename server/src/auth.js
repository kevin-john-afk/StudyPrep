import jwt from "jsonwebtoken";

export function createAccessToken(
  userId,
  secret,
  expiresIn = "7d",
  sessionVersion = 0,
) {
  return jwt.sign(
    {
      sub: String(userId),
      adultProfessionalAttested: true,
      sessionVersion: Number.isInteger(sessionVersion) ? sessionVersion : 0,
    },
    secret,
    {
      expiresIn,
      issuer: "studyprep-api",
      audience: "studyprep-client",
    },
  );
}

export function verifyAccessToken(token, secret) {
  const decoded = jwt.verify(token, secret, {
    issuer: "studyprep-api",
    audience: "studyprep-client",
  });
  if (typeof decoded.sub !== "string") throw new Error("Invalid access token");
  return {
    userId: decoded.sub,
    adultProfessionalAttested: decoded.adultProfessionalAttested === true,
    sessionVersion:
      Number.isInteger(decoded.sessionVersion) && decoded.sessionVersion >= 0
        ? decoded.sessionVersion
        : 0,
  };
}

export function requireAuth(secret, UserModel) {
  return async (request, response, next) => {
    const header = request.get("authorization") || "";
    const match = /^Bearer ([A-Za-z0-9._~-]+)$/.exec(header);
    if (!match) {
      return response.status(401).json({
        error: {
          code: "AUTH_REQUIRED",
          message: "Sign in to use cloud materials.",
        },
      });
    }

    let auth;
    try {
      auth = verifyAccessToken(match[1], secret);
    } catch {
      return response.status(401).json({
        error: {
          code: "INVALID_SESSION",
          message: "Your session is invalid or expired. Sign in again.",
        },
      });
    }

    if (UserModel) {
      try {
        const userQuery = UserModel.findOne({ _id: auth.userId });
        const user = await (typeof userQuery?.select === "function"
          ? userQuery.select("+sessionVersion")
          : userQuery);
        if (!user || Number(user.sessionVersion || 0) !== auth.sessionVersion) {
          return response.status(401).json({
            error: {
              code: "INVALID_SESSION",
              message: "Your session is invalid or expired. Sign in again.",
            },
          });
        }
      } catch (error) {
        return next(error);
      }
    }

    request.auth = auth;
    return next();
  };
}
