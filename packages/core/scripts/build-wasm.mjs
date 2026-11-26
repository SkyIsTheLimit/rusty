import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";

const options = { stdio: "inherit", cwd: new URL("../", import.meta.url) };
mkdirSync(new URL("../src/generated", import.meta.url), { recursive: true });
execFileSync(
  "cargo",
  [
    "build",
    "--locked",
    "--manifest-path",
    "engine/Cargo.toml",
    "--target",
    "wasm32-unknown-unknown",
    "--release",
  ],
  options,
);
execFileSync(
  "wasm-bindgen",
  [
    "--target",
    "web",
    "--out-dir",
    "src/generated",
    "engine/target/wasm32-unknown-unknown/release/file_search.wasm",
  ],
  options,
);
