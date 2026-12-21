export const MAX_SAVED_SEARCH_NAME_LENGTH = 80;

type DefaultNameInput = {
  roles: readonly string[];
  location: string;
};

export function defaultSavedSearchName({
  roles,
  location,
}: DefaultNameInput): string {
  const locationSuffix = ` in ${location}`;
  const roleBudget = MAX_SAVED_SEARCH_NAME_LENGTH - locationSuffix.length;
  const role = (roles[0] ?? "").trim().slice(0, roleBudget).trim();
  return `${role}${locationSuffix}`.trim();
}
