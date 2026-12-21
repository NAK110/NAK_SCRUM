import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config";

const env = {
  NODE_ENV: "development",
  DATABASE_URL: "postgresql://nak:nak@localhost:5432/nak_scrum",
  BETTER_AUTH_URL: "http://localhost:5173",
  GOOGLE_CLIENT_ID: "client-id",
  GOOGLE_CLIENT_SECRET: "client-secret",
  FIRST_ADMIN_EMAIL: "first.admin@nak.test",
};

const examplePlaceholder = "replace-with-at-least-32-random-characters";

describe("the auth secret", () => {
  it("is accepted when it is a real value of 32 characters or more", () => {
    expect(loadConfig({ ...env, BETTER_AUTH_SECRET: "x".repeat(32) }).authSecret).toBe("x".repeat(32));
  });

  it("is refused when it is shorter than 32 characters", () => {
    expect(() => loadConfig({ ...env, BETTER_AUTH_SECRET: "x".repeat(31) })).toThrow();
  });

  it("is refused when it is the placeholder copied from .env.example", () => {
    expect(() => loadConfig({ ...env, BETTER_AUTH_SECRET: examplePlaceholder })).toThrow(
      /placeholder from \.env\.example/,
    );
  });
});
