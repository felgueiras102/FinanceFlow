/** "ana.silva@example.test" → "AS" */
export const initials = (email: string) =>
  email
    .split('@')[0]
    .split(/[._+-]+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase()
