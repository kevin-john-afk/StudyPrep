import "dotenv/config";
import mongoose from "mongoose";
import { createApp } from "./app.js";
import { Friendship, Material, User } from "./models.js";

const port = Number(process.env.PORT || 4000);
const jwtSecret = process.env.JWT_SECRET || "";
const mongoUri = process.env.MONGODB_URI || "";

if (jwtSecret.length < 32) {
  console.error(
    "StudyPrep API will not start: set JWT_SECRET to at least 32 random characters in server/.env.",
  );
  process.exit(1);
}
if (!mongoUri) {
  console.error(
    "StudyPrep API will not start: set MONGODB_URI in server/.env.",
  );
  process.exit(1);
}

try {
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10_000 });
} catch (error) {
  console.error(
    `StudyPrep API could not connect to MongoDB (${error?.name || "connection error"}). Check Docker Compose and MONGODB_URI.`,
  );
  process.exit(1);
}

try {
  await Promise.all([
    User.createIndexes(),
    Material.createIndexes(),
    Friendship.createIndexes(),
  ]);
} catch (error) {
  console.error(
    `StudyPrep API could not ensure MongoDB indexes (${error?.name || "index error"}). Check the database user and schema permissions.`,
  );
  await mongoose.disconnect();
  process.exit(1);
}

const app = createApp({ jwtSecret });
const server = app.listen(port, "0.0.0.0", () => {
  console.log(
    `StudyPrep API listening on 0.0.0.0:${port}; Gemini configured: ${Boolean(process.env.GEMINI_API_KEY)}; trusted proxy hops: ${app.get("trust proxy") || 0}.`,
  );
});

function shutdown(signal) {
  console.log(`StudyPrep API received ${signal}; closing server.`);
  server.close(() => {
    mongoose.disconnect().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
