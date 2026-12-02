import type { NextRequest } from "next/server";
import { applyCsp } from "@iblai/iblai-js/security/next";

/**
 * The per-request, nonce-based Content-Security-Policy (FR-126).
 *
 * `next dev` runs report-only so React Refresh / eval() and the error overlay
 * work (the SDK auto-allows dev eval in report-only mode). NODE_ENV is inlined
 * per build command, so production builds pass `undefined` and the SDK's own
 * resolution stays authoritative: enforce by default, overridable at runtime
 * with CSP_MODE=report-only (validated by the SDK — unknown values fall safe to
 * report-only).
 */
export function proxy(request: NextRequest) {
  return applyCsp(request, {
    mode: process.env.NODE_ENV === "development" ? "report-only" : undefined,
    // Nothing embeds the CRM; a same-site page must not frame it either.
    frameAncestors: "none",
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
