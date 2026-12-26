export const EMPLOYER_SECTORS = [
  "fintech",
  "insurtech",
  "trading_investment",
  "healthtech",
  "legaltech",
  "ecommerce_retail",
  "marketplaces",
  "travel_mobility",
  "media_gaming",
  "enterprise_software",
  "developer_tools",
  "cybersecurity",
  "ai_data",
  "climate_energy",
  "edtech",
  "hardware_robotics",
  "consultancy",
  "other",
] as const;

export const COMPANY_SIZE_BANDS = [
  "startup",
  "scaleup",
  "midsize",
  "enterprise",
  "unknown",
] as const;

export const KNOWN_SIZE_BANDS = [
  "startup",
  "scaleup",
  "midsize",
  "enterprise",
] as const;

export type EmployerSector = (typeof EMPLOYER_SECTORS)[number];
export type CompanySizeBand = (typeof COMPANY_SIZE_BANDS)[number];
export type KnownSizeBand = (typeof KNOWN_SIZE_BANDS)[number];

export type SponsorRegisterCheck = { listed: boolean; checkedOn: string };

export const SPONSOR_CHECK_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const SECTOR_LABELS = {
  fintech: "Fintech",
  insurtech: "Insurance",
  trading_investment: "Trading and investment",
  healthtech: "Health and biotech",
  legaltech: "Legal tech",
  ecommerce_retail: "E-commerce and retail",
  marketplaces: "Marketplaces",
  travel_mobility: "Travel and transport",
  media_gaming: "Media, gaming and entertainment",
  enterprise_software: "Business software",
  developer_tools: "Developer tools and infrastructure",
  cybersecurity: "Cybersecurity",
  ai_data: "AI and data",
  climate_energy: "Climate and energy",
  edtech: "Education",
  hardware_robotics: "Hardware, robotics and quantum",
  consultancy: "Consultancy",
  other: "Other",
} satisfies Record<EmployerSector, string>;

export const SIZE_BAND_LABELS = {
  startup: "1–49 people",
  scaleup: "50–249 people",
  midsize: "250–999 people",
  enterprise: "1,000+ people",
  unknown: "Size not provided",
} satisfies Record<CompanySizeBand, string>;

export const SIZE_BAND_RANK = {
  enterprise: 4,
  midsize: 3,
  scaleup: 2,
  startup: 1,
  unknown: null,
} satisfies Record<CompanySizeBand, number | null>;
