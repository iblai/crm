import { describe, expect, it } from "vitest";

import { MANAGE_CRM_FLAG, canManageCrm, canWriteCrm, decideEntry } from "../lib/crm/permissions";

describe("canManageCrm", () => {
  const granted = { "/platforms/acme/": { [MANAGE_CRM_FLAG]: true, can_manage_users: false } };
  const member = { isAdmin: false, adminMode: false };

  it("opens Settings to a CRM Manager who is not an org admin", () => {
    expect(canManageCrm(granted, "acme", member)).toBe(true);
  });

  it("stays closed without the flag or on another platform", () => {
    expect(
      canManageCrm({ "/platforms/acme/": { can_view_crm_pipelines: true } }, "acme", member),
    ).toBe(false);
    expect(canManageCrm(granted, "other", member)).toBe(false);
  });

  it("follows the switch for an org admin, who holds every flag", () => {
    expect(canManageCrm(granted, "acme", { isAdmin: true, adminMode: false })).toBe(false);
    expect(canManageCrm({}, "acme", { isAdmin: true, adminMode: true })).toBe(true);
  });
});

describe("canWriteCrm (FR-004)", () => {
  // The DM's flags for a CRM User and a CRM Viewer on acme.
  const user = {
    "/platforms/acme/": {
      can_view_crm_persons: true,
      can_write_crm_persons: true,
      can_write_crm_deals: true,
      can_crm_invite: false,
    },
  };
  const viewer = { "/platforms/acme/": { can_view_crm_persons: true, can_view_crm_deals: true } };

  it("follows the platform's write flag for each object and the invite flag", () => {
    expect(canWriteCrm(user, "acme", "persons", false)).toBe(true);
    expect(canWriteCrm(user, "acme", "deals", false)).toBe(true);
    expect(canWriteCrm(user, "acme", "tags", false)).toBe(false);
    expect(canWriteCrm(user, "acme", "invite", false)).toBe(false);
    expect(
      canWriteCrm({ "/platforms/acme/": { can_crm_invite: true } }, "acme", "invite", false),
    ).toBe(true);
  });

  it("gives a Viewer nothing to write, and reads only the platform in the URL", () => {
    for (const what of [
      "persons",
      "organizations",
      "deals",
      "activities",
      "tags",
      "invite",
    ] as const) {
      expect(canWriteCrm(viewer, "acme", what, false)).toBe(false);
    }
    expect(canWriteCrm(user, "globex", "persons", false)).toBe(false);
  });

  it("lets an admin write without reading a flag", () => {
    expect(canWriteCrm({}, "acme", "invite", true)).toBe(true);
  });
});

describe("decideEntry", () => {
  const member = { key: "acme", is_admin: false };
  const admin = { key: "globex", is_admin: true };
  const noView = { "/platforms/acme/": { can_write_crm_persons: true, can_crm_invite: true } };
  const view = { "/platforms/acme/": { can_view_crm_deals: true } };

  it("enters while unknown: no organizations stored, or no flags for this platform", () => {
    expect(decideEntry([], noView, "acme")).toBe("enter");
    expect(decideEntry([member], {}, "acme")).toBe("enter");
  });

  it("enters an organization the user administers, or whose data a view flag shows", () => {
    expect(decideEntry([{ key: "acme", is_admin: true }], { "/platforms/acme/": {} }, "acme")).toBe(
      "enter",
    );
    expect(decideEntry([member], view, "acme")).toBe("enter");
  });

  it("write and invite flags alone do not show data", () => {
    expect(decideEntry([member], noView, "acme")).not.toBe("enter");
  });

  it("switches back to the organization the user came from, even one they do not administer", () => {
    expect(decideEntry([member, { key: "initech" }], noView, "acme", "initech")).toEqual({
      switchTo: "initech",
    });
  });

  it("falls back to an organization they administer when the previous one is this one or unknown", () => {
    expect(decideEntry([member, admin], noView, "acme", "acme")).toEqual({ switchTo: "globex" });
    expect(decideEntry([member, admin], noView, "acme", "stale")).toEqual({ switchTo: "globex" });
    expect(decideEntry([member, admin], noView, "acme")).toEqual({ switchTo: "globex" });
  });

  it("sends everyone on the community organization to its sample data", () => {
    const onMain = { "/platforms/main/": { can_write_crm_persons: true } };
    expect(decideEntry([{ key: "main" }], onMain, "main", null, "main")).toBe("sample");
    expect(decideEntry([{ key: "main" }], {}, "main", null, "main")).toBe("sample");
    expect(decideEntry([], {}, "main", null, "main")).toBe("sample");
    expect(decideEntry([{ key: "main", is_admin: true }], {}, "main", null, "main")).toBe("sample");
    const viewer = { "/platforms/main/": { can_view_crm_persons: true } };
    expect(decideEntry([{ key: "main" }], viewer, "main", null, "main")).toBe("sample");
    expect(decideEntry([{ key: "main" }, admin], {}, "main", "globex", "main")).toBe("sample");
    expect(decideEntry([member], noView, "acme", null, "main")).toBe("register");
  });

  it("with the sample off, sends a user from the community organization to their own or to registration", () => {
    const only = [{ key: "main" }];
    expect(decideEntry(only, {}, "main", null, "main", false)).toBe("register");
    expect(decideEntry([{ key: "main" }, member], {}, "main", null, "main", false)).toEqual({
      switchTo: "acme",
    });
    expect(
      decideEntry([{ key: "main" }, member, admin], {}, "main", "globex", "main", false),
    ).toEqual({ switchTo: "globex" });
    expect(decideEntry([{ key: "main", is_admin: true }], {}, "main", null, "main", false)).toBe(
      "sample",
    );
    expect(decideEntry([], {}, "main", null, "main", false)).toBe("sample");
  });

  it("sends a user with nowhere to go to registration", () => {
    expect(decideEntry([member], noView, "acme")).toBe("register");
    expect(decideEntry([member], noView, "acme", null)).toBe("register");
  });
});

describe("decideEntry for the seeded CRM roles (FR-015, FR-085)", () => {
  const objects = ["persons", "organizations", "pipelines", "deals", "activities", "tags"];
  const views = objects.map((o) => `can_view_crm_${o}`);
  const writes = objects.filter((o) => o !== "pipelines").map((o) => `can_write_crm_${o}`);
  const holding = (flags: string[], on = true) => ({
    "/platforms/acme/": Object.fromEntries(flags.map((flag) => [flag, on])),
  });
  const member = { key: "acme", is_admin: false };

  it("lets a Viewer, a User, a Manager and an Inviter in", () => {
    const user = [...views, ...writes];
    const roles = {
      viewer: views,
      user,
      manager: [...user, "can_write_crm_pipelines", "can_crm_invite"],
      inviter: ["can_view_crm_persons", "can_crm_invite"],
    };
    for (const flags of Object.values(roles))
      expect(decideEntry([member], holding(flags), "acme")).toBe("enter");
  });

  it("keeps out invite or write flags alone, and view flags that are off", () => {
    expect(decideEntry([member], holding(["can_crm_invite"]), "acme")).toBe("register");
    expect(decideEntry([member], holding(writes), "acme")).toBe("register");
    expect(decideEntry([member], holding(views, false), "acme")).toBe("register");
  });
});
