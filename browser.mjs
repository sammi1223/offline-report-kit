import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const work = { id: "1", name: "Review", state: { group: "started" }, target_date: null };
const trace = { id: "1", release: "1", name: "embed", latency: 2, totalCost: 0.1 };
const message = { id: 1, subject: "Demo", type: "stream", display_recipient: "Ops",
    sender_id: 23, stream_id: 7, timestamp: 3600, flags: [] };
const fixtures = [
    ["plane", { results: [work] }, "Status", "Unscheduled"],
    ["langfuse", { data: [trace, { ...trace, id: "2", release: "2", latency: 3 }] }, "P95 change", "+50.0%"],
    ["zulip", { messages: [message, { id: 2, type: "private" }] }, "Unread", 1],
    ["formbricks", { data: [{ id: "1", surveyId: "A", data: { q: false }, finished: true }] }, "Finished", 1]
];
const browser = await chromium.launch({ channel: "chrome" });
try {
    for (const width of [390, 1280]) {
        const page = await browser.newPage({ viewport: { width, height: 860 } });
        const errors = [];
        page.on("pageerror", error => errors.push(error.message));
        page.on("request", r => { if (/^https?:/.test(r.url())) errors.push(r.url()); });
        page.setDefaultTimeout(7500);
        const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
        await page.goto(new URL("index.html", import.meta.url).href);
        assert.ok(await fits(), "Launcher overflow");
        for (const [name, input, key, expected] of fixtures) {
            await page.locator('a[href="' + name + '.html"]').click();
            await page.locator("#demo").waitFor();
            assert.ok(await fits(), name + " overflow");
            assert.ok(await page.locator("tbody tr").count() > 0);
            await page.locator("#file").setInputFiles({
                name: "sample.json", mimeType: "application/json",
                buffer: Buffer.from(JSON.stringify(input))
            });
            await page.getByText(/Imported file/).waitFor();
            assert.equal(await page.locator("tbody tr").count(), 1);
            const pending = page.waitForEvent("download");
            await page.click("#save");
            const downloaded = await pending;
            const output = JSON.parse(await readFile(await downloaded.path(), "utf8"));
            assert.equal(output.length, 1);
            assert.equal(output[0][key], expected);
            await page.getByRole("link", { name: /All reports/ }).click();
            await page.getByRole("heading", { name: "Choose a report" }).waitFor();
            console.log(name, width, "passed import, export and navigation");
        }
        assert.deepEqual(errors, []);
        await page.close();
    }
} finally {
    await browser.close();
}
