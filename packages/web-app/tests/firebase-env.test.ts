import { describe, expect, it } from "vitest";
import { sanitizeFirebaseEnvValue } from "../src/lib/firebase";
import { authErrorMessage } from "../src/lib/authErrors";

describe("sanitizeFirebaseEnvValue", () => {
  it("returns trimmed raw values", () => {
    expect(
      sanitizeFirebaseEnvValue("  AIzaSyB1nO7duKInyQ0Ozwl57yPZ-nDxpF0G2js  ", "VITE_FIREBASE_API_KEY"),
    ).toBe("AIzaSyB1nO7duKInyQ0Ozwl57yPZ-nDxpF0G2js");
  });

  it("strips accidental KEY= prefix from pasted .env lines", () => {
    expect(
      sanitizeFirebaseEnvValue(
        "VITE_FIREBASE_API_KEY=AIzaSyB1nO7duKInyQ0Ozwl57yPZ-nDxpF0G2js",
        "VITE_FIREBASE_API_KEY",
      ),
    ).toBe("AIzaSyB1nO7duKInyQ0Ozwl57yPZ-nDxpF0G2js");

    expect(
      sanitizeFirebaseEnvValue(
        "VITE_FIREBASE_AUTH_DOMAIN=boxingmanager-9334e.firebaseapp.com",
        "VITE_FIREBASE_AUTH_DOMAIN",
      ),
    ).toBe("boxingmanager-9334e.firebaseapp.com");
  });

  it("returns undefined for empty input", () => {
    expect(sanitizeFirebaseEnvValue(undefined, "VITE_FIREBASE_API_KEY")).toBeUndefined();
    expect(sanitizeFirebaseEnvValue("   ", "VITE_FIREBASE_API_KEY")).toBeUndefined();
  });
});

describe("authErrorMessage", () => {
  it("maps invalid API key codes", () => {
    expect(
      authErrorMessage({ code: "auth/api-key-not-valid" }),
    ).toMatch(/API key/i);
    expect(
      authErrorMessage({
        code: "auth/api-key-not-valid.-please-pass-a-valid-api-key.",
      }),
    ).toMatch(/API key/i);
  });

  it("maps Google popup / domain errors", () => {
    expect(authErrorMessage({ code: "auth/popup-blocked" })).toMatch(/popups/i);
    expect(authErrorMessage({ code: "auth/unauthorized-domain" })).toMatch(/dominio/i);
  });
});
