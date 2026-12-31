import test from "node:test";
import assert from "node:assert/strict";
import { openScratchpad } from "../src/popout.ts";

test("only Foli's macOS popup gets a panel at creation", () => {
  const calls = [];
  function open(...args) {
    assert.equal(this, host);
    calls.push(args);
    return host;
  }
  const host = { open };
  const popup = ["about:blank", "_blank", "popup,width=460,height=220"];
  const other = ["https://example.com", "_blank", "popup"];
  const result = openScratchpad(
    host,
    () => {
      host.open(...other);
      const win = host.open(...popup);
      assert.equal(host.open, open);
      host.open(...popup);
      return win;
    },
    "darwin",
  );
  assert.equal(result, host);
  assert.deepEqual(calls, [
    other,
    ["about:blank", "_blank", "popup,width=460,height=220,type=panel"],
    popup,
  ]);
});

test("a cancelled or failed popout leaves window.open intact", () => {
  const open = () => null;
  const host = { open };
  openScratchpad(host, () => {}, "darwin");
  assert.equal(host.open, open);
  assert.throws(
    () =>
      openScratchpad(
        host,
        () => {
          throw Error("cancel");
        },
        "darwin",
      ),
    /cancel/,
  );
  assert.equal(host.open, open);
});

test("Windows, Linux and read-only hosts use the normal popout", () => {
  const open = () => null;
  for (const platform of ["win32", "linux", "darwin"]) {
    const host = { open };
    if (platform === "darwin") Object.freeze(host);
    assert.equal(
      openScratchpad(host, () => host.open, platform),
      open,
    );
  }
});
