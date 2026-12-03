import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorWordsInstaller } from "@/components/crm/error-words-installer";
import { OrganizationDialog } from "@/components/crm/organizations/organization-dialog";
import type { Organization } from "@/lib/crm/types";
import { CRM, renderWithProviders, router, type Reply } from "../../../utils/render";

const success = vi.spyOn(toast, "success");
const failure = vi.spyOn(toast, "error");
const openChange = vi.fn<(open: boolean) => void>();
const created = vi.fn<(organization: Organization) => void>();

/** The JSON each write sent, in order; the render helper's `fetch` still answers. */
const sent: unknown[] = [];
const answer = globalThis.fetch;
vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init);
  if (request.method === "POST") sent.push(await request.clone().json());
  return answer(request);
});

const ACME = { id: "o-9", name: "Acme" } as Organization;
const CREATE = `POST ${CRM}/organizations/`;

const show = (
  props: Partial<Parameters<typeof OrganizationDialog>[0]> = {},
  replies: Record<string, Reply> = {},
) =>
  renderWithProviders(
    <>
      {/* The app installs the user's words for the platform's field errors. */}
      <ErrorWordsInstaller />
      <OrganizationDialog open onOpenChange={openChange} {...props} />
    </>,
    { path: "/platform/acme/organizations", params: { tenantKey: "acme" }, replies },
  );

const field = (name: string) => screen.getByRole("textbox", { name }) as HTMLInputElement;
const create = () => screen.getByRole("button", { name: "Create organization" });

beforeEach(() => {
  sent.length = 0;
  localStorage.setItem(
    "userData",
    JSON.stringify({ user_nicename: "ann", user_id: 7, user_fullname: "Ann Lee" }),
  );
});

describe("OrganizationDialog", () => {
  it("opens on a fresh form: the name focused, and the user as owner", async () => {
    show();
    expect(screen.getByRole("dialog", { name: "New organization" })).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(field("Name *")));
    expect(field("Name *").maxLength).toBe(255);
    for (const name of ["Street", "City", "State / region", "Postal code", "Country"])
      expect(field(name).value).toBe("");
    expect(screen.getByRole("combobox", { name: "Owner" }).textContent).toBe("Ann Lee (me)");
  });

  it("keeps Create disabled, and sends nothing, while the name is blank", async () => {
    const user = userEvent.setup();
    show();
    await user.type(field("City"), "Oslo");
    await user.type(field("Name *"), "  {Enter}");
    expect(create().hasAttribute("disabled")).toBe(true);
    expect(sent).toEqual([]);
  });

  it("sends one create for two submits in the same tick, before any re-render", async () => {
    const user = userEvent.setup();
    show({}, { [CREATE]: { status: 201, body: ACME } });
    await user.type(field("Name *"), "Acme");
    const form = create().closest("form") as HTMLFormElement;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    expect(sent).toHaveLength(1);
  });

  it("creates the organization once, keeping only the address parts given, and opens it", async () => {
    const user = userEvent.setup();
    show({}, { [CREATE]: { status: 201, body: ACME } });
    await user.type(field("Name *"), " Acme ");
    await user.type(field("City"), " Oslo ");
    await user.type(field("Country"), "Norway");
    await user.type(field("Street"), "   ");
    await user.dblClick(create());
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith("/platform/acme/organizations/o-9"),
    );
    expect(sent).toEqual([
      { name: "Acme", address: { city: "Oslo", country: "Norway" }, owner: 7 },
    ]);
    expect(success).toHaveBeenCalledWith("Acme added");
    expect(openChange).toHaveBeenCalledWith(false);
  });

  it("sends no address at all when none is given, and can stay where it was opened", async () => {
    const user = userEvent.setup();
    show(
      { navigateOnCreate: false, onCreated: created },
      { [CREATE]: { status: 201, body: ACME } },
    );
    await user.type(field("Name *"), "Acme{Enter}");
    await waitFor(() => expect(created).toHaveBeenCalledWith(ACME));
    expect(sent).toEqual([{ name: "Acme", owner: 7 }]);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("says a name already on the platform is in use, keeping the form", async () => {
    const user = userEvent.setup();
    show(
      {},
      {
        [CREATE]: {
          status: 400,
          body: { name: ["organization with this name already exists on this platform."] },
        },
      },
    );
    await user.type(field("Name *"), "Acme{Enter}");
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith("Name: Already in use on this platform."),
    );
    expect(field("Name *").value).toBe("Acme");
    expect(openChange).not.toHaveBeenCalled();
  });
});
