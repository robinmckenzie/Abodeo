import { expect, test, type Page } from "@playwright/test";

// The flows the dashboard refactors must keep (AD #26 Add Playwright Checks),
// for a signed-out visitor in each of the two ways a project opens. Each test
// starts with a new browser, so with nothing saved.

test("a project in the floating window", async ({ page }) => {
  await checkProjectLifecycle(page);
});

test("a project in place", async ({ page }) => {
  // E on the dashboard switches to in place and keeps the choice here.
  await page.addInitScript(() =>
    localStorage.setItem("abodeo-project-presentation", "in-place"),
  );
  await checkProjectLifecycle(page);
});

async function checkProjectLifecycle(page: Page) {
  const projects = page.getByRole("list", { name: "Projects" });
  const bar = (title: string) =>
    projects.getByRole("button", { name: new RegExp(`^${title}`) });
  const empty = page.getByText("No projects added yet.");

  await page.goto("/dashboard");
  // Shown only once the browser's projects have loaded after hydration, so
  // that no button is pressed before it works.
  await expect(empty).toBeVisible({ timeout: 30_000 });

  await page.getByRole("button", { name: "Add project" }).click();
  await page.getByLabel("Title", { exact: true }).fill("Paint the fence");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(bar("Paint the fence")).toBeVisible();

  await bar("Paint the fence").click();
  const title = page.getByLabel("Title", { exact: true });
  await expect(title).toHaveValue("Paint the fence");
  await title.fill("Paint the shed");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(bar("Paint the shed")).toBeVisible();
  await expect(bar("Paint the fence")).toHaveCount(0);

  await bar("Paint the shed").click();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
    "Paint the shed",
  );
  await page.getByRole("button", { name: "Delete project" }).click();
  await page
    .getByRole("dialog", { name: "Delete “Paint the shed”?" })
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(bar("Paint the shed")).toHaveCount(0);
  await expect(empty).toBeVisible();
}
