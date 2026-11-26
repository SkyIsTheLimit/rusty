import assert from "node:assert/strict";
import { test } from "node:test";
import { openWorkspace } from "../src/workspace.ts";

function stubWorker(t) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "Worker");
  const workers = [];
  Object.defineProperty(globalThis, "Worker", {
    configurable: true,
    value: class extends EventTarget {
      requests = [];
      terminated = false;

      constructor() {
        super();
        workers.push(this);
      }

      postMessage(request) {
        this.requests.push(request);
      }

      respond(request, response) {
        this.onmessage({ data: { id: request.id, ...response } });
      }

      terminate() {
        this.terminated = true;
      }
    },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "Worker", original);
    else delete globalThis.Worker;
  });
  return workers;
}

test("an empty editor worker error still rejects workspace initialization", async (t) => {
  const workers = stubWorker(t);
  const opening = openWorkspace({ name: "Fixture" });
  const [worker] = workers;
  worker.respond(worker.requests[0], { kind: "error", message: "" });

  await assert.rejects(opening, Error);
  assert.equal(worker.terminated, true);
});

test("workspace pairs out-of-order replies and rejects pending requests when closed", async (t) => {
  const workers = stubWorker(t);
  const opening = openWorkspace({ name: "Fixture" });
  const [worker] = workers;
  worker.respond(worker.requests[0], { kind: "result", value: [] });

  const workspace = await opening;
  const first = workspace.open({ handle: {} });
  const second = workspace.open({ handle: {} });
  const [bootstrap, firstRequest, secondRequest] = worker.requests;
  assert.equal(bootstrap.command.kind, "list");
  assert.equal(firstRequest.command.kind, "open");
  assert.equal(secondRequest.command.kind, "open");
  worker.respond(secondRequest, {
    kind: "result",
    value: { lines: ["second"] },
  });
  worker.respond(firstRequest, { kind: "result", value: { lines: ["first"] } });
  assert.deepEqual((await first).lines, ["first"]);
  assert.deepEqual((await second).lines, ["second"]);

  const pending = workspace.open({ handle: {} });
  workspace.dispose();
  await assert.rejects(pending, /Workspace closed/);
  await assert.rejects(workspace.open({ handle: {} }), /Workspace closed/);
  assert.equal(worker.terminated, true);
});

test("save aborts staged bytes when the file changes before close", async () => {
  const { writeVerifiedSnapshot } = await import("../src/verified-save.ts");
  let disk = new Blob(["old"]);
  let aborted = false;
  let closed = false;
  const handle = {
    getFile: async () => disk,
    createWritable: async () => ({
      write: async () => {
        disk = new Blob(["new"]);
      },
      close: async () => {
        closed = true;
      },
      abort: async () => {
        aborted = true;
      },
    }),
  };

  await assert.rejects(
    writeVerifiedSnapshot(handle, disk, new Blob(["saved draft"])),
    /changed outside Rusty/,
  );
  assert.equal(closed, false);
  assert.equal(aborted, true);
  assert.equal(await disk.text(), "new");
});
