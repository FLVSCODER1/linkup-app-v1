import { deleteApp, initializeApp } from "firebase/app";
import { collection, getFirestore, query, queryEqual, where } from "firebase/firestore";
import { afterAll, expect, it } from "vitest";
import { schoolmateQuery } from "./people-query";

// Construct SDK queries only: do not connect to a live database.
const app = initializeApp({ projectId: "demo-linkup" }, "people-query-test");
const users = collection(getFirestore(app), "users");
afterAll(() => deleteApp(app));

it("constrains peer reads to the exact stored school and district", () => {
  expect(queryEqual(
    schoolmateQuery(users, "Alpha High", "Test District"),
    query(users, where("school", "==", "Alpha High"), where("district", "==", "Test District"))
  )).toBe(true);
});

it.each([[null, "Test District"], ["Alpha High", " "], ["", null], [7, "District"]])(
  "does not construct a broader query if the assignment is incomplete (%s, %s)",
  (school, district) => {
    expect(() => schoolmateQuery(users, school, district)).toThrow("school and district");
  }
);
