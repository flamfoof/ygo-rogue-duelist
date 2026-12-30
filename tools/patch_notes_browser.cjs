const readline = require("node:readline");
const { chromium } = require("./require-module.cjs").requireModule(
  "playwright",
);

// A page needs far less; a disk busy with a release build can hold it up for over half a minute.
const LOAD_TIMEOUT = 120000;
const MEASURE_TIMEOUT = 30000;

async function main() {
  const browser = await chromium.launch({
    executablePath: process.argv[2],
    args: [
      "--disable-gpu",
      "--allow-file-access-from-files",
      "--window-size=1600,3000",
    ],
    handleSIGINT: true,
    handleSIGTERM: true,
  });
  const page = await browser.newPage({ viewport: null });
  const requests = readline.createInterface({ input: process.stdin });
  for await (const line of requests) {
    await page.goto(JSON.parse(line), {
      waitUntil: "load",
      timeout: LOAD_TIMEOUT,
    });
    const measurement = await page
      .locator("#measure")
      .textContent({ timeout: MEASURE_TIMEOUT });
    process.stdout.write(measurement + "\n");
  }
  await browser.close();
}

// An error ends the process at once (the browser goes with it): closing a browser that hangs would hang the check too.
main().catch((error) => {
  console.error(error);
  process.exit(1);
});
