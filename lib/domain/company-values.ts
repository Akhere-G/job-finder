const MAX_VALUE_LINE_LENGTH = 100;
const COMPANY_INTRODUCTION =
  /^(?:we are|we're|we have|we've|our mission|our company|founded|since \d{4})\b/iu;
const COMPANY_DESCRIPTION =
  /\b(?:is|are)\s+(?:building|creating|developing|pioneering|taking|leading|transforming|revolutionising|revolutionizing|on a mission|a|an|the)\b/iu;

export function namesCompanyValue(line: string): boolean {
  if (line.length > MAX_VALUE_LINE_LENGTH) return false;
  return !COMPANY_INTRODUCTION.test(line) && !COMPANY_DESCRIPTION.test(line);
}
