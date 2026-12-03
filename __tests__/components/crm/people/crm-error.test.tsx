import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { describe, expect, it, vi } from "vitest";
import { useFailureText, useToastApiError } from "@/components/crm/people/crm-error";
import { renderWithProviders } from "../../../utils/render";

const failure = vi.spyOn(toast, "error");

/** One button that toasts `err`, beside the text `useFailureText` gives it. */
function Probe({ err, fallback }: { err: unknown; fallback?: string }) {
  const toastApiError = useToastApiError();
  const errorText = useFailureText();
  return (
    <>
      <p data-testid="text">{errorText(err, fallback) ?? "(nothing)"}</p>
      <button type="button" onClick={() => toastApiError(err, fallback)}>
        Fail
      </button>
    </>
  );
}

async function fail(err: unknown, fallback?: string) {
  const { unmount } = renderWithProviders(<Probe err={err} fallback={fallback} />);
  await userEvent.click(screen.getByRole("button", { name: "Fail" }));
  const text = screen.getByTestId("text").textContent;
  unmount();
  return text;
}

describe("useToastApiError and useFailureText", () => {
  it("word every 403 the one way, never as the DM wrote it", async () => {
    const text = await fail({
      status: 403,
      detail: "You do not have permission to perform this action.",
    });
    expect(text).toBe("You don’t have permission to do that");
    expect(failure).toHaveBeenCalledWith("You don’t have permission to do that");
  });

  it("say there is no connection, and count the deals that block a delete", async () => {
    await fail({ status: "FETCH_ERROR", error: "TypeError: Failed to fetch" });
    expect(failure).toHaveBeenLastCalledWith("No connection to the server.");
    await fail({ status: 409, detail: "", data: { protected_by: { deals: 2 } } });
    expect(failure).toHaveBeenLastCalledWith("2 deals still reference this record.");
  });

  it("keep the DM's words, else the caller's fallback, else the generic one", async () => {
    await fail({ status: 400, detail: "Name: This can’t be empty." });
    expect(failure).toHaveBeenLastCalledWith("Name: This can’t be empty.");
    await fail({ status: 400, detail: "" }, "Couldn’t move the deal");
    expect(failure).toHaveBeenLastCalledWith("Couldn’t move the deal");
    await fail({ status: 400, detail: "" });
    expect(failure).toHaveBeenLastCalledWith("Something went wrong");
  });

  it("say the platform couldn’t do it and nothing changed, for any 5xx (err-08)", async () => {
    await fail({ status: "PARSING_ERROR", originalStatus: 502, detail: "" }, "Couldn’t mark it");
    expect(failure).toHaveBeenLastCalledWith(
      "The platform couldn’t do that, so nothing changed. Try again.",
    );
  });

  it("stay quiet on a sample write, which the upgrade dialog answers (FR-100)", async () => {
    expect(await fail({ status: "SAMPLE", detail: "" })).toBe("(nothing)");
    expect(failure).not.toHaveBeenCalled();
  });
});
