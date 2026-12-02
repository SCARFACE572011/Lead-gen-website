export function readFreshWebsiteChecks(db: unknown, userId: string, websites: string[]) {
  return (globalThis as unknown as {
    savedLeadEvidenceFixture: (db: unknown, userId: string, websites: string[]) => unknown
  }).savedLeadEvidenceFixture(db, userId, websites)
}
