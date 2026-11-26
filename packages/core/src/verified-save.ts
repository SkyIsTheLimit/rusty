const conflict =
  "The file changed outside Rusty. Save was stopped; your changes are still open.";

export async function writeVerifiedSnapshot(
  handle: FileSystemFileHandle,
  expected: Blob,
  next: Blob,
) {
  const previous = new Uint8Array(await expected.arrayBuffer());

  async function assertUnchanged() {
    const file = await handle.getFile();
    if (file.size !== previous.length) throw new Error(conflict);
    const current = new Uint8Array(await file.arrayBuffer());
    if (current.some((byte, i) => byte !== previous[i]))
      throw new Error(conflict);
  }

  await assertUnchanged();
  const stream = await handle.createWritable();
  try {
    await stream.write(next);
    // createWritable stages bytes. Narrow the conflict window before close
    // publishes them; the filesystem API does not provide an atomic compare-and-save.
    await assertUnchanged();
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => {});
    throw error;
  }
}
