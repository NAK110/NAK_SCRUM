// * The seed script creates these people, and the sign-in page offers them when test sign-in is on.
export const devUsers = [
  { email: "admin@nak.test", name: "Ada Admin", role: "Administrator" },
  { email: "olga@nak.test", name: "Olga Owner", role: "Product Owner" },
  { email: "sam@nak.test", name: "Sam Master", role: "Scrum Master" },
  { email: "dev@nak.test", name: "Dev Member", role: "Team Member" },
] as const;
