// BROWSER_TEST=1 node tests/smoke.mjs with Playwright and Chromium installed.
import { strict as assert } from "node:assert";
export async function verifyLogin(origin, admin) {
  const { chromium } = await import(
    process.env.PLAYWRIGHT_MODULE || "playwright"
  );
  const browser = await chromium.launch();
  try {
    for (const [width, locale] of [
      [1440, "en-US"],
      [390, "zh-CN"],
    ]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        locale,
        hasTouch: width === 390,
      });
      const page = await context.newPage();
      await page.goto(origin);
      const username = page.locator('input[name="identifier"]');
      await username.waitFor();
      await page.reload();
      await username.fill(admin.username);
      await page.locator('input[name="password"]').fill(admin.password);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.locator('button[type="submit"]').click();
      await page.waitForURL((url) => !url.pathname.endsWith("/login"));
      await context.close();
    }
    console.log("PASS: direct desktop and mobile login after reload");
  } finally {
    await browser.close();
  }
}
