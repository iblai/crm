import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PersonDialog } from "@/components/crm/people/person-dialog";
import type { Person } from "@/lib/crm/types";
import { CRM, renderWithProviders, router, type Reply } from "../../../utils/render";

const success = vi.spyOn(toast, "success");
const failure = vi.spyOn(toast, "error");
const openChange = vi.fn<(open: boolean) => void>();
const created = vi.fn<(person: Person) => void>();

/** The JSON each write sent, in order; the render helper's `fetch` still answers. */
const sent: unknown[] = [];
const answer = globalThis.fetch;
vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init);
  if (request.method === "POST") sent.push(await request.clone().json());
  return answer(request);
});

const ADA = { id: "p-9", name: "Ada Lovelace" } as Person;
const CREATE = `POST ${CRM}/persons/`;
/** New person's lookup of the typed email, answered with these people. */
const twins = (email: string, results: Person[] = []): Record<string, Reply> => ({
  [`GET ${CRM}/persons/?active=true&search=${encodeURIComponent(email)}&page_size=5`]: {
    body: { count: results.length, next_page: null, previous_page: null, results },
  },
});

const show = (
  props: Partial<Parameters<typeof PersonDialog>[0]> = {},
  replies: Record<string, Reply> = {},
) =>
  renderWithProviders(<PersonDialog open onOpenChange={openChange} {...props} />, {
    path: "/platform/acme/people",
    params: { tenantKey: "acme" },
    replies,
  });

const field = (name: string) => screen.getByRole("textbox", { name }) as HTMLInputElement;
const create = () => screen.getByRole("button", { name: "Create person" });

beforeEach(() => {
  sent.length = 0;
  localStorage.setItem(
    "userData",
    JSON.stringify({ user_nicename: "ann", user_id: 7, user_fullname: "Ann Lee" }),
  );
});

describe("PersonDialog", () => {
  it("opens on a fresh form: the name focused, Lead, and the user as owner", async () => {
    show();
    expect(screen.getByRole("dialog", { name: "New person" })).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(field("Name *")));
    expect(screen.getByRole("combobox", { name: "Lifecycle stage" }).textContent).toContain("Lead");
    expect(screen.getByRole("combobox", { name: "Owner" }).textContent).toBe("Ann Lee (me)");
    expect(screen.getByRole("button", { name: "No organization" })).toBeDefined();
    // The platform's limits, held in the fields.
    expect(field("Name *").maxLength).toBe(255);
    expect(field("Email").maxLength).toBe(254);
    expect(field("Email").type).toBe("email");
    expect(field("Job title").maxLength).toBe(255);
  });

  it("keeps Create disabled, and sends nothing, while the name is blank", async () => {
    const user = userEvent.setup();
    show();
    expect(create().hasAttribute("disabled")).toBe(true);
    await user.type(field("Name *"), "   {Enter}");
    expect(create().hasAttribute("disabled")).toBe(true);
    expect(sent).toEqual([]);
  });

  it("refuses a malformed email in the CRM's words, sending nothing until it is fixed (ppl-27)", async () => {
    const user = userEvent.setup();
    show({}, { [CREATE]: { status: 201, body: ADA }, ...twins("ada@example.com") });
    await user.type(field("Name *"), "Ada Lovelace");
    await user.type(field("Email"), "ada@");
    await user.click(create());
    expect(screen.getByText("Enter an email like ada@example.com.")).toBeDefined();
    expect(field("Email").getAttribute("aria-invalid")).toBe("true");
    expect(sent).toEqual([]);
    await user.type(field("Email"), "example.com");
    expect(screen.queryByText("Enter an email like ada@example.com.")).toBeNull();
    await user.click(create());
    await waitFor(() => expect(sent).toHaveLength(1));
  });

  it("notes an active person who already has the typed email, linking to them, and still creates (ppl-28)", async () => {
    const user = userEvent.setup();
    const ann = { ...ADA, id: "p-2", name: "Ann Lovelace", primary_email: "ada@example.com" };
    show({}, { [CREATE]: { status: 201, body: ADA }, ...twins("ada@example.com", [ann]) });
    await user.type(field("Name *"), "Ada Lovelace");
    await user.type(field("Email"), "Ada@Example.com");
    const link = await screen.findByRole("link", { name: "Ann Lovelace" });
    expect(link.getAttribute("href")).toBe("/platform/acme/people/p-2");
    expect(link.parentElement?.textContent).toBe("Ann Lovelace already has this email.");
    await user.click(create());
    await waitFor(() => expect(sent).toHaveLength(1));
  });

  it("creates the person once, trimmed, and opens the new record", async () => {
    const user = userEvent.setup();
    show({}, { [CREATE]: { status: 201, body: ADA }, ...twins("ada@example.com") });
    await user.type(field("Name *"), "  Ada Lovelace ");
    await user.type(field("Email"), " ada@example.com ");
    await user.type(field("Job title"), " Analyst ");
    await user.dblClick(create());
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/platform/acme/people/p-9"));
    expect(sent).toEqual([
      {
        name: "Ada Lovelace",
        primary_email: "ada@example.com",
        job_title: "Analyst",
        organization: null,
        lifecycle_stage: "lead",
        owner: 7,
      },
    ]);
    expect(success).toHaveBeenCalledWith("Ada Lovelace added");
    expect(openChange).toHaveBeenCalledWith(false);
  });

  it("sends one create for two submits in the same tick, before any re-render", async () => {
    const user = userEvent.setup();
    show({}, { [CREATE]: { status: 201, body: ADA } });
    await user.type(field("Name *"), "Ada Lovelace");
    const form = create().closest("form") as HTMLFormElement;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    expect(sent).toHaveLength(1);
  });

  it("from an organization, files the person there and stays on the page", async () => {
    const user = userEvent.setup();
    show(
      { defaultOrganization: "o-1", navigateOnCreate: false, onCreated: created },
      {
        [`GET ${CRM}/organizations/o-1/`]: { body: { id: "o-1", name: "Acme" } },
        [CREATE]: { status: 201, body: ADA },
      },
    );
    expect(await screen.findByRole("button", { name: "Acme" })).toBeDefined();
    await user.type(field("Name *"), "Ada Lovelace");
    await user.click(screen.getByRole("combobox", { name: "Lifecycle stage" }));
    await user.click(await screen.findByRole("option", { name: "Customer" }));
    await user.click(create());
    await waitFor(() => expect(created).toHaveBeenCalledWith(ADA));
    expect(sent).toEqual([
      { name: "Ada Lovelace", organization: "o-1", lifecycle_stage: "customer", owner: 7 },
    ]);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("keeps the form when the platform refuses, saying why", async () => {
    const user = userEvent.setup();
    show({}, { [CREATE]: { status: 403, body: { detail: "No." } } });
    await user.type(field("Name *"), "Ada Lovelace{Enter}");
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("You don’t have permission to do that"),
    );
    expect(field("Name *").value).toBe("Ada Lovelace");
    expect(openChange).not.toHaveBeenCalled();
  });

  it("starts fresh each time it opens", async () => {
    const user = userEvent.setup();
    const { rerender } = show();
    await user.type(field("Name *"), "Draft");
    rerender(<PersonDialog open={false} onOpenChange={openChange} />);
    rerender(<PersonDialog open onOpenChange={openChange} />);
    await waitFor(() => expect(field("Name *").value).toBe(""));
  });
});
