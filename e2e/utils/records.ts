import type { Page } from "@playwright/test";
import type { Shell } from "../page-objects/shell.page";
import { dealTitle, organizationName, personName } from "../fixtures/test-data";
import type { Dialogs } from "../page-objects/dialogs.page";
import type { ListKind, ListPage } from "../page-objects/list.page";

/**
 * One person, organization and deal of the run's own, made through the app as a user does
 * (E2E-named: the end-of-run sweep deletes them); returns their record pages' paths.
 */
export async function makeRecords(
  page: Page,
  lists: (kind: ListKind) => ListPage,
  dialogs: Dialogs,
): Promise<{ person: string; organization: string; deal: string }> {
  const name = personName();
  const people = lists("people");
  await people.goto();
  await people.newButton.click();
  await dialogs.createPerson({ name });
  await page.waitForURL(/\/people\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  const person = new URL(page.url()).pathname;
  const organizations = lists("organizations");
  await organizations.goto();
  await organizations.newButton.click();
  await dialogs.createOrganization({ name: organizationName() });
  await page.waitForURL(/\/organizations\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  const organization = new URL(page.url()).pathname;
  const deals = lists("deals");
  await deals.goto();
  await deals.newButton.click();
  await dialogs.createDeal({ title: dealTitle(), person: name });
  await page.waitForURL(/\/deals\/\d+$/, { timeout: 30_000 });
  return { person, organization, deal: new URL(page.url()).pathname };
}

/** The CRM API's base and the signed-in session's header, read off a request the app sends. */
export async function crmSession(page: Page, shell: Shell) {
  const sent = page.waitForRequest(
    (r) => /\/api\/crm\//.test(r.url()) && !!r.headers().authorization,
  );
  await shell.goto("/people");
  const request = await sent;
  return {
    api: request.url().replace(/(\/api\/crm)\/.*$/, "$1"),
    headers: { Authorization: request.headers().authorization },
  };
}
