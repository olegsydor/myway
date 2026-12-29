export function profileLabel(displayName?: string | null) {
  const name = displayName?.trim() || "Account";
  const parts = name.split(/\s+/);
  const initials = [parts[0], ...(parts.length > 1 ? [parts.at(-1)!] : [])]
    .map(part => Array.from(part)[0]).join("").toUpperCase();
  return { name, initials };
}

export function validNewPassword(value: string) {
  const length = Array.from(value).length;
  return length >= 15 && length <= 128;
}
