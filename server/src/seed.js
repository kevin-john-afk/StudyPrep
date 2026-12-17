import "dotenv/config";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { User, Material } from "./models.js";

const uri = process.env.MONGODB_URI;
const email = (process.env.DEMO_EMAIL || "").trim().toLowerCase();
const password = process.env.DEMO_PASSWORD || "";
if (!uri || !email || password.length < 12) {
  console.error(
    "Seed stopped. Set MONGODB_URI, DEMO_EMAIL, and a DEMO_PASSWORD of at least 12 characters in server/.env.",
  );
  process.exit(1);
}

await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
try {
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.findOneAndUpdate(
    { email },
    { $set: { email, passwordHash, adultProfessionalAttested: true } },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
  );
  const ownerId = user._id;
  const demoMaterials = [
    {
      materialId: "demo-process-notes-001",
      kind: "notes",
      title: "Sample: safe equipment handover",
      notes:
        "Before a handover, the outgoing operator records the equipment condition and any active warnings. The incoming operator compares the record with the equipment, confirms the current status, and asks for clarification when a reading is missing. Both operators sign the handover log after discrepancies are resolved. The supervisor reviews unresolved safety issues before the equipment returns to service.",
    },
    {
      materialId: "demo-process-quiz-001",
      kind: "quiz",
      title: "Sample: handover review",
      questions: [
        {
          type: "multiple",
          prompt: "What should the outgoing operator record before handover?",
          options: [
            "Equipment condition and active warnings",
            "The incoming operator’s personal address",
            "A new equipment purchase order",
            "A forecast for next year",
          ],
          correctIndex: 0,
          answer: "Equipment condition and active warnings",
          explanation:
            "The handover record documents condition and current warnings.",
        },
      ],
    },
  ];
  for (const material of demoMaterials) {
    await Material.findOneAndUpdate(
      { ownerId, materialId: material.materialId },
      { $set: { ...material, ownerId } },
      {
        upsert: true,
        new: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      },
    );
  }
  console.log(
    `Seeded ${demoMaterials.length} synthetic materials for ${email}. This account is for local demonstration only.`,
  );
  console.log(
    "Demo credentials are the values configured in server/.env; never reuse them on a public deployment.",
  );
} finally {
  await mongoose.disconnect();
}
