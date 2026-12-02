import { screen } from "@testing-library/react";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { describe, expect, it, test } from "vitest";
import { useGetPersonQuery } from "@/lib/crm/api";
import { CRM, renderWithProviders, router } from "./render";

function Probe() {
  const t = useTranslations("common");
  const params = useParams<{ tenantKey: string }>();
  const { data } = useGetPersonQuery("7");
  useRouter().push("/elsewhere");
  return (
    <p>
      {t("cancel")} · {usePathname()} · {params.tenantKey} · {useSearchParams().get("tab")} ·{" "}
      {data?.name ?? "…"}
    </p>
  );
}

describe("renderWithProviders", () => {
  it("renders through the catalog, the stubbed navigation and a fresh store", async () => {
    const { store } = renderWithProviders(<Probe />, {
      path: "/platform/acme/people/7",
      params: { tenantKey: "acme" },
      search: "tab=history",
      replies: { [`GET ${CRM}/persons/7/`]: { body: { id: 7, name: "E2E Ada" } } },
    });
    expect(
      await screen.findByText("Cancel · /platform/acme/people/7 · acme · history · E2E Ada"),
    ).toBeTruthy();
    expect(window.location.pathname).toBe("/platform/acme/people/7");
    expect(router.push).toHaveBeenCalledWith("/elsewhere");
    expect(store.getState().crmApi).toBeDefined();
  });
});

// A request with no reply fails the test that made it, from the helper's afterEach.
test.fails("fails a test whose request got no reply", async () => {
  await expect(fetch(`${CRM}/persons/`)).rejects.toThrow("No reply given");
});

test("holds a request open with a pending reply", async () => {
  renderWithProviders(<p>page</p>, { replies: { [`GET ${CRM}/persons/`]: { pending: true } } });
  const answer = await Promise.race([
    fetch(`${CRM}/persons/`).then(() => "answered"),
    new Promise((resolve) => setTimeout(resolve, 50, "pending")),
  ]);
  expect(answer).toBe("pending");
});
