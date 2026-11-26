import ignore, { type Ignore } from "ignore";

type Scope = { prefix: string; rules: Ignore };
type Directory = {
  ignored: boolean;
  scopes: Scope[];
  handle?: FileSystemDirectoryHandle;
};

async function readRules(handle: FileSystemDirectoryHandle) {
  try {
    const entry = await handle.getFileHandle(".gitignore");
    const file = await entry.getFile();
    // Ignore files are small; do not load an arbitrary oversized local file.
    if (file.size > 1024 * 1024) return;
    return ignore({ ignorecase: false }).add(
      (await file.text()).replace(/^\uFEFF/, ""),
    );
  } catch {
    return undefined;
  }
}

function ignoredBy(scopes: Scope[], path: string, directory: boolean) {
  let ignored = false;
  for (const { prefix, rules } of scopes) {
    const relative = path.slice(prefix.length) + (directory ? "/" : "");
    const match = rules.test(relative);
    if (match.ignored) ignored = true;
    else if (match.unignored) ignored = false;
  }
  return ignored;
}

export function createGitIgnore(root: FileSystemDirectoryHandle) {
  const directories = new Map<string, Promise<Directory>>();

  async function load(path: string): Promise<Directory> {
    if (!path) {
      const rules = await readRules(root);
      return {
        ignored: false,
        handle: root,
        scopes: rules ? [{ prefix: "", rules }] : [],
      };
    }

    const slash = path.lastIndexOf("/");
    const parent = await directoryAt(slash < 0 ? "" : path.slice(0, slash));
    // A child rule cannot re-include an item inside an excluded directory.
    if (parent.ignored || ignoredBy(parent.scopes, path, true))
      return { ignored: true, scopes: parent.scopes };

    try {
      const handle = await parent.handle?.getDirectoryHandle(
        path.slice(slash + 1),
      );
      const rules = handle && (await readRules(handle));
      return {
        ignored: false,
        handle,
        scopes: rules
          ? [...parent.scopes, { prefix: path + "/", rules }]
          : parent.scopes,
      };
    } catch {
      return { ignored: false, scopes: parent.scopes };
    }
  }

  function directoryAt(path: string) {
    let ready = directories.get(path);
    if (!ready) {
      ready = load(path);
      directories.set(path, ready);
    }
    return ready;
  }

  return async (path: string, directory: boolean) => {
    const slash = path.lastIndexOf("/");
    const parent = await directoryAt(slash < 0 ? "" : path.slice(0, slash));
    return parent.ignored || ignoredBy(parent.scopes, path, directory);
  };
}

export type GitIgnore = ReturnType<typeof createGitIgnore>;
