<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/rusty-logo-dark.svg">
    <img src="./assets/rusty-logo-light.svg" width="220" alt="Rusty">
  </picture>
</h1>

**A high performance file editor on the web. Web based UI with a rust based core for file I/O.**

- Open a folder
- Edit files
- Local / Workspace search
- Save files back to disk

Your files stay on your device.

![Rusty in dark mode with the Rusty repository open, the Explorer filter visible, and matching.rs selected](./assets/rusty-dark.png)

## Run locally

Use desktop Chrome or Edge over HTTPS or localhost. Install Node.js 22.13 or newer and pnpm. Install Rust with [rustup](https://rustup.rs/), then run this from the repo root:

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.106 --locked
pnpm install --frozen-lockfile
pnpm dev
```

Open the URL printed in the terminal and choose **File → Open Folder**.

## Memory Configuration

**Max memory** is the shared budget for running searches, not a cap on the whole browser tab. It defaults to 100 MB and can be changed in **File → Settings**.
