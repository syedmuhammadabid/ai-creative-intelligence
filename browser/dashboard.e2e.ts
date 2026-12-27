import { test, expect } from "@playwright/test";
test("explore historical performance and export filtered rows", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator("tbody tr")).toHaveCount(10);
  await expect(page.locator("#mode")).toHaveText("Mock AI");
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: info.outputPath("overview.png") });
  await page.locator('[data-id="CR-005"]').first().click();
  await expect(page.getByRole("dialog")).toContainText("Scaling opportunity");
  await page.keyboard.press("Escape");
  await page.locator("#measure").selectOption("cpa");
  await page.locator("#platform").selectOption("meta");
  await expect(page.locator("tbody tr")).toHaveCount(5);
  await expect(page.locator(".cards")).toContainText("$4,315");
  await page.locator('[data-sort="cpa"]').click();
  await expect(page.locator("tbody tr").last()).toContainText("CR-008");
  await page.locator(".legend .winning").click();
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await page.locator("#search").fill("Polo");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  const download = page.waitForEvent("download");
  await page.locator("#export").click();
  expect((await download).suggestedFilename()).toBe("adscope-meta.csv");
  await page.locator("#overview .primary").click();
  await expect(page.locator(".evidence")).toHaveCount(5);
  expect(errors).toEqual([]);
});
test("generate recommendations and concepts", async ({ page }, info) => {
  await page.goto("/");
  await page.locator('nav a[href="#insights"]').click();
  await expect(page.locator(".evidence")).toHaveCount(10);
  await page.locator('[name="targetRoas"]').fill("6");
  await page.getByText("Analyze performance").click();
  await expect(page.locator("#insights .average").first()).toBeVisible();
  await page.screenshot({ path: info.outputPath("analysis.png") });
  await page.locator('nav a[href="#studio"]').click();
  await page.getByText("Generate concepts").click();
  await expect(page.locator("#studio [data-copy]")).toHaveCount(2);
  await expect(page.locator("#studio")).toContainText(
    "performance not yet validated",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('nav a[href="#overview"]').click();
  await page.screenshot({ path: info.outputPath("mobile.png") });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});

test("reject malformed analysis before rendering it", async ({ page }) => {
  await page.route("**/api/ai/analyze", (route) =>
    route.fulfill({
      json: { success: true, data: { summary: "Unverified output" } },
    }),
  );
  await page.goto("/#insights");
  await expect(page.getByRole("alert")).toContainText(
    "Unexpected response format",
  );
  await expect(page.locator("#insights")).not.toContainText(
    "Unverified output",
  );
});
