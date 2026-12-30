const { chromium } = require("playwright"),
  fs = require("fs");
const root = fs.mkdtempSync("/tmp/foli-test-"),
  vault = root + "/Vault",
  config = vault + "/.obsidian",
  dir = config + "/plugins/foli";
fs.mkdirSync(config, { recursive: true });
fs.writeFileSync(
  root + "/obsidian.json",
  JSON.stringify({
    vaults: { abcdef0123456789: { path: vault, ts: Date.now(), open: true } },
  }),
);
fs.mkdirSync(dir, { recursive: true });
for (const name of [
  "manifest.json",
  "main.js",
  "styles.css",
  "foli-surface.node",
])
  if (fs.existsSync(name)) fs.copyFileSync(name, dir + "/" + name);
fs.writeFileSync(config + "/community-plugins.json", '["foli"]');
(async () => {
  const child = require("child_process").spawn(
    "/Applications/Obsidian.app/Contents/MacOS/Obsidian",
    ["--user-data-dir=" + root, "--remote-debugging-port=0"],
    { stdio: "ignore" },
  );
  try {
    for (let i = 0; i < 80 && !fs.existsSync(root + "/DevToolsActivePort"); i++)
      await new Promise((r) => setTimeout(r, 150));
    const port = fs
      .readFileSync(root + "/DevToolsActivePort", "utf8")
      .split("\n")[0];
    const app = await chromium.connectOverCDP("http://127.0.0.1:" + port);
    await new Promise((r) => setTimeout(r, 2000));
    const page =
      app
        .contexts()[0]
        .pages()
        .find((p) => p.url().includes("index.html")) ||
      app.contexts()[0].pages()[0];
    page.on("console", (m) => {
      if (m.type() === "error" || m.text().includes("Foli"))
        console.log(m.text().slice(0, 500));
    });
    await page.waitForFunction(
      (v) => window.app?.vault?.adapter?.basePath === v,
      vault,
      { timeout: 12000 },
    );
    await page.waitForTimeout(1600);
    const trust = page
      .getByRole("button", {
        name: /trust author|trust the author|trust this vault/i,
      })
      .first();
    if (await trust.isVisible()) await trust.click();
    await page.waitForTimeout(1500);

    if (
      !(await page.evaluate(
        (v) =>
          window.app?.vault?.adapter?.basePath === v &&
          !!window.app?.plugins?.plugins.foli,
        vault,
      ))
    )
      throw Error("Isolated vault failed");
    await page.evaluate(() => {
      window.app.setting.close();
      window.app.commands.executeCommandById("foli:toggle");
    });
    await page.waitForTimeout(1100);
    const result = await page.evaluate(async () => {
      const p = window.app.plugins.plugins.foli,
        wait = (n = 650) => new Promise((r) => setTimeout(r, n));
      await p.queue;
      const results = {};
      const log = (k) => {
        const c = p.win.document.querySelector(".cm-content");
        results[k] = [
          { ...p.bw.getBounds() },
          c?.offsetHeight,
          p.current()?.path,
          p.hidden,
          p.win.document.body.className.includes("foli-glass"),
        ];
      };
      log("open");
      results.bg = [
        p.win.getComputedStyle(p.win.document.querySelector(".app-container"))
          .backgroundColor,
        p.bw.getBackgroundColor(),
      ];

      results.native = p.helper?.surface(
        p.bw.getNativeWindowHandle(),
        true,
        true,
      );
      results.layers = p.win.document
        .elementsFromPoint(140, 140)
        .map((e) => [e.className, p.win.getComputedStyle(e).backgroundColor]);
      p.s.frost = true;
      p.style();

      p.leaf.view.editor.setValue("A quiet place to think.\n".repeat(32));
      await wait(1000);
      log("long");
      p.leaf.view.editor.setValue("A quiet place to think.");
      await wait(900);
      log("short");
      p.flip("dynamic");
      await wait(300);
      p.bw.setBounds({ height: 370 });
      await wait();
      log("manual");
      p.flip("dynamic");
      await wait(1100);
      log("fit");
      p.flip("dynamic");
      await wait();
      log("restore");
      p.collapse();
      await wait();
      log("mini");
      p.collapse();
      await wait();
      p.hide();
      log("hidden");
      await p.show();
      log("shown");
      await p.show("New");
      log("new");
      await p.next();
      log("next");
      await p.show("Daily");
      log("daily");
      await p.show("Fixed");
      await p.panel("left");
      await wait();
      log("panel");
      await p.panel("left");
      p.win.close();
      await wait();
      await p.show();
      await wait();
      log("reopen");
      p.s.dynamic = true;
      p.s.wide = true;
      p.leaf.view.editor.setValue("hello");
      p.resize();
      await wait(1000);
      log("narrow");
      p.leaf.view.editor.setValue("abcdefgh ".repeat(18));
      await wait(1200);
      log("wide");
      p.setGhost(true);
      results.ghost = p.bw.getOpacity();
      await p.toggle();
      p.s.dock = true;
      p.win.document.body.dispatchEvent(new p.win.MouseEvent("mouseleave"));
      await wait();
      log("dock");
      p.win.document.body.dispatchEvent(new p.win.MouseEvent("mouseenter"));
      await wait();
      log("undock");
      return results;
    });
    console.log("Checked", Object.keys(result).join(", "));
    const pop = app
      .contexts()[0]
      .pages()
      .find((p) => p !== page);
    if (pop)
      await pop.screenshot({
        omitBackground: true,
        path: root + "/foli.png",
        timeout: 2000,
      });
    console.log(root);
    const assert = require("node:assert/strict");
    const h = (k) => result[k][0].height;
    assert(
      result.layers.some(
        ([name, color]) => name === "app-container" && color.includes("0.3"),
      ),
    );
    assert.equal(h("open"), 220);
    assert(h("long") > 220);
    assert.equal(h("short"), 220);
    assert.equal(h("manual"), 370);
    assert.equal(h("restore"), 370);
    assert.equal(h("fit"), 220);
    assert.equal(h("mini"), 42);
    assert(result.hidden[3] && !result.shown[3]);
    assert(result.new[2] !== result.next[2]);
    assert.equal(result.next[2], "Scratchpad.md");
    assert.equal(result.reopen[2], "Scratchpad.md");
    assert(!result.panel[4]);
    assert(result.wide[0].width > result.narrow[0].width);
    assert(result.ghost < 0.5);
    assert(result.dock[0].width < 100);
    assert(result.undock[0].width > 260);
    if (fs.existsSync("foli-surface.node")) assert(result.native);
  } finally {
    child.kill("SIGKILL");
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
