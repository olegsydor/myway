export function layoutRecoveryScope(
  userId: number, revision = 0,
): string | null {
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return null;
  }

  return `myway:user:${userId}${revision ? `:workspace:${revision}` : ""}`;
}
