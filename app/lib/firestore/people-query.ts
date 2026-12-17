import { query, where, type CollectionReference } from "firebase/firestore";

/** Match the /users peer-read rule; neither name is a unique boundary alone. */
export function schoolmateQuery(users: CollectionReference, school: unknown, district: unknown) {
  if (typeof school !== "string" || !school.trim() ||
      typeof district !== "string" || !district.trim()) {
    throw new Error("Your profile needs a school and district before you can browse people.");
  }
  return query(users, where("school", "==", school), where("district", "==", district));
}
