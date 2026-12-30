import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { Notice } from "obsidian";
export function bridge() {
  try {
    return require("electron").remote ?? require("@electron/remote");
  } catch {
    return null;
  }
}
export function restore(bundle: string) {
  if (
    process.platform === "darwin" &&
    /^[a-zA-Z0-9.-]+$/.test(bundle) &&
    !bundle.includes("obsidian")
  )
    execFile("/usr/bin/open", ["-b", bundle], () => {});
}
export function endpoint(port: number, action: () => void) {
  const server = createServer((req, res) => {
    if (
      req.headers.origin ||
      !["127.0.0.1:" + port, "localhost:" + port].includes(
        req.headers.host || "",
      ) ||
      req.url != "/toggle" ||
      !["GET", "POST"].includes(req.method || "")
    ) {
      res.writeHead(403).end();
      return;
    }
    action();
    res.end("ok");
  });
  let retry: NodeJS.Timeout;
  function listen() {
    server.listen(port, "127.0.0.1");
  }
  server.on("error", () => {
    new Notice("Foli could not bind the toggle port. Retrying in 30 seconds.");
    retry = setTimeout(listen, 30000);
  });
  listen();
  return () => {
    clearTimeout(retry);
    server.close();
  };
}
