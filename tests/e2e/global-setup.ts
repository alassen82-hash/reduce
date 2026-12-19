import fs from "node:fs";
import path from "node:path";

// Fresh data folder for every e2e run (the server is started after this).
export default function globalSetup() {
  fs.rmSync(path.join(__dirname, "..", "..", ".e2e-data"), { recursive: true, force: true });
}
