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
    [
      "--user-data-dir=" + root,
      "--remote-debugging-port=0",
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      "--disable-backgrounding-occluded-windows",
    ],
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
    if (!(await page.evaluate(() => !!window.app.plugins.plugins.foli)))
      await trust.click({ timeout: 30000 });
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
    await page.evaluate(() => window.app.plugins.plugins.foli.queue);
    const scratchpad = app
      .contexts()[0]
      .pages()
      .find((p) => p !== page);
    await scratchpad.waitForSelector(".foli-drag");
    const regions = await scratchpad.evaluate(() =>
      [".foli-drag", ".foli-bar button", ".cm-scroller"].map(
        (selector) =>
          getComputedStyle(document.querySelector(selector)).webkitAppRegion,
      ),
    );
    if (
      regions[0] !== "drag" ||
      regions[1] !== "no-drag" ||
      regions[2] === "drag"
    )
      throw Error("Incorrect drag regions: " + regions);
    await page.evaluate(() => {
      window.app.plugins.plugins.foli.leaf.view.editor.setValue("");
    });
    await scratchpad.mouse.click(200, 140);
    await scratchpad.keyboard.type("abc");
    await scratchpad.mouse.click(23, 46);
    await scratchpad.keyboard.type("X");
    await scratchpad.mouse.click(200, 140);
    await scratchpad.keyboard.type("Z");
    const typed = await page.evaluate(() =>
      window.app.plugins.plugins.foli.leaf.view.editor.getValue(),
    );
    if (typed !== "XabcZ") throw Error("Click-to-edit failed: " + typed);
    await scratchpad.evaluate(() =>
      document.body.classList.remove("foli", "foli-clean", "foli-glass"),
    );
    await scratchpad.waitForSelector("body.foli.foli-clean.foli-glass", {
      timeout: 2000,
    });
    const mod = process.platform === "darwin" ? "Meta" : "Control";
    const palette = scratchpad.locator(".foli-actions-search").last();
    const searchAction = async (query) => {
      await scratchpad.keyboard.press(mod + "+Shift+k");
      await palette.waitFor({ timeout: 3000 });
      await palette.fill(query);
    };
    const runAction = async (query) => {
      await searchAction(query);
      await palette.press("Enter");
      await page.evaluate(() => window.app.plugins.plugins.foli.queue);
    };
    await searchAction("pin note");
    const color = await scratchpad
      .locator(".foli-actions")
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    if (color.includes("rgba") || color === "transparent")
      throw Error("Translucent actions panel: " + color);
    await palette.press("Escape");
    if (await palette.inputValue()) throw Error("Action search did not clear");
    await palette.press("Escape");
    await runAction("pin note");
    const pins = () =>
      page.evaluate(() => window.app.plugins.plugins.foli.s.pinned);
    if ((await pins())[0] !== "Scratchpad.md") throw Error("Pin failed");
    await runAction("unpin note");
    if ((await pins()).length) throw Error("Unpin failed");
    await runAction("enter zen");
    await scratchpad.waitForSelector("body.foli-zen", { timeout: 3000 });
    await scratchpad.keyboard.press(mod + "+Shift+Period");
    await scratchpad.waitForSelector("body.foli-zen", {
      state: "detached",
      timeout: 3000,
    });
    const title = scratchpad.locator(".foli-title");
    const rename = async (name) => {
      await title.click({ timeout: 3000 });
      const input = scratchpad.locator(".foli-bar input");
      await input.fill(name, { timeout: 3000 });
      await input.press("Enter");
      await page.waitForFunction(
        (name) => window.app.plugins.plugins.foli.current()?.basename === name,
        name,
        { timeout: 3000 },
      );
    };
    await rename("Renamed");
    await rename("Scratchpad");
    const counter = scratchpad.locator(".foli-counter");
    await page.evaluate(() =>
      window.app.plugins.plugins.foli.leaf.view.editor.setSelection(
        { line: 0, ch: 0 },
        { line: 0, ch: 2 },
      ),
    );
    await counter.click({ timeout: 3000 });
    await scratchpad.waitForFunction(
      () =>
        document
          .querySelector(".foli-counter")
          ?.textContent.includes("2 / 5 char"),
      null,
      { timeout: 3000 },
    );
    await counter.click();
    const currentPath = () =>
      page.evaluate(() => window.app.plugins.plugins.foli.current()?.path);
    await runAction("duplicate note");
    const copy = await currentPath();
    if (!copy || copy === "Scratchpad.md") throw Error("No duplicate");
    await runAction("go back");
    if ((await currentPath()) !== "Scratchpad.md") throw Error("Back failed");
    await runAction("go forward");
    if ((await currentPath()) !== copy) throw Error("Forward failed");
    await runAction("move note to trash");
    const modalHost = await Promise.any(
      [page, scratchpad].map(async (host) => {
        await host
          .getByRole("button", { name: "Cancel", exact: true })
          .waitFor({ timeout: 5000 });
        return host;
      }),
    );
    await modalHost
      .getByRole("button", { name: "Cancel", exact: true })
      .click({ timeout: 4000 });
    await scratchpad.bringToFront();
    if ((await currentPath()) !== copy)
      throw Error("Trash cancellation changed note");
    await runAction("go back");
    await runAction("find in note");
    await scratchpad
      .locator(".document-search-container input:visible")
      .first()
      .waitFor({ timeout: 3000 });
    await scratchpad.keyboard.press("Escape");
    await scratchpad.waitForTimeout(500);
    if (await page.evaluate(() => window.app.plugins.plugins.foli.hidden))
      throw Error("Escape in search hid Foli");
    await scratchpad.bringToFront();
    await page.evaluate(() => window.app.plugins.plugins.foli.bw.focus());
    await page.waitForFunction(
      () => {
        const p = window.app.plugins.plugins.foli;
        return p.bw.isFocused() && !p.settled;
      },
      null,
      { timeout: 5000 },
    );
    const position = () =>
      page.evaluate(() => window.app.plugins.plugins.foli.bw.getPosition());
    const [x, y] = await position();

    await scratchpad.mouse.move(85, 15);
    await scratchpad.mouse.down();
    await scratchpad.mouse.move(133, 47, { steps: 5 });
    await scratchpad.mouse.up();
    await page.waitForTimeout(450);
    const [movedX, movedY] = await position();
    if (movedX === x || movedY === y)
      throw Error(
        "Toolbar drag did not move the popout " + [x, y, movedX, movedY],
      );
    await page.evaluate(async () => {
      const { setting, plugins } = window.app;
      const p = plugins.plugins.foli;
      await p.queue;
      const original = p.win;
      p.s.hide = true;
      const main = p.remote.getCurrentWindow();
      // Simulate a popout losing its native window level before focus changes.
      p.bw.setAlwaysOnTop(false);
      main.focus();
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (!main.isFocused()) throw Error("Obsidian did not receive test focus");
      if (!p.bw.isAlwaysOnTop() || !p.bw.isVisible() || p.hidden)
        throw Error("Pinned Foli disappeared when Obsidian gained focus");
      p.flip("pin");
      p.s.glass = false;
      p.s.preset = "Native";
      p.style();
      p.bw.emit("blur");
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (!p.hidden || p.bw.isAlwaysOnTop())
        throw Error("Unpinned hide on blur failed");
      setting.open();
      setting.openTabById("foli");
      const toggle = document.querySelector(
        ".vertical-tab-content .checkbox-container",
      );
      toggle.click();
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (!(await p.loadData()).reapply)
        throw Error("Setting failed to persist");
      toggle.click();
      const body = p.win.document.body;
      const row = (label) =>
        [...document.querySelectorAll(".setting-item")].find(
          (el) => el.querySelector(".setting-item-name")?.textContent === label,
        );
      const size = row("Text size").querySelector("input");
      const font = row("Font family").querySelector("input");
      const change = (input, value) => {
        input.value = value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      };
      const opacity = row("Background opacity (%)").querySelector("input");
      const background = () =>
        p.win.getComputedStyle(body.querySelector(".app-container"))
          .backgroundColor;
      for (const value of [27, 68, 30]) {
        opacity.value = String(value);
        opacity.dispatchEvent(new Event("input", { bubbles: true }));
        if (!p.s.glass || !background().includes(String(value / 100)))
          throw Error("Live opacity failed: " + background());
      }
      const frost = row("Frosted glass").querySelector(".checkbox-container");
      frost.click();
      if (!p.s.frost) throw Error("Frost failed");
      frost.click();
      const style = row("Style").querySelector("select");
      change(style, "Paper");
      if (
        body.dataset.foli !== "Paper" ||
        p.hidden ||
        p.win !== original ||
        !p.bw.isVisible()
      )
        throw Error("Live preview lost the open window");
      change(style, "Glass");
      p.s.hide = false;
      p.flip("pin");
      change(size, "20");
      change(font, "Georgia");
      if (
        body.style.getPropertyValue("--foli-size") !== "20px" ||
        body.style.getPropertyValue("--foli-font") !== "Georgia"
      )
        throw Error("Live typography failed");
      change(size, "16");
      change(font, "");
      setting.close();
      p.bw.focus();
      await new Promise((resolve) => setTimeout(resolve, 600));
    });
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
      const waitHeight = async (height) => {
        for (let i = 0; i < 40 && p.bw.getBounds().height !== height; i++)
          await wait(100);
      };
      await waitHeight(220);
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
      for (let i = 0; i < 30 && p.bw.getBounds().height <= 220; i++)
        await wait(100);
      log("long");
      p.leaf.view.editor.setValue("A quiet place to think.");
      await wait(900);
      await waitHeight(220);
      log("short");
      await wait(300);
      p.bw.emit("will-resize");
      p.bw.setBounds({ height: 370 });
      await wait();
      if (p.s.dynamic) throw Error("Window resize did not pause fitting");
      p.leaf.view.editor.setValue("Still manually sized");
      await wait();
      log("manual");
      p.fit();
      await wait(1100);
      await waitHeight(220);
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
    console.log(result.bg, result.layers);
    console.log(
      Object.entries(result).map(([k, v]) => [k, v[0]?.height, v[0]?.width]),
    );
    const pop = app
      .contexts()[0]
      .pages()
      .find((p) => p !== page);
    if (pop)
      await pop.screenshot({
        omitBackground: true,
        path: root + "/foli.png",
        timeout: 10000,
      });
    console.log(root);
    const assert = require("node:assert/strict");
    const h = (k) => result[k][0].height;
    assert(
      result.layers.some(
        ([name, color]) =>
          String(name).split(" ").includes("app-container") &&
          color.includes("0.3"),
      ),
    );
    assert.equal(h("open"), 220, "open");
    assert(h("long") > 220);
    assert.equal(h("short"), 220, "short");
    assert.equal(h("manual"), 370);
    assert.equal(h("restore"), 370);
    assert.equal(h("fit"), 220, "fit");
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
  console.error(e.stack);
  process.exitCode = 1;
});
