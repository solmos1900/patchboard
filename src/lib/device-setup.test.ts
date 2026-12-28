import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  alertsAreOn,
  alreadyRegistered,
  faceIdIsSetUp,
  needsFaceIdSetup,
  rememberFaceId,
  upsertSubscription,
} from "./device-setup";

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

const blocked = () => {
  throw new Error("storage blocked");
};

describe("Face ID on this device", () => {
  it("is not set up until remembered", () => {
    const storage = memory();
    assert.equal(faceIdIsSetUp(storage), false);
    rememberFaceId(storage);
    assert.equal(faceIdIsSetUp(storage), true);
  });

  it("keeps the button when storage is blocked", () => {
    const storage = { getItem: blocked, setItem: blocked };
    rememberFaceId(storage);
    assert.equal(faceIdIsSetUp(storage), false);
  });

  it("recognises a device that already has a passkey", () => {
    const error = new Error("previously registered");
    error.name = "InvalidStateError";
    assert.equal(alreadyRegistered(error), true);
    assert.equal(alreadyRegistered(new Error("other")), false);
  });
});

describe("alerts on this device", () => {
  const sub = { endpoint: "https://push.example/1" };

  it("are on when the server accepts this device's subscription", async () => {
    const saved: unknown[] = [];
    const on = await alertsAreOn("granted", async () => sub, async (s) => {
      saved.push(s);
      return true;
    });
    assert.equal(on, true);
    assert.deepEqual(saved, [sub]);
  });

  it("are off without permission", async () => {
    const on = await alertsAreOn("default", async () => sub, async () => true);
    assert.equal(on, false);
  });

  it("are off without a subscription", async () => {
    const on = await alertsAreOn("granted", async () => null, async () => true);
    assert.equal(on, false);
  });

  it("are off when the server cannot save it", async () => {
    const on = await alertsAreOn("granted", async () => sub, async () => false);
    assert.equal(on, false);
  });
});

describe("saved push subscriptions", () => {
  const a = { endpoint: "a", keys: { auth: "1" } };
  const b = { endpoint: "b", keys: { auth: "2" } };

  it("need no write when already saved", () => {
    assert.equal(upsertSubscription([a, b], { ...a }), null);
  });

  it("add new devices and replace changed keys", () => {
    assert.deepEqual(upsertSubscription([a], b), [a, b]);
    const changed = { endpoint: "a", keys: { auth: "3" } };
    assert.deepEqual(upsertSubscription([a, b], changed), [b, changed]);
  });

  it("keep the newest ten", () => {
    const ten = Array.from({ length: 10 }, (_, i) => ({ endpoint: `${i}` }));
    const next = upsertSubscription(ten, { endpoint: "new" });
    assert.equal(next?.length, 10);
    assert.equal(next?.[0].endpoint, "1");
  });
});

describe("needsFaceIdSetup", () => {
  it("is false once this browser or the server knows", async () => {
    const storage = memory();
    assert.equal(await needsFaceIdSetup(storage, async () => true), false);
    assert.equal(await needsFaceIdSetup(storage, async () => false), true);
    rememberFaceId(storage);
    assert.equal(await needsFaceIdSetup(storage, async () => false), false);
  });
  it("still offers setup when the server can't be reached", async () => {
    assert.equal(
      await needsFaceIdSetup(memory(), async () => blocked()),
      true,
    );
  });
});
