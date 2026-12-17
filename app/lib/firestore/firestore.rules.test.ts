import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  type Firestore,
  updateDoc,
  where,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { EVENT_CATEGORIES } from "../events/categories";
import { initializeApp as initializeAdminApp } from "firebase-admin/app";
import { getFirestore as getAdminFirestore } from "firebase-admin/firestore";
import { migrateProfile, migratePrivateProfiles } from "../../../scripts/lib/migrate-private-profiles.mjs";
import { DRAFT_CONFLICT_MESSAGE, saveDraftEdits } from "../events/save-draft";

const projectId = "demo-linkup";
let testEnvironment: RulesTestEnvironment;
const migrationDb = getAdminFirestore(initializeAdminApp({ projectId }, "migration-tests"));

function firestoreFor(
  uid: string,
  claims: Record<string, unknown> = { email_verified: true }
) {
  return testEnvironment
    .authenticatedContext(uid, {
      email: `${uid}@students.example.org`,
      ...claims,
    })
    .firestore();
}

function hostEventData(overrides: Record<string, unknown> = {}) {
  return {
    title: "Robotics meetup",
    description: "Build something fun.",
    location: "Room 201",
    category: "club",
    createdBy: "alpha-student",
    status: "published",
    visibility: "school",
    district: "Test District",
    school: "Alpha High",
    capacity: 24,
    startTime: Timestamp.fromDate(new Date("2030-01-10T16:00:00Z")),
    endTime: null,
    rsvpDeadline: null,
    hostName: "Alpha Student",
    source: "user-posted",
    imported: false,
    attendeeCount: 0,
    coverImageUrl: null,
    coverImagePublicId: null,
    moderationStatus: "pending",
    suppressionReason: null,
    relevanceScore: 0,
    aiCategory: null,
    reviewedAt: null,
    reviewedBy: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    publishedAt: serverTimestamp(),
    ...overrides,
  };
}

async function seedData() {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();

    await Promise.all([
      setDoc(doc(db, "users", "alpha-student"), {
        uid: "alpha-student",
        displayName: "Alpha Student",
        grade: "10",
        bio: "",
        interests: [],
        profileComplete: true,
        district: "Test District",
        school: "Alpha High",
      }),
      setDoc(doc(db, "users", "beta-student"), {
        uid: "beta-student",
        displayName: "Beta Student",
        grade: "10",
        bio: "",
        interests: [],
        profileComplete: true,
        district: "Test District",
        school: "Beta High",
      }),
      setDoc(doc(db, "users", "other-district"), {
        uid: "other-district",
        displayName: "Other Student",
        grade: "10",
        bio: "",
        interests: [],
        profileComplete: true,
        district: "Other District",
        school: "Other High",
      }),
      setDoc(doc(db, "privateUserProfiles", "alpha-student"), {
        uid: "alpha-student",
        lastName: "Student",
      }),
      setDoc(doc(db, "admins", "alpha-student"), {
        isAdmin: true,
      }),
      setDoc(doc(db, "calendarImportRequests", "calendar-request"), {
        requestedBy: "alpha-student",
        status: "pending",
      }),
      setDoc(doc(db, "calendarSources", "calendar-source"), {
        active: true,
        sourceType: "ics",
      }),
      setDoc(doc(db, "events", "alpha-school-event"), {
        createdBy: "system",
        status: "published",
        visibility: "school",
        district: "Test District",
        school: "Alpha High",
        startTime: Timestamp.fromDate(new Date("2030-01-01T12:00:00Z")),
      }),
      setDoc(doc(db, "events", "beta-school-event"), {
        createdBy: "system",
        status: "published",
        visibility: "school",
        district: "Test District",
        school: "Beta High",
        startTime: Timestamp.fromDate(new Date("2030-01-02T12:00:00Z")),
      }),
      setDoc(doc(db, "events", "district-event"), {
        createdBy: "system",
        status: "published",
        visibility: "district",
        district: "Test District",
        school: null,
        startTime: Timestamp.fromDate(new Date("2030-01-03T12:00:00Z")),
      }),
      setDoc(doc(db, "events", "other-district-event"), {
        createdBy: "system",
        status: "published",
        visibility: "district",
        district: "Other District",
        school: null,
        startTime: Timestamp.fromDate(new Date("2030-01-04T12:00:00Z")),
      }),
      setDoc(doc(db, "events", "alpha-draft"), {
        createdBy: "alpha-student",
        status: "draft",
        visibility: "school",
        district: "Test District",
        school: "Alpha High",
        startTime: Timestamp.fromDate(new Date("2030-01-05T12:00:00Z")),
      }),
      setDoc(doc(db, "events", "alpha-host-event"), {
        createdBy: "alpha-student",
        status: "published",
        visibility: "school",
        district: "Test District",
        school: "Alpha High",
        startTime: Timestamp.fromDate(new Date("2030-01-06T12:00:00Z")),
      }),
      setDoc(doc(db, "eventPreferences", "alpha-student_alpha-school-event"), {
        userId: "alpha-student",
        eventId: "alpha-school-event",
        school: "Alpha High",
        attendanceStatus: "going",
        connectionGoal: "friends",
      }),
      setDoc(doc(db, "eventPreferences", "beta-student_beta-school-event"), {
        userId: "beta-student",
        eventId: "beta-school-event",
        school: "Beta High",
        attendanceStatus: "going",
        connectionGoal: "friends",
      }),
    ]);
  });
}

beforeAll(async () => {
  testEnvironment = await initializeTestEnvironment({
    projectId,
    firestore: {
      rules: readFileSync("firestore.rules", "utf8"),
      host: "127.0.0.1",
      port: 8080,
    },
  });
});

beforeEach(async () => {
  await testEnvironment.clearFirestore();
  await seedData();
});

afterAll(async () => {
  await testEnvironment.cleanup();
  await migrationDb.terminate();
});

describe("LinkUp Firestore trust boundaries", () => {
  it("migrates legacy private fields without breaking school profile queries", async () => {
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "users", "peer"), {
        school: "Alpha High", district: "Test District", email: "private@example.edu", lastName: "Student",
      });
    });
    expect((await migrateProfile(migrationDb, "peer")).status).toBe("pending");
    expect((await migrationDb.doc("privateUserProfiles/peer").get()).exists).toBe(false);
    expect((await migrationDb.doc("users/peer").get()).data()?.email).toBe("private@example.edu");
    expect((await migrateProfile(migrationDb, "peer", true)).status).toBe("migrated");
    const profile = (await migrationDb.doc("users/peer").get()).data();
    expect(profile).toEqual({ school: "Alpha High", district: "Test District" });
    expect((await migrationDb.doc("privateUserProfiles/peer").get()).data()).toMatchObject({ email: "private@example.edu", lastName: "Student" });
    expect((await migrateProfile(migrationDb, "peer", true)).status).toBe("clean");
    await assertSucceeds(getDocs(query(collection(firestoreFor("alpha-student"), "users"), where("school", "==", "Alpha High"), where("district", "==", "Test District"))));
    await assertSucceeds(getDoc(doc(firestoreFor("peer"), "users", "peer")));
    await assertFails(getDoc(doc(firestoreFor("peer"), "privateUserProfiles", "peer")));
  });

  it("preserves conflicting records and resumes safely after interruption", async () => {
    await migrationDb.doc("users/conflict").set({ email: "public@example.edu", school: "Alpha" });
    await migrationDb.doc("privateUserProfiles/conflict").set({ email: "private@example.edu", bio: "unchanged" });
    expect((await migrateProfile(migrationDb, "conflict", true)).status).toBe("conflict");
    expect((await migrationDb.doc("users/conflict").get()).data()?.email).toBe("public@example.edu");
    expect((await migrationDb.doc("privateUserProfiles/conflict").get()).data()).toEqual({ email: "private@example.edu", bio: "unchanged" });
    await migrationDb.doc("users/aaa-first").set({ email: "first@example.edu", school: "Alpha" });
    await migrationDb.doc("users/zzz-last").set({ lastName: "Last", school: "Alpha" });
    await expect(migratePrivateProfiles(migrationDb, { apply: true, report: () => { throw new Error("interrupted"); } })).rejects.toThrow("interrupted");
    expect((await migrationDb.doc("users/aaa-first").get()).data()).toEqual({ school: "Alpha" });
    const counts = await migratePrivateProfiles(migrationDb, { apply: true });
    expect(counts.conflict).toBe(1);
    expect((await migrationDb.doc("users/zzz-last").get()).data()).toEqual({ school: "Alpha" });
  });

  it("scans beyond the first page without skipping records", async () => {
    const batch = migrationDb.batch();
    for (let index = 0; index < 101; index++) {
      batch.set(migrationDb.doc(`users/paged-${String(index).padStart(3, "0")}`), { lastName: "Student", school: "Alpha" });
    }
    await batch.commit();
    const counts = await migratePrivateProfiles(migrationDb, { apply: true });
    expect(counts.migrated).toBe(101);
    expect((await migratePrivateProfiles(migrationDb)).pending).toBe(0);
    expect((await migrationDb.doc("users/paged-100").get()).data()).toEqual({ school: "Alpha" });
  });

  it("limits interest signals to same-school recipients and accessible events", async () => {
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "users", "peer"), {
        school: "Alpha High", district: "Test District",
      });
    });
    const db = firestoreFor("alpha-student");
    const data = { fromUserId: "alpha-student", toUserId: "peer", eventId: "alpha-school-event", createdAt: serverTimestamp() };
    await assertSucceeds(setDoc(doc(db, "interests", "alpha-school-event_alpha-student_peer"), data));
    await assertFails(setDoc(doc(db, "interests", "beta-school-event_alpha-student_peer"), { ...data, eventId: "beta-school-event" }));
    await assertFails(setDoc(doc(db, "interests", "district-event_alpha-student_beta-student"), { ...data, toUserId: "beta-student", eventId: "district-event" }));
    await assertFails(setDoc(doc(db, "interests", "forged"), data));
    await assertFails(updateDoc(doc(firestoreFor("peer"), "interests", "alpha-school-event_alpha-student_peer"), { fromUserId: "peer" }));
  });
  it("denies an account without email or manual verification", async () => {
    const db = firestoreFor("alpha-student", { email_verified: false });
    await assertFails(getDoc(doc(db, "users", "alpha-student")));
  });

  it("accepts an audited manual-verification claim", async () => {
    const db = firestoreFor("alpha-student", {
      email_verified: false,
      linkup_verified: true,
    });
    await assertSucceeds(getDoc(doc(db, "users", "alpha-student")));
  });

  it("keeps legal surnames unavailable to Firestore clients", async () => {
    const ownerDb = firestoreFor("alpha-student");
    const peerDb = firestoreFor("beta-student");

    await assertFails(
      getDoc(doc(ownerDb, "privateUserProfiles", "alpha-student"))
    );
    await assertFails(
      getDoc(doc(peerDb, "privateUserProfiles", "alpha-student"))
    );
  });

  it("keeps admin and calendar moderation records server-only", async () => {
    const db = firestoreFor("alpha-student");

    await assertFails(getDoc(doc(db, "admins", "alpha-student")));
    await assertFails(
      getDoc(doc(db, "calendarImportRequests", "calendar-request"))
    );
    await assertFails(getDoc(doc(db, "calendarSources", "calendar-source")));
  });

  it("allows school and district events but denies other schools and districts", async () => {
    const db = firestoreFor("alpha-student");

    await assertSucceeds(getDoc(doc(db, "events", "alpha-school-event")));
    await assertSucceeds(getDoc(doc(db, "events", "district-event")));
    await assertFails(getDoc(doc(db, "events", "beta-school-event")));
    await assertFails(getDoc(doc(db, "events", "other-district-event")));
  });

  it("allows only the host to read an unpublished draft", async () => {
    const hostDb = firestoreFor("alpha-student");
    const peerDb = firestoreFor("beta-student");

    await assertSucceeds(getDoc(doc(hostDb, "events", "alpha-draft")));
    await assertFails(getDoc(doc(peerDb, "events", "alpha-draft")));
  });

  it("authorizes the host-only event query used by the drafts page", async () => {
    const hostDb = firestoreFor("alpha-student");
    const ownedEvents = query(
      collection(hostDb, "events"),
      where("createdBy", "==", "alpha-student")
    );

    const snapshot = await assertSucceeds(getDocs(ownedEvents));
    expect(snapshot.docs.map((item) => item.id)).toContain("alpha-draft");
  });

  it("keeps drafts out of the published school feed", async () => {
    const db = firestoreFor("alpha-student");
    const schoolFeed = query(
      collection(db, "events"),
      where("district", "==", "Test District"),
      where("school", "==", "Alpha High"),
      where("visibility", "==", "school"),
      where("status", "==", "published"),
      where("startTime", ">=", Timestamp.fromDate(new Date("2029-01-01"))),
      orderBy("startTime", "asc")
    );

    const snapshot = await assertSucceeds(getDocs(schoolFeed));
    expect(snapshot.docs.map((item) => item.id)).not.toContain("alpha-draft");
    expect(snapshot.docs.map((item) => item.id)).toContain("alpha-school-event");
  });

  it("authorizes the district feed query used by the app", async () => {
    const db = firestoreFor("alpha-student");
    const districtFeed = query(
      collection(db, "events"),
      where("district", "==", "Test District"),
      where("visibility", "==", "district"),
      where("status", "==", "published"),
      where("startTime", ">=", Timestamp.fromDate(new Date("2029-01-01"))),
      orderBy("startTime", "asc")
    );

    await assertSucceeds(getDocs(districtFeed));
  });

  it("allows verified hosts to create school or district events", async () => {
    const db = firestoreFor("alpha-student");

    await assertSucceeds(
      setDoc(doc(db, "events", "host-school-event"), hostEventData())
    );
    await assertSucceeds(
      setDoc(
        doc(db, "events", "host-district-event"),
        hostEventData({ visibility: "district" })
      )
    );
  });

  it("allows every event category exposed by the creation form", async () => {
    const db = firestoreFor("alpha-student");

    for (const category of EVENT_CATEGORIES) {
      await assertSucceeds(
        setDoc(
          doc(db, "events", `host-${category}-event`),
          hostEventData({ category })
        )
      );
    }
  });

  it("rejects unsupported or forged event visibility identity", async () => {
    const db = firestoreFor("alpha-student");

    await assertFails(
      setDoc(
        doc(db, "events", "host-public-event"),
        hostEventData({ visibility: "public" })
      )
    );
    await assertFails(
      setDoc(
        doc(db, "events", "host-wrong-school-event"),
        hostEventData({ visibility: "district", school: "Beta High" })
      )
    );
    await assertFails(
      setDoc(
        doc(db, "events", "host-wrong-district-event"),
        hostEventData({ visibility: "district", district: "Other District" })
      )
    );
  });

  it("rejects forged host moderation state and unexpected fields", async () => {
    const db = firestoreFor("alpha-student");

    await assertFails(
      setDoc(
        doc(db, "events", "host-forged-approval"),
        hostEventData({ moderationStatus: "approved" })
      )
    );
    await assertFails(
      setDoc(
        doc(db, "events", "host-forged-reviewer"),
        hostEventData({ reviewedBy: "alpha-student" })
      )
    );
    await assertFails(
      setDoc(
        doc(db, "events", "host-unexpected-field"),
        hostEventData({ adminApproved: true })
      )
    );
  });

  it("rejects malformed host event dates and categories", async () => {
    const db = firestoreFor("alpha-student");

    await assertFails(
      setDoc(
        doc(db, "events", "host-invalid-category"),
        hostEventData({ category: "announcement" })
      )
    );
    await assertFails(
      setDoc(
        doc(db, "events", "host-invalid-end"),
        hostEventData({
          endTime: Timestamp.fromDate(new Date("2030-01-10T15:00:00Z")),
        })
      )
    );
    await assertFails(
      setDoc(
        doc(db, "events", "host-invalid-deadline"),
        hostEventData({
          rsvpDeadline: Timestamp.fromDate(new Date("2030-01-10T17:00:00Z")),
        })
      )
    );
  });

  it("keeps event cover fields server-controlled", async () => {
    const db = firestoreFor("alpha-student");

    await assertFails(
      setDoc(
        doc(db, "events", "covered-event"),
        hostEventData({
          coverImageUrl:
            "https://res.cloudinary.com/linkup/image/upload/v1/linkup/event-covers/covered-event.webp",
          coverImagePublicId: "linkup/event-covers/covered-event",
        })
      )
    );
    await assertFails(
      updateDoc(doc(db, "events", "alpha-host-event"), {
        coverImageUrl:
          "https://res.cloudinary.com/linkup/image/upload/v1/linkup/event-covers/alpha-host-event.webp",
        coverImagePublicId: "linkup/event-covers/alpha-host-event",
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      setDoc(
        doc(db, "events", "no-cover-event"),
        hostEventData()
      )
    );
  });

  it("rejects client-forged event audit timestamps", async () => {
    const db = firestoreFor("alpha-student");
    const forgedTime = Timestamp.fromDate(new Date("2029-12-01T16:00:00Z"));

    await assertFails(
      setDoc(
        doc(db, "events", "host-forged-created-at"),
        hostEventData({ createdAt: forgedTime })
      )
    );
    await assertFails(
      setDoc(
        doc(db, "events", "host-forged-published-at"),
        hostEventData({ publishedAt: forgedTime })
      )
    );
  });

  it("lets hosts switch visibility without changing school identity", async () => {
    const db = firestoreFor("alpha-student");
    const eventRef = doc(db, "events", "host-visibility-event");

    await assertSucceeds(setDoc(eventRef, hostEventData()));
    await assertSucceeds(
      updateDoc(eventRef, {
        visibility: "district",
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(eventRef, {
        visibility: "district",
        updatedAt: Timestamp.fromDate(new Date("2029-12-01T16:00:00Z")),
      })
    );
    await assertSucceeds(
      updateDoc(eventRef, {
        visibility: "school",
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(updateDoc(eventRef, { visibility: "public" }));
    await assertFails(updateDoc(eventRef, { school: "Beta High" }));
    await assertFails(updateDoc(eventRef, { district: "Other District" }));
  });

  it("allows draft edits, publication and live edits without resetting the publication time", async () => {
    const db = firestoreFor("alpha-student");
    const ref = doc(db, "events", "draft-publication");
    await assertSucceeds(setDoc(ref, hostEventData({ status: "draft", publishedAt: null })));
    // Rules Unit Testing exposes compat types; the modular SDK unwraps them.
    await assertSucceeds(saveDraftEdits(db as unknown as Firestore, ref.id, { title: "Revised draft title" }));
    await assertSucceeds(updateDoc(ref, {
      status: "published", publishedAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
    const publishedAt = (await getDoc(ref)).data()?.publishedAt;
    await assertSucceeds(updateDoc(ref, { title: "Revised live title", updatedAt: serverTimestamp() }));
    expect((await getDoc(ref)).data()?.publishedAt).toEqual(publishedAt);
  });

  it.each(["published", "cancelled"])("rejects direct draft updates, merges and replacements over %s events", async (status) => {
    const db = firestoreFor("alpha-student");
    const ref = doc(db, "events", `protected-${status}`);
    await assertSucceeds(setDoc(ref, hostEventData()));
    if (status === "cancelled") {
      await assertSucceeds(updateDoc(ref, { status, updatedAt: serverTimestamp() }));
    }
    const before = (await getDoc(ref)).data()!;
    const patch = { title: "Stale draft title", status: "draft", publishedAt: null, updatedAt: serverTimestamp() };
    await assertFails(updateDoc(ref, patch));
    await assertFails(setDoc(ref, patch, { merge: true }));
    await assertFails(setDoc(ref, { ...before, ...patch }));
    expect((await getDoc(ref)).data()).toEqual(before);
  });

  it("preserves a published event when a second editor attempts a stale draft save", async () => {
    const db = firestoreFor("alpha-student");
    const ref = doc(db, "events", "two-editor-draft");
    await assertSucceeds(setDoc(ref, hostEventData({ status: "draft", publishedAt: null })));
    // Editor A loaded the draft, then editor B published it before A saved.
    await getDoc(ref);
    await assertSucceeds(updateDoc(ref, {
      status: "published", publishedAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
    const before = (await getDoc(ref)).data();
    await expect(saveDraftEdits(db as unknown as Firestore, ref.id, { title: "Stale editor A" }))
      .rejects.toThrow(DRAFT_CONFLICT_MESSAGE);
    expect((await getDoc(ref)).data()).toEqual(before);
  });

  it("does not grant another user permission to save someone else's draft", async () => {
    const hostDb = firestoreFor("alpha-student");
    await assertSucceeds(setDoc(doc(hostDb, "events", "private-draft-save"), hostEventData({ status: "draft", publishedAt: null })));
    await assertFails(saveDraftEdits(firestoreFor("beta-student") as unknown as Firestore, "private-draft-save", { title: "Intrusion" }));
    expect((await getDoc(doc(hostDb, "events", "private-draft-save"))).data()?.title).toBe("Robotics meetup");
  });

  it("keeps identity assignment server-only and school fields immutable", async () => {
    const db = firestoreFor("alpha-student");

    await assertFails(
      setDoc(doc(db, "users", "new-student"), {
        uid: "new-student",
        email: "new-student@students.example.org",
        district: "Test District",
        school: "Alpha High",
      })
    );

    await assertSucceeds(
      updateDoc(doc(db, "users", "alpha-student"), {
        displayName: "Updated Student",
      })
    );

    await assertFails(
      updateDoc(doc(db, "users", "alpha-student"), {
        school: "Beta High",
      })
    );
  });

  it("keeps attendance and preference writes behind the server transaction", async () => {
    const db = firestoreFor("alpha-student");

    await assertFails(
      setDoc(
        doc(db, "events", "alpha-school-event", "attendees", "alpha-student"),
        { uid: "alpha-student", school: "Alpha High" }
      )
    );
    await assertFails(
      setDoc(doc(db, "eventPreferences", "new-preference"), {
        userId: "alpha-student",
        eventId: "alpha-school-event",
        school: "Alpha High",
        attendanceStatus: "going",
        connectionGoal: "friends",
      })
    );
  });

  it("limits RSVP preference discovery to the viewer's school", async () => {
    const db = firestoreFor("alpha-student");

    await assertSucceeds(
      getDocs(
        query(
          collection(db, "eventPreferences"),
          where("eventId", "==", "alpha-school-event"),
          where("school", "==", "Alpha High")
        )
      )
    );
    await assertFails(
      getDoc(doc(db, "eventPreferences", "beta-student_beta-school-event"))
    );
  });

  it("lets users save events only inside their own profile", async () => {
    const alphaDb = firestoreFor("alpha-student");

    await assertSucceeds(
      setDoc(
        doc(alphaDb, "users", "alpha-student", "savedEvents", "alpha-school-event"),
        {
          uid: "alpha-student",
          eventId: "alpha-school-event",
          savedAt: Timestamp.now(),
        }
      )
    );
    await assertFails(
      setDoc(
        doc(alphaDb, "users", "beta-student", "savedEvents", "beta-school-event"),
        {
          uid: "alpha-student",
          eventId: "beta-school-event",
          savedAt: Timestamp.now(),
        }
      )
    );
  });
});
