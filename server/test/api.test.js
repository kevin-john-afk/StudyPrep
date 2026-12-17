import test from "node:test";
import assert from "node:assert/strict";
import { createApp, parseTrustProxyHops } from "../src/app.js";

function createMemoryModels() {
  const users = [];
  const materials = [];
  const friendships = [];
  let nextUserId = 0;
  let nextMaterialId = 0;
  let nextFriendshipId = 0;

  function valuesAtPath(record, path) {
    return path.split(".").reduce(
      (values, key) =>
        values.flatMap((value) =>
          Array.isArray(value)
            ? value.map((entry) => entry?.[key]).filter((entry) => entry !== undefined)
            : value?.[key] === undefined
              ? []
              : [value[key]],
        ),
      [record],
    );
  }

  function sameValue(left, right) {
    if (left instanceof Date || right instanceof Date) {
      return new Date(left).getTime() === new Date(right).getTime();
    }
    return String(left) === String(right);
  }

  function matchesQuery(record, query) {
    return Object.entries(query).every(([key, expected]) => {
      if (key === "$or") return expected.some((part) => matchesQuery(record, part));
      if (key === "$and") return expected.every((part) => matchesQuery(record, part));
      const values = valuesAtPath(record, key);
      if (expected && typeof expected === "object" && !(expected instanceof Date)) {
        if (Object.prototype.hasOwnProperty.call(expected, "$gt")) {
          return values.some((value) => new Date(value).getTime() > new Date(expected.$gt).getTime());
        }
        if (Object.prototype.hasOwnProperty.call(expected, "$ne")) {
          return values.every((value) => !sameValue(value, expected.$ne));
        }
        if (Object.prototype.hasOwnProperty.call(expected, "$exists")) {
          return Boolean(values.length) === expected.$exists;
        }
        if (Object.prototype.hasOwnProperty.call(expected, "$in")) {
          return values.some((value) => expected.$in.some((entry) => sameValue(value, entry)));
        }
      }
      if (expected === null && values.length === 0) return true;
      return values.some((value) => sameValue(value, expected));
    });
  }

  function applyUpdate(record, update) {
    Object.assign(record, structuredClone(update.$set || {}));
    for (const [key, amount] of Object.entries(update.$inc || {})) {
      record[key] = (record[key] || 0) + amount;
    }
    for (const [key, value] of Object.entries(update.$push || {})) {
      record[key] ||= [];
      record[key].push(structuredClone(value));
    }
    for (const [key, value] of Object.entries(update.$pull || {})) {
      const conditions = value && typeof value === "object" ? value : { $eq: value };
      record[key] = (record[key] || []).filter((entry) => {
        if (Object.prototype.hasOwnProperty.call(conditions, "$eq")) {
          return !sameValue(entry, conditions.$eq);
        }
        return !Object.entries(conditions).every(([conditionKey, expected]) =>
          sameValue(entry?.[conditionKey], expected),
        );
      });
    }
    for (const key of Object.keys(update.$unset || {})) delete record[key];
  }

  class MemoryUser {
    static async findOne(query) {
      return users.find((user) => matchesQuery(user, query)) || null;
    }
    static async create(record) {
      if (users.some((user) => user.email === record.email)) {
        const error = new Error("duplicate email");
        error.code = 11000;
        error.keyPattern = { email: 1 };
        throw error;
      }
      if (users.some((user) => user.friendCode === record.friendCode)) {
        const error = new Error("duplicate friend code");
        error.code = 11000;
        error.keyPattern = { friendCode: 1 };
        throw error;
      }
      const user = {
        _id: String(++nextUserId).padStart(24, "0"),
        sessionVersion: 0,
        completedLectures: [],
        ...record,
      };
      users.push(user);
      return user;
    }
    static async findOneAndUpdate(query, update) {
      const user = users.find((candidate) => matchesQuery(candidate, query));
      if (!user) return null;
      applyUpdate(user, update);
      return structuredClone(user);
    }
  }

  class MemoryMaterial {
    static async find(query) {
      return materials.filter((material) => matchesQuery(material, query));
    }
    static async create(record) {
      if (
        materials.some(
          (material) =>
            material.ownerId === record.ownerId &&
            material.materialId === record.materialId,
        )
      ) {
        const error = new Error("duplicate");
        error.code = 11000;
        throw error;
      }
      const saved = {
        _id: `material-${++nextMaterialId}`,
        ...structuredClone(record),
        updatedAt: new Date(),
      };
      materials.push(saved);
      return structuredClone(saved);
    }
    static async findOne(query) {
      return structuredClone(materials.find((material) => matchesQuery(material, query)) || null);
    }
    static async findOneAndUpdate(query, update, options = {}) {
      let record = materials.find((material) => matchesQuery(material, query));
      if (!record && options.upsert) {
        record = {
          _id: `material-${++nextMaterialId}`,
          ...structuredClone(query),
          ...structuredClone(update.$setOnInsert || {}),
        };
        materials.push(record);
      }
      if (!record) return null;
      applyUpdate(record, update);
      record.updatedAt = new Date();
      return structuredClone(record);
    }
    static async findOneAndDelete(query) {
      const index = materials.findIndex((material) => matchesQuery(material, query));
      if (index < 0) return null;
      return materials.splice(index, 1)[0];
    }
  }

  class MemoryFriendship {
    static async find(query) {
      return friendships
        .filter((relationship) => matchesQuery(relationship, query))
        .map((relationship) => structuredClone(relationship));
    }
    static async findOne(query) {
      return structuredClone(friendships.find((relationship) => matchesQuery(relationship, query)) || null);
    }
    static async create(record) {
      if (
        friendships.some((relationship) =>
          relationship.lowUserId === record.lowUserId &&
          relationship.highUserId === record.highUserId,
        )
      ) {
        const error = new Error("duplicate relationship");
        error.code = 11000;
        throw error;
      }
      const saved = {
        _id: String(++nextFriendshipId).padStart(24, "0"),
        status: "pending",
        createdAt: new Date(),
        updatedAt: new Date(),
        ...structuredClone(record),
      };
      friendships.push(saved);
      return structuredClone(saved);
    }
    static async findOneAndUpdate(query, update) {
      const relationship = friendships.find((entry) => matchesQuery(entry, query));
      if (!relationship) return null;
      applyUpdate(relationship, update);
      relationship.updatedAt = new Date();
      return structuredClone(relationship);
    }
    static async findOneAndDelete(query) {
      const index = friendships.findIndex((entry) => matchesQuery(entry, query));
      if (index < 0) return null;
      return friendships.splice(index, 1)[0];
    }
  }
  return {
    UserModel: MemoryUser,
    MaterialModel: MemoryMaterial,
    FriendshipModel: MemoryFriendship,
  };
}

async function withServer(run, options = {}) {
  const models = createMemoryModels();
  const app = createApp({
    ...models,
    jwtSecret: "test-secret-that-is-longer-than-32-characters-123",
    enableRateLimits: false,
    ...options,
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function register(baseUrl, email = "professional@example.test") {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password: "SecurePass!2026",
      adultProfessionalAttested: true,
    }),
  });
  assert.equal(response.status, 201);
  return response.json();
}

test("production Vercel origin can preflight and reach the registration route", async () => {
  const origin = "https://studyprep-pwa.vercel.app";
  await withServer(async (baseUrl) => {
    let response = await fetch(`${baseUrl}/api/auth/register`, {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type",
      },
    });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);

    // Invalid input proves POST reaches the matching route without creating an account.
    response = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(response.status, 400);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
    assert.equal((await response.json()).error.code, "VALIDATION_ERROR");

    response = await fetch(`${baseUrl}/api/auth/register`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://untrusted.example",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type",
      },
    });
    assert.equal(response.status, 404);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
  }, { clientOrigins: ["https://aleksisong-ax.github.io"] });
});

test("account profile details and pictures require authentication and stay account-scoped", async () => {
  await withServer(async (baseUrl) => {
    const account = await register(baseUrl);
    const headers = { Authorization: `Bearer ${account.token}` };
    let response = await fetch(`${baseUrl}/api/profile`);
    assert.equal(response.status, 401);

    response = await fetch(`${baseUrl}/api/profile`, { headers });
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).profile, {
      id: "000000000000000000000001",
      displayName: null,
      avatarDataUrl: null,
      avatarUpdatedAt: null,
      completedLectures: [],
    });

    response = await fetch(`${baseUrl}/api/profile`, {
      method: "PUT",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: "Aleksis" }),
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).profile.displayName, "Aleksis");

    const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x01, 0x02]);
    response = await fetch(`${baseUrl}/api/profile/avatar`, {
      method: "PUT",
      headers: { ...headers, "Content-Type": "image/jpeg" },
      body: jpegBytes,
    });
    assert.equal(response.status, 200);
    const uploadPayload = await response.json();
    assert.equal(
      uploadPayload.profile.avatarDataUrl,
      `data:image/jpeg;base64,${jpegBytes.toString("base64")}`,
    );

    response = await fetch(`${baseUrl}/api/profile`, {
      method: "PUT",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: "Aleksis Learner" }),
    });
    const updatedProfile = (await response.json()).profile;
    assert.equal(response.status, 200);
    assert.equal(updatedProfile.displayName, "Aleksis Learner");
    assert.equal(
      updatedProfile.avatarDataUrl,
      `data:image/jpeg;base64,${jpegBytes.toString("base64")}`,
    );

    response = await fetch(`${baseUrl}/api/profile`, { headers });
    const profile = (await response.json()).profile;
    assert.equal(profile.displayName, "Aleksis Learner");
    assert.equal(profile.avatarDataUrl, `data:image/jpeg;base64,${jpegBytes.toString("base64")}`);
    assert.ok(profile.avatarUpdatedAt);

    const secondAccountResponse = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "second-professional@example.test",
        password: "AnotherSecurePass!2026",
        adultProfessionalAttested: true,
      }),
    });
    assert.equal(secondAccountResponse.status, 201);
    const secondAccount = await secondAccountResponse.json();
    response = await fetch(`${baseUrl}/api/profile`, {
      headers: { Authorization: `Bearer ${secondAccount.token}` },
    });
    assert.equal((await response.json()).profile.avatarDataUrl, null);

    response = await fetch(`${baseUrl}/api/profile/avatar`, {
      method: "PUT",
      headers: { ...headers, "Content-Type": "image/jpeg" },
      body: Buffer.from("not an image"),
    });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, "INVALID_PROFILE_IMAGE");

    response = await fetch(`${baseUrl}/api/profile/avatar`, {
      method: "PUT",
      headers: { ...headers, "Content-Type": "image/svg+xml" },
      body: "<svg></svg>",
    });
    assert.equal(response.status, 415);

    response = await fetch(`${baseUrl}/api/profile/avatar`, {
      method: "PUT",
      headers: { ...headers, "Content-Type": "image/jpeg" },
      body: Buffer.alloc(128 * 1024 + 1),
    });
    assert.equal(response.status, 413);
    assert.equal((await response.json()).error.code, "REQUEST_TOO_LARGE");

    response = await fetch(`${baseUrl}/api/profile/avatar`, {
      method: "DELETE",
      headers,
    });
    assert.equal(response.status, 200);
    response = await fetch(`${baseUrl}/api/profile`, { headers });
    assert.equal((await response.json()).profile.avatarDataUrl, null);
  });
});

test("invite-code friendships expose only accepted-friend profiles and built-in lecture completions", async () => {
  await withServer(async (baseUrl) => {
    const alice = await register(baseUrl, "alice@example.test");
    const bob = await register(baseUrl, "bob@example.test");
    const charlie = await register(baseUrl, "charlie@example.test");
    const auth = (account) => ({ Authorization: `Bearer ${account.token}` });

    let response = await fetch(`${baseUrl}/api/friends/invite-code`, {
      headers: auth(alice),
    });
    assert.equal(response.status, 200);
    const aliceInvite = await response.json();
    assert.match(aliceInvite.inviteCode, /^[A-HJ-NP-Z2-9]{10}$/);
    assert.equal(Object.hasOwn(aliceInvite, "email"), false);

    response = await fetch(`${baseUrl}/api/friends`);
    assert.equal(response.status, 401);
    response = await fetch(`${baseUrl}/api/friends/requests`, {
      method: "POST",
      headers: { ...auth(bob), "Content-Type": "application/json" },
      body: JSON.stringify({ inviteCode: "not-a-code" }),
    });
    assert.equal(response.status, 400);

    response = await fetch(`${baseUrl}/api/friends/requests`, {
      method: "POST",
      headers: { ...auth(alice), "Content-Type": "application/json" },
      body: JSON.stringify({ inviteCode: aliceInvite.inviteCode }),
    });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, "CANNOT_FRIEND_SELF");

    response = await fetch(`${baseUrl}/api/friends/requests`, {
      method: "POST",
      headers: { ...auth(bob), "Content-Type": "application/json" },
      body: JSON.stringify({ inviteCode: "AAAAAAAAAA" }),
    });
    assert.equal(response.status, 404);

    response = await fetch(`${baseUrl}/api/profile`, {
      method: "PUT",
      headers: { ...auth(alice), "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: "Alice" }),
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).profile.displayName, "Alice");

    response = await fetch(`${baseUrl}/api/profile/avatar`, {
      method: "PUT",
      headers: { ...auth(alice), "Content-Type": "image/jpeg" },
      body: Buffer.from([0xff, 0xd8, 0xff, 0x01, 0x02]),
    });
    assert.equal(response.status, 200);

    response = await fetch(`${baseUrl}/api/profile/completed-lectures/general-knowledge`, {
      method: "PUT",
      headers: auth(bob),
    });
    assert.equal(response.status, 200);
    const markedProfile = (await response.json()).profile;
    assert.equal(markedProfile.completedLectures.length, 1);
    assert.equal(markedProfile.completedLectures[0].title, "General Knowledge");
    assert.ok(markedProfile.completedLectures[0].completedAt);

    response = await fetch(`${baseUrl}/api/profile/completed-lectures/general-knowledge`, {
      method: "PUT",
      headers: auth(bob),
    });
    assert.equal((await response.json()).profile.completedLectures.length, 1);

    response = await fetch(`${baseUrl}/api/profile/completed-lectures/basic-economy`, {
      method: "PUT",
      headers: auth(bob),
    });
    assert.equal(response.status, 200);
    const economyProfile = (await response.json()).profile;
    assert.equal(economyProfile.completedLectures.length, 2);
    const economyCompletion = economyProfile.completedLectures.find(
      (entry) => entry.lessonId === "basic-economy",
    );
    assert.equal(economyCompletion.title, "Basic Economy");
    assert.ok(economyCompletion.completedAt);

    response = await fetch(`${baseUrl}/api/profile/completed-lectures/basic-economy`, {
      method: "PUT",
      headers: auth(bob),
    });
    assert.equal((await response.json()).profile.completedLectures.length, 2);

    response = await fetch(`${baseUrl}/api/profile/completed-lectures/private-notes`, {
      method: "PUT",
      headers: auth(bob),
    });
    assert.equal(response.status, 404);

    response = await fetch(`${baseUrl}/api/friends/requests`, {
      method: "POST",
      headers: { ...auth(bob), "Content-Type": "application/json" },
      body: JSON.stringify({ inviteCode: aliceInvite.inviteCode.toLowerCase() }),
    });
    assert.equal(response.status, 201);
    const sentRequest = (await response.json()).request;
    assert.equal(sentRequest.status, "pending");

    response = await fetch(`${baseUrl}/api/friends`, { headers: auth(alice) });
    const alicePending = await response.json();
    assert.equal(alicePending.incomingRequests.length, 1);
    assert.equal(alicePending.incomingRequests[0].displayName, "Learner");
    assert.equal(Object.hasOwn(alicePending.incomingRequests[0], "email"), false);
    assert.equal(Object.hasOwn(alicePending.incomingRequests[0], "completedLectureCount"), false);
    assert.equal(Object.hasOwn(alicePending.incomingRequests[0], "avatarDataUrl"), false);

    response = await fetch(`${baseUrl}/api/friends/requests/${sentRequest.id}`, {
      method: "PUT",
      headers: { ...auth(bob), "Content-Type": "application/json" },
      body: JSON.stringify({ action: "accept" }),
    });
    assert.equal(response.status, 403);

    response = await fetch(`${baseUrl}/api/friends/requests/${sentRequest.id}`, {
      method: "PUT",
      headers: { ...auth(alice), "Content-Type": "application/json" },
      body: JSON.stringify({ action: "accept" }),
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).status, "accepted");

    response = await fetch(`${baseUrl}/api/friends`, { headers: auth(bob) });
    const bobFriends = await response.json();
    assert.equal(bobFriends.friends.length, 1);
    assert.equal(bobFriends.friends[0].displayName, "Alice");
    assert.equal(bobFriends.friends[0].completedLectureCount, 0);
    assert.equal(
      bobFriends.friends[0].avatarDataUrl.startsWith("data:image/jpeg;base64,"),
      true,
      "accepted friends expose the profile picture in the friend list",
    );
    assert.ok(bobFriends.friends[0].avatarUpdatedAt);
    assert.equal(Object.hasOwn(bobFriends.friends[0], "email"), false);
    assert.equal(Object.hasOwn(bobFriends.friends[0], "friendCode"), false);

    response = await fetch(`${baseUrl}/api/friends/${alice.user.id}/profile`, {
      headers: auth(bob),
    });
    assert.equal(response.status, 200);
    const friendProfile = (await response.json()).profile;
    assert.equal(friendProfile.displayName, "Alice");
    assert.equal(friendProfile.avatarDataUrl.startsWith("data:image/jpeg;base64,"), true);
    assert.deepEqual(friendProfile.completedLectures, []);
    assert.equal(Object.hasOwn(friendProfile, "email"), false);
    assert.equal(Object.hasOwn(friendProfile, "friendCode"), false);

    response = await fetch(`${baseUrl}/api/friends/${bob.user.id}/profile`, {
      headers: auth(alice),
    });
    const bobProfile = (await response.json()).profile;
    assert.equal(bobProfile.completedLectures.length, 2);
    assert.ok(bobProfile.completedLectures.some((entry) => entry.lessonId === "general-knowledge"));
    const sharedEconomyCompletion = bobProfile.completedLectures.find(
      (entry) => entry.lessonId === "basic-economy",
    );
    assert.equal(sharedEconomyCompletion.title, "Basic Economy");
    assert.equal(Object.hasOwn(bobProfile, "email"), false);

    const charlieInviteResponse = await fetch(`${baseUrl}/api/friends/invite-code`, {
      headers: auth(charlie),
    });
    const charlieInvite = await charlieInviteResponse.json();
    response = await fetch(`${baseUrl}/api/friends/${bob.user.id}/profile`, {
      headers: auth(charlie),
    });
    assert.equal(response.status, 404);

    response = await fetch(`${baseUrl}/api/friends/requests`, {
      method: "POST",
      headers: { ...auth(charlie), "Content-Type": "application/json" },
      body: JSON.stringify({ inviteCode: aliceInvite.inviteCode }),
    });
    assert.equal(response.status, 201);
    const charlieRequest = (await response.json()).request;
    response = await fetch(`${baseUrl}/api/friends/requests/${charlieRequest.id}`, {
      method: "PUT",
      headers: { ...auth(alice), "Content-Type": "application/json" },
      body: JSON.stringify({ action: "decline" }),
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).status, "declined");

    response = await fetch(`${baseUrl}/api/friends/requests`, {
      method: "POST",
      headers: { ...auth(alice), "Content-Type": "application/json" },
      body: JSON.stringify({ inviteCode: charlieInvite.inviteCode }),
    });
    assert.equal(response.status, 201);
    const outgoingRequest = (await response.json()).request;
    response = await fetch(`${baseUrl}/api/friends/requests/${outgoingRequest.id}`, {
      method: "PUT",
      headers: { ...auth(alice), "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel" }),
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).status, "cancelled");

    response = await fetch(`${baseUrl}/api/friends/${bob.user.id}`, {
      method: "DELETE",
      headers: auth(alice),
    });
    assert.equal(response.status, 204);
    response = await fetch(`${baseUrl}/api/friends/${bob.user.id}/profile`, {
      headers: auth(alice),
    });
    assert.equal(response.status, 404);
  });
});

test("trust proxy configuration requires a bounded numeric hop count", () => {
  assert.equal(parseTrustProxyHops(undefined), false);
  assert.equal(parseTrustProxyHops("0"), false);
  assert.equal(parseTrustProxyHops("1"), 1);
  assert.throws(() => parseTrustProxyHops("true"), /hop count/);
  assert.throws(() => parseTrustProxyHops("11"), /whole number/);
});

test("auth rate limits distinguish forwarded client IPs and return JSON retry guidance", async () => {
  await withServer(
    async (baseUrl) => {
      const sendInvalidLogin = (clientIp) =>
        fetch(`${baseUrl}/api/auth/login`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Forwarded-For": clientIp,
          },
          body: JSON.stringify({ email: "invalid", password: "password" }),
        });

      let response;
      for (let attempt = 0; attempt < 9; attempt += 1) {
        response = await sendInvalidLogin("203.0.113.10");
      }
      assert.equal(response.status, 429);
      assert.equal(response.headers.get("content-type")?.includes("application/json"), true);
      const rateError = await response.json();
      assert.equal(rateError.error.code, "RATE_LIMITED");
      assert.match(rateError.error.message, /Try again in about/);
      assert.ok(Number(response.headers.get("Retry-After")) > 0);

      response = await sendInvalidLogin("198.51.100.12");
      assert.equal(response.status, 400);
      assert.equal((await response.json()).error.code, "VALIDATION_ERROR");
    },
    { enableRateLimits: true, trustProxy: 1 },
  );
});

test("password reset uses a one-time code, hides account existence, and revokes old sessions", async () => {
  const sent = [];
  await withServer(
    async (baseUrl) => {
      const session = await register(baseUrl);
      const headers = { "Content-Type": "application/json" };
      let response = await fetch(`${baseUrl}/api/auth/password/forgot`, {
        method: "POST",
        headers,
        body: JSON.stringify({ email: "unknown@example.test" }),
      });
      assert.equal(response.status, 202);
      const unknownEmailResponse = await response.json();
      assert.equal(sent.length, 0);

      response = await fetch(`${baseUrl}/api/auth/password/forgot`, {
        method: "POST",
        headers,
        body: JSON.stringify({ email: "professional@example.test" }),
      });
      assert.equal(response.status, 202);
      assert.deepEqual(await response.json(), unknownEmailResponse);
      await new Promise((resolve) => setImmediate(resolve));
      assert.equal(sent.length, 1);
      assert.equal(sent[0].to, "professional@example.test");
      assert.match(sent[0].code, /^\d{12}$/);

      response = await fetch(`${baseUrl}/api/auth/password/forgot`, {
        method: "POST",
        headers,
        body: JSON.stringify({ email: "professional@example.test" }),
      });
      assert.equal(response.status, 202);
      assert.deepEqual(await response.json(), unknownEmailResponse);
      assert.equal(sent.length, 1);

      response = await fetch(`${baseUrl}/api/auth/password/reset`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          email: "professional@example.test",
          code: "000000000000",
          newPassword: "NewSecurePass!2027",
        }),
      });
      assert.equal(response.status, 400);
      assert.equal((await response.json()).error.code, "INVALID_RESET_CODE");

      response = await fetch(`${baseUrl}/api/auth/password/reset`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          email: "professional@example.test",
          code: sent[0].code,
          newPassword: "NewSecurePass!2027",
        }),
      });
      assert.equal(response.status, 200);

      response = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      assert.equal(response.status, 401);

      response = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          email: "professional@example.test",
          password: "SecurePass!2026",
        }),
      });
      assert.equal(response.status, 401);

      response = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          email: "professional@example.test",
          password: "NewSecurePass!2027",
        }),
      });
      assert.equal(response.status, 200);

      response = await fetch(`${baseUrl}/api/auth/password/reset`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          email: "professional@example.test",
          code: sent[0].code,
          newPassword: "AnotherSecurePass!2027",
        }),
      });
      assert.equal(response.status, 400);
      assert.equal((await response.json()).error.code, "INVALID_RESET_CODE");
    },
    {
      passwordResetEmailConfigured: () => true,
      passwordResetEmailSender: async (message) => sent.push(message),
    },
  );
});

test("password reset reports missing SMTP configuration without looking up accounts", async () => {
  await withServer(
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/auth/password/forgot`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "unknown@example.test" }),
      });
      assert.equal(response.status, 503);
      assert.equal(
        (await response.json()).error.code,
        "PASSWORD_RESET_UNAVAILABLE",
      );
    },
    { passwordResetEmailConfigured: () => false },
  );
});

test("API supports authenticated notes CRUD and keeps materials scoped to the account", async () => {
  await withServer(async (baseUrl) => {
    const session = await register(baseUrl);
    const headers = {
      Authorization: `Bearer ${session.token}`,
      "Content-Type": "application/json",
    };
    const note = {
      id: "notes_00000001",
      kind: "notes",
      noteType: "summary",
      title: "Process summary",
      notes: "Synthetic process notes for API CRUD testing.",
    };

    let response = await fetch(`${baseUrl}/api/materials`, {
      method: "POST",
      headers,
      body: JSON.stringify(note),
    });
    assert.equal(response.status, 201);
    const created = await response.json();
    assert.equal(created.title, "Process summary");
    assert.equal(created.noteType, "summary");

    response = await fetch(`${baseUrl}/api/materials`, { headers });
    assert.equal((await response.json()).length, 1);

    response = await fetch(`${baseUrl}/api/materials/${note.id}`, { headers });
    const fetched = await response.json();
    assert.equal(fetched.notes, note.notes);
    assert.equal(fetched.noteType, "summary");

    response = await fetch(`${baseUrl}/api/materials/${note.id}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ title: "Updated process notes" }),
    });
    assert.equal((await response.json()).title, "Updated process notes");

    const updated = {
      ...note,
      title: "Full update",
      notes: "Changed but still synthetic.",
    };
    response = await fetch(`${baseUrl}/api/materials/${note.id}`, {
      method: "PUT",
      headers,
      body: JSON.stringify(updated),
    });
    assert.equal((await response.json()).notes, updated.notes);

    response = await fetch(`${baseUrl}/api/materials/${note.id}`, {
      method: "DELETE",
      headers,
    });
    assert.equal(response.status, 204);
    response = await fetch(`${baseUrl}/api/materials`, { headers });
    assert.equal((await response.json()).length, 0);

    response = await fetch(`${baseUrl}/api/materials`, { method: "GET" });
    assert.equal(response.status, 401);
  });
});

test("AI route requires a valid adult-professional session and per-request consent, then returns a quiz", async () => {
  let receivedText = "";
  const fakeQuiz = {
    title: "Test quiz",
    questions: Array.from({ length: 5 }, (_, index) => ({
      type: "multiple",
      prompt: `Question ${index + 1}?`,
      options: ["A", "B", "C", "D"],
      correctIndex: 0,
      answer: "A",
      explanation: "Supported by the synthetic passage.",
    })),
  };
  await withServer(
    async (baseUrl) => {
      const session = await register(baseUrl);
      const body = {
        selectedText: "Synthetic process text ".repeat(5),
        onlySelectedText: true,
        consentToGeminiFreeTier: true,
      };
      let response = await fetch(`${baseUrl}/api/ai/quiz`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ...body, consentToGeminiFreeTier: false }),
      });
      assert.equal(response.status, 400);

      response = await fetch(`${baseUrl}/api/ai/quiz`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      assert.equal(response.status, 200);
      const result = await response.json();
      assert.equal(result.quiz.questions.length, 5);
      assert.equal(receivedText, body.selectedText.trim());
    },
    {
      aiGenerator: async (selectedText) => {
        receivedText = selectedText;
        return fakeQuiz;
      },
    },
  );
});

test("AI request schema rejects any source attachment or extra body field", async () => {
  await withServer(async (baseUrl) => {
    const session = await register(baseUrl);
    const response = await fetch(`${baseUrl}/api/ai/quiz`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        selectedText: "Synthetic process text ".repeat(5),
        onlySelectedText: true,
        consentToGeminiFreeTier: true,
        pdfBase64: "not-accepted",
      }),
    });
    assert.equal(response.status, 400);
    const payload = await response.json();
    assert.equal(payload.error.code, "VALIDATION_ERROR");
  });
});
