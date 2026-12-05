import type { Firestore } from "firebase/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  update: vi.fn(),
  runTransaction: vi.fn(),
  timestamp: { serverTimestamp: true },
}));

vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, _collection: string, id: string) => ({ id }),
  runTransaction: mocks.runTransaction,
  serverTimestamp: () => mocks.timestamp,
}));

import { DRAFT_CONFLICT_MESSAGE, saveDraftEdits } from "./save-draft";

const db = {} as Firestore;

describe("saveDraftEdits", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.runTransaction.mockImplementation((_db: unknown, callback: (transaction: unknown) => unknown) =>
      callback({ get: mocks.get, update: mocks.update }));
    mocks.get.mockResolvedValue({ exists: () => true, data: () => ({ status: "draft" }) });
  });

  it("reads the current draft and queues only a draft save with server audit time", async () => {
    await saveDraftEdits(db, "my-event", { title: "Updated draft" });
    expect(mocks.get).toHaveBeenCalledWith({ id: "my-event" });
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith({ id: "my-event" }, {
      title: "Updated draft", status: "draft", publishedAt: null, updatedAt: mocks.timestamp,
    });
    expect(mocks.get.mock.invocationCallOrder[0]).toBeLessThan(mocks.update.mock.invocationCallOrder[0]);
  });

  it.each(["published", "cancelled", undefined, "unknown"])("does not write over current state %s", async (status) => {
    mocks.get.mockResolvedValue({ exists: () => true, data: () => ({ status }) });
    await expect(saveDraftEdits(db, "my-event", { title: "Stale changes" }))
      .rejects.toThrow(DRAFT_CONFLICT_MESSAGE);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("does not recreate a deleted draft", async () => {
    mocks.get.mockResolvedValue({ exists: () => false });
    await expect(saveDraftEdits(db, "deleted", {})).rejects.toThrow("no longer exists");
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("rechecks publication state when Firestore retries a conflicting transaction", async () => {
    mocks.get
      .mockResolvedValueOnce({ exists: () => true, data: () => ({ status: "draft" }) })
      .mockResolvedValueOnce({ exists: () => true, data: () => ({ status: "published" }) });
    mocks.runTransaction.mockImplementationOnce(async (_db: unknown, callback: (transaction: unknown) => unknown) => {
      const transaction = { get: mocks.get, update: mocks.update };
      // First attempt's queued update is discarded, as on a Firestore conflict.
      await callback(transaction);
      await callback(transaction);
    });
    await expect(saveDraftEdits(db, "my-event", { title: "Stale changes" }))
      .rejects.toThrow(DRAFT_CONFLICT_MESSAGE);
    expect(mocks.get).toHaveBeenCalledTimes(2);
    expect(mocks.update).toHaveBeenCalledTimes(1);
  });

  it("does not let supplied fields change the draft state or audit timestamp", async () => {
    await saveDraftEdits(db, "my-event", { status: "published", publishedAt: "forged", updatedAt: "forged" });
    expect(mocks.update).toHaveBeenCalledWith({ id: "my-event" }, {
      status: "draft", publishedAt: null, updatedAt: mocks.timestamp,
    });
  });

  it.each(["permission-denied", "unavailable"])("propagates %s failures without writing", async (code) => {
    mocks.get.mockRejectedValue(new Error(code));
    await expect(saveDraftEdits(db, "my-event", {})).rejects.toThrow(code);
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
