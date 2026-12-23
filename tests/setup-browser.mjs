// BROWSER_TEST=1 node tests/smoke.mjs with Playwright and Chromium installed.
import { strict as assert } from "node:assert";
export async function createAdmin(link, admin) {
  const { chromium } = await import(
    process.env.PLAYWRIGHT_MODULE || "playwright"
  );
  const browser = await chromium.launch();
  try {
    const { origin, hash } = new URL(link);
    const code = hash.slice("#setup=".length);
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
      const requests = [];
      page.on("request", (req) => requests.push(req.url()));
      await page.goto(origin);
      assert.ok(await page.locator("#code").isVisible());
      await page.goto(origin + "/#setup=invalid");
      assert.ok(await page.locator("#code").isVisible());
      await page.goto(link);
      await page.locator("#code").waitFor({ state: "hidden", timeout: 4000 });
      assert.ok(page.url() === origin + "/");
      await page.reload();
      assert.ok(page.url() === origin + "/");
      assert.ok(await page.locator("#code").isHidden());
      assert.ok(await page.locator("#code").isDisabled());
      const other = await context.newPage();
      await other.goto(origin);
      assert.ok(await other.locator("#code").isVisible());
      await other.close();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.locator("#lang").click();
      assert.ok(!(await page.locator("#code").isVisible()));
      await page.locator("#lang").click();
      if (width === 1440) {
        await page.goto(origin + "/#setup=" + "0".repeat(32));
        await page.waitForFunction(() => !location.hash);
      } else {
        await context.close();
        // Also exercise a fresh navigation, not only hash changes on the same page.
        break;
      }
      await fill(page, admin);
      await page.locator("#submit").click();
      await page.locator("#code").waitFor({ state: "visible", timeout: 4000 });
      assert.ok(await page.locator("#notice.error").isVisible());
      await page.reload();
      assert.ok(await page.locator("#code").isVisible());
      assert.ok(requests.every((url) => !url.includes(code)));
      await context.close();
    }
    const page = await browser.newPage({
      viewport: { width: 390, height: 900 },
      locale: "zh-CN",
      hasTouch: true,
    });
    const urls = [];
    page.on("request", (req) => urls.push(req.url()));
    await page.goto(link);
    await page.reload();
    await page.reload();
    assert.ok(page.url() === origin + "/");
    assert.ok(!(await page.locator("#code").isVisible()));
    await fill(page, admin);
    await page.locator("#confirm").fill("wrong-password");
    await page.locator("#submit").tap();
    assert.ok(await page.locator("#notice.error").isVisible());
    await page.locator("#confirm").fill(admin.password);
    await page.locator("#submit").tap();
    await page
      .locator("form[hidden]")
      .waitFor({ state: "attached", timeout: 5000 });
    assert.ok(await page.evaluate(() => history.state === null));
    assert.ok(urls.every((url) => !url.includes(code)));
    console.log(
      "PASS: browser reload, tab isolation, fragment cleanup, invalid link fallback, password retry and mobile submission",
    );
  } finally {
    await browser.close();
  }
}
async function fill(page, { username, email, password }) {
  await page.locator("#username").fill(username);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("#confirm").fill(password);
}
