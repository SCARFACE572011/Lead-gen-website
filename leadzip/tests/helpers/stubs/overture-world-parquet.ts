const fixture = () => (globalThis as unknown as { overtureWorldFixture: {
  groups: unknown[]
  rows: Record<string, unknown>[]
  groupReads: number[]
} }).overtureWorldFixture

export const compressors = {}

export async function parquetMetadataAsync(file: { slice(start: number, end: number): Promise<ArrayBuffer> }) {
  await file.slice(56, 64)
  return { row_groups: fixture().groups }
}

export async function parquetReadObjects(options: {
  file: { slice(start: number, end: number): Promise<ArrayBuffer> }
  rowStart: number
}) {
  fixture().groupReads.push(options.rowStart)
  await options.file.slice(0, 8)
  return fixture().rows
}
