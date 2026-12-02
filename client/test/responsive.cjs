const { spawn } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require("playwright");
const path = require("node:path");
const clientDir = path.join(__dirname, "..");
const port = Number(process.env.RESPONSIVE_TEST_PORT || 4179);
const baseUrl = "http://127.0.0.1:" + port;
const widths = [320, 360, 390, 430, 768, 1024, 1440];
async function waitForServer(child) {
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw new Error("O servidor Vite encerrou antes do teste.");
    try { const response = await fetch(baseUrl); if (response.ok) return; } catch {}
    await delay(500);
  }
  throw new Error("O servidor Vite não iniciou a tempo.");
}
(async () => {
  const server = spawn(process.execPath, [path.join(clientDir, "node_modules", "vite", "bin", "vite.js"), "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { cwd: clientDir, stdio: "inherit" });
  let browser;
  try {
    await waitForServer(server);
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    const failures = [];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 850 });
      await page.goto(baseUrl, { waitUntil: "networkidle" });
      await page.locator(".auth-form").waitFor({ state: "visible" });
      const metrics = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, document: document.documentElement.scrollWidth, form: Math.round(document.querySelector(".auth-form").getBoundingClientRect().width) }));
      if (metrics.document > metrics.viewport + 1) failures.push("largura " + width + "px: overflow horizontal (" + metrics.document + "px > " + metrics.viewport + "px)");
      if (metrics.form < 250) failures.push("largura " + width + "px: formulário estreito demais (" + metrics.form + "px)");
      console.log("Responsividade " + width + "px: " + (metrics.document <= metrics.viewport + 1 ? "OK" : "FALHOU"));
    }
    if (failures.length) throw new Error(failures.join("\n"));
    console.log("Teste responsivo concluído: 320, 360, 390, 430, 768, 1024 e 1440 px.");
  } finally { if (browser) await browser.close(); if (server.exitCode === null) server.kill("SIGTERM"); }
})().catch(error => { console.error(error); process.exitCode = 1; });