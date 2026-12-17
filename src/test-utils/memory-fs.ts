type Entry =
  | { kind: "file"; data: Uint8Array; modified: number }
  | { kind: "dir" };
const entries = new Map<string, Entry>();
function normalize(uri: string): string {
  let s = uri.replace(/\\/g, "/");
  if (s.startsWith("file:///")) s = s.slice("file://".length);
  s = s.replace(/\/+/g, "/");
  if (s.length > 1 && s.endsWith("/")) s = s.slice(0, -1);
  return s || "/";
}
function toUri(key: string): string {
  return key === "/" ? "file:///" : `file://${key}`;
}
function parentKey(key: string): string {
  const idx = key.lastIndexOf("/");
  return idx <= 0 ? "/" : key.slice(0, idx);
}
function ensureDirKey(key: string): void {
  if (key === "/" || entries.has(key)) return;
  const parent = parentKey(key);
  ensureDirKey(parent);
  entries.set(key, { kind: "dir" });
}
function resolveKey(base: unknown, name?: string): string {
  if (name === undefined) {
    return normalize(String(base));
  }
  const baseUri =
    typeof base === "string"
      ? base
      : (base as { uri?: string })?.uri ?? String(base);
  if (name.startsWith("file://") || name.startsWith("/")) {
    return normalize(name);
  }
  return normalize(`${baseUri}/${name}`);
}
function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}
export class Directory {
  readonly uri: string;
  private readonly key: string;
  constructor(base: Directory | string, name?: string) {
    this.uri = toUri(resolveKey(base, name));
    this.key = normalize(this.uri);
  }
  get exists(): boolean {
    return entries.get(this.key)?.kind === "dir";
  }
  create(options?: { intermediates?: boolean; idempotent?: boolean }): void {
    if (this.exists) {
      if (options?.idempotent) return;
      throw new Error(`Directory already exists: ${this.uri}`);
    }
    if (options?.intermediates) {
      ensureDirKey(this.key);
    } else {
      const parent = parentKey(this.key);
      if (entries.get(parent)?.kind !== "dir") {
        throw new Error(`Parent directory missing: ${this.uri}`);
      }
      entries.set(this.key, { kind: "dir" });
    }
  }
  delete(): void {
    const prefix = `${this.key}/`;
    for (const key of [...entries.keys()]) {
      if (key === this.key || key.startsWith(prefix)) {
        entries.delete(key);
      }
    }
  }
  list(): (File | Directory)[] {
    if (!this.exists) {
      throw new Error(`Directory missing: ${this.uri}`);
    }
    const prefix = this.key === "/" ? "/" : `${this.key}/`;
    const out: (File | Directory)[] = [];
    for (const [key, entry] of entries) {
      if (!key.startsWith(prefix)) continue;
      const rest = key.slice(prefix.length);
      if (!rest || rest.includes("/")) continue;
      out.push(
        entry.kind === "dir"
          ? new Directory(toUri(key))
          : new File(toUri(key)),
      );
    }
    return out;
  }
}
export class File {
  readonly uri: string;
  private readonly key: string;
  constructor(base: Directory | string, name?: string) {
    this.uri = toUri(resolveKey(base, name));
    this.key = normalize(this.uri);
  }
  get name(): string {
    const idx = this.key.lastIndexOf("/");
    return idx >= 0 ? this.key.slice(idx + 1) : this.key;
  }
  get exists(): boolean {
    return entries.get(this.key)?.kind === "file";
  }
  get size(): number | null {
    const e = entries.get(this.key);
    return e?.kind === "file" ? e.data.length : null;
  }
  get lastModified(): number | null {
    const e = entries.get(this.key);
    return e?.kind === "file" ? e.modified : null;
  }
  private dataEntry(): Extract<Entry, { kind: "file" }> {
    const e = entries.get(this.key);
    if (!e || e.kind !== "file") {
      throw new Error(`File missing: ${this.uri}`);
    }
    return e;
  }
  create(options?: { intermediates?: boolean; overwrite?: boolean }): void {
    if (this.exists) {
      if (!options?.overwrite) {
        throw new Error(`File already exists: ${this.uri}`);
      }
      entries.delete(this.key);
    }
    const parent = parentKey(this.key);
    if (entries.get(parent)?.kind !== "dir") {
      if (options?.intermediates) {
        ensureDirKey(parent);
      } else {
        throw new Error(`Parent directory missing: ${this.uri}`);
      }
    }
    entries.set(this.key, {
      kind: "file",
      data: new Uint8Array(0),
      modified: Date.now(),
    });
  }
  delete(): void {
    if (!this.exists) {
      throw new Error(`File missing: ${this.uri}`);
    }
    entries.delete(this.key);
  }
  open(_mode: number): {
    writeBytes: (bytes: Uint8Array) => Promise<void>;
    close: () => void;
  } {
    this.dataEntry();
    return {
      writeBytes: async (bytes: Uint8Array) => {
        const e = this.dataEntry();
        const next = concatBytes(e.data, bytes);
        entries.set(this.key, {
          kind: "file",
          data: next,
          modified: Date.now(),
        });
      },
      close: () => {},
    };
  }
  async write(data: Uint8Array): Promise<void> {
    const parent = parentKey(this.key);
    if (entries.get(parent)?.kind !== "dir") {
      ensureDirKey(parent);
    }
    entries.set(this.key, {
      kind: "file",
      data: new Uint8Array(data),
      modified: Date.now(),
    });
  }
  async bytes(): Promise<Uint8Array> {
    return new Uint8Array(this.dataEntry().data);
  }
  async copy(dest: File): Promise<void> {
    const source = this.dataEntry();
    const destParent = parentKey(dest.key);
    if (entries.get(destParent)?.kind !== "dir") {
      throw new Error(`Parent directory missing: ${dest.uri}`);
    }
    entries.set(dest.key, {
      kind: "file",
      data: new Uint8Array(source.data),
      modified: Date.now(),
    });
  }
  async move(dest: File): Promise<void> {
    const source = this.dataEntry();
    const destParent = parentKey(dest.key);
    if (entries.get(destParent)?.kind !== "dir") {
      throw new Error(`Parent directory missing: ${dest.uri}`);
    }
    entries.set(dest.key, {
      kind: "file",
      data: source.data,
      modified: Date.now(),
    });
    entries.delete(this.key);
  }
}
ensureDirKey("/document");
ensureDirKey("/cache");
export const Paths = {
  document: new Directory("file:///document"),
  cache: new Directory("file:///cache"),
};
export const FileMode = {
  WriteOnly: 1,
  ReadOnly: 0,
  ReadWrite: 2,
} as const;
export function memReset(): void {
  entries.clear();
  ensureDirKey("/document");
  ensureDirKey("/cache");
}
export function memSeedFile(
  uri: string,
  content: Uint8Array | number = 0,
): void {
  const key = normalize(uri);
  ensureDirKey(parentKey(key));
  const data =
    typeof content === "number"
      ? new Uint8Array(content)
      : new Uint8Array(content);
  entries.set(key, { kind: "file", data, modified: Date.now() });
}
export function memExists(uri: string): boolean {
  return entries.get(normalize(uri))?.kind === "file";
}
export function memDirExists(uri: string): boolean {
  return entries.get(normalize(uri))?.kind === "dir";
}
export function memReadFile(uri: string): Uint8Array | null {
  const e = entries.get(normalize(uri));
  return e?.kind === "file" ? new Uint8Array(e.data) : null;
}
export function memListDir(uri: string): string[] {
  const key = normalize(uri);
  const prefix = key === "/" ? "/" : `${key}/`;
  const out: string[] = [];
  for (const k of entries.keys()) {
    if (!k.startsWith(prefix)) continue;
    const rest = k.slice(prefix.length);
    if (!rest || rest.includes("/")) continue;
    out.push(rest);
  }
  return out;
}
export function memDelete(uri: string): void {
  entries.delete(normalize(uri));
}
