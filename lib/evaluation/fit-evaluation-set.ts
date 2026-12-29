import { classifySeniority } from "@/lib/domain/classify-seniority";
import { extractJobInsights } from "@/lib/domain/job-insights";
import {
  NO_MATCH_PREFERENCES,
  type JobInsightsForScoring,
  type ScorableJobV3,
  type ScoringProfile,
} from "@/lib/domain/scoring/rules-v3-types";

export type EvaluationJob = {
  id: string;
  track: string;
  band: number;
  levelStated: boolean;
  text: string;
  job: ScorableJobV3 & { id: string };
  insights: JobInsightsForScoring | null;
};

export type EvaluationProfile = {
  id: string;
  track: string;
  years: number;
  text: string;
  profile: ScoringProfile;
};

export type FitEvaluationSet = {
  profiles: EvaluationProfile[];
  jobs: EvaluationJob[];
};

type Track = { key: string; role: string; skills: readonly string[] };

type JobTemplate = {
  key: string;
  title: (role: string) => string;
  band: number;
  skillCount: number;
  salary: readonly [number, number] | null;
  signal: string;
  duties: string;
};

const TRACKS: readonly Track[] = [
  {
    key: "frontend",
    role: "Frontend Engineer",
    skills: ["React", "TypeScript", "CSS", "Next.js", "GraphQL", "Jest"],
  },
  {
    key: "backend",
    role: "Backend Engineer",
    skills: ["Node.js", "PostgreSQL", "Go", "Kafka", "Docker", "Redis"],
  },
  {
    key: "data",
    role: "Data Engineer",
    skills: ["Python", "SQL", "Airflow", "Apache Spark", "dbt", "Snowflake"],
  },
  {
    key: "devops",
    role: "DevOps Engineer",
    skills: ["AWS", "Terraform", "Kubernetes", "Linux", "Ansible", "Grafana"],
  },
  {
    key: "ios",
    role: "iOS Developer",
    skills: ["Swift", "SwiftUI", "Xcode", "Combine", "Core Data", "UIKit"],
  },
  {
    key: "qa",
    role: "QA Engineer",
    skills: ["Selenium", "Cypress", "Playwright", "Postman", "Java", "JMeter"],
  },
];

const BAND = { junior: 1, mid: 2, senior: 3, lead: 4 } as const;

const JOB_TEMPLATES: readonly JobTemplate[] = [
  {
    key: "junior",
    title: (role) => `Junior ${role}`,
    band: BAND.junior,
    skillCount: 2,
    salary: [28000, 35000],
    signal: "This is a junior engineer role.",
    duties: "Learn from the team and ship small features.",
  },
  {
    key: "junior-low-pay",
    title: (role) => `Junior ${role}`,
    band: BAND.junior,
    skillCount: 2,
    salary: [22000, 25000],
    signal: "",
    duties: "Support the team with day to day tasks.",
  },
  {
    key: "mid-hinted",
    title: (role) => role,
    band: BAND.mid,
    skillCount: 3,
    salary: [45000, 60000],
    signal:
      "This is a mid-level engineer role. You will need 2+ years of experience.",
    duties: "Own features end to end with a product team.",
  },
  {
    key: "mid-titled",
    title: (role) => `Mid-level ${role}`,
    band: BAND.mid,
    skillCount: 3,
    salary: null,
    signal: "",
    duties: "Build and maintain services used every day.",
  },
  {
    key: "senior",
    title: (role) => `Senior ${role}`,
    band: BAND.senior,
    skillCount: 4,
    salary: [65000, 85000],
    signal: "You will need 5+ years of experience.",
    duties: "Design systems, review code and mentor engineers.",
  },
  {
    key: "senior-unpaid",
    title: (role) => `Senior ${role}`,
    band: BAND.senior,
    skillCount: 5,
    salary: null,
    signal: "",
    duties: "Shape the architecture and mentor engineers.",
  },
  {
    key: "senior-hinted",
    title: (role) => role,
    band: BAND.senior,
    skillCount: 5,
    salary: [70000, 90000],
    signal: "This is a senior engineer role.",
    duties: "Lead technical design across several teams.",
  },
  {
    key: "lead",
    title: (role) => `Lead ${role}`,
    band: BAND.lead,
    skillCount: 6,
    salary: [90000, 120000],
    signal: "You will need 8+ years of experience.",
    duties: "Lead the engineering team, set direction and hire.",
  },
  {
    key: "principal",
    title: (role) => `Principal ${role}`,
    band: BAND.lead,
    skillCount: 6,
    salary: null,
    signal: "",
    duties: "Set technical strategy across the organisation.",
  },
  {
    key: "lead-unlabelled",
    title: (role) => role,
    band: BAND.lead,
    skillCount: 6,
    salary: null,
    signal: "",
    duties: "Lead a team of engineers, own the roadmap and hire.",
  },
];

const PROFILE_LEVELS: readonly { years: number; minimumPay: number }[] = [
  { years: 1, minimumPay: 30000 },
  { years: 3, minimumPay: 45000 },
  { years: 5, minimumPay: 60000 },
  { years: 8, minimumPay: 75000 },
  { years: 12, minimumPay: 90000 },
];

type Variant = {
  key: string;
  intro: string;
  outro: string;
  listedDaysAgo: number;
};

const VARIANTS: readonly Variant[] = [
  {
    key: "a",
    intro: "Join our product engineering group.",
    outro: "We offer flexible hours and a learning budget.",
    listedDaysAgo: 2,
  },
  {
    key: "b",
    intro: "We are a growing UK software company.",
    outro: "You will work closely with design, product and data colleagues.",
    listedDaysAgo: 12,
  },
];

const BASE_SKILL_COUNT = 2;
const SKILLS_PER_LEVEL = 1;
const DAY_MS = 24 * 60 * 60 * 1000;

function toIsoMonth(date: Date): string {
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${date.getUTCFullYear()}-${month}-01`;
}

function yearsBefore(now: Date, years: number): Date {
  const start = new Date(now);
  start.setUTCFullYear(now.getUTCFullYear() - years);
  return start;
}

function describe(
  template: JobTemplate,
  variant: Variant,
  skills: readonly string[],
): string {
  return [
    `${variant.intro} ${template.duties} ${template.signal}`.trim(),
    "",
    "What you'll need:",
    ...skills.map((skill) => `- ${skill}`),
    variant.outro,
  ].join("\n");
}

function buildJob(
  track: Track,
  template: JobTemplate,
  variant: Variant,
  now: Date,
): EvaluationJob {
  const id = `${track.key}-${template.key}-${variant.key}`;
  const title = template.title(track.role);
  const skills = track.skills.slice(0, template.skillCount);
  const description = describe(template, variant, skills);
  const insights = extractJobInsights(description);
  const seniority = classifySeniority(title);
  const listedAt = new Date(now.getTime() - variant.listedDaysAgo * DAY_MS);
  return {
    id,
    track: track.key,
    band: template.band,
    levelStated:
      seniority !== "unknown" ||
      insights.seniorityHint !== null ||
      insights.minYearsRequired !== null,
    text: `${title}\nRemote, UK\n\n${description}`,
    job: {
      id,
      title,
      seniority,
      locationScope: "remote_uk_eligible",
      locationPlaces: [],
      locationText: "Remote, UK",
      workMode: "remote",
      salaryMin: template.salary?.[0] ?? null,
      salaryMax: template.salary?.[1] ?? null,
      salaryCurrency: template.salary ? "GBP" : null,
      salaryPeriod: template.salary ? "year" : null,
      description,
      postedAt: listedAt,
      firstSeenAt: listedAt,
      jobLocationKeys: [],
      employmentType: "unknown",
      employer: null,
    },
    insights: {
      requiredSkills: insights.requiredSkills,
      niceToHaveSkills: insights.niceToHaveSkills,
      minYearsRequired: insights.minYearsRequired,
      seniorityHint: insights.seniorityHint,
      companyValues: [],
      benefits: [],
    },
  };
}

function buildProfile(
  track: Track,
  level: { years: number; minimumPay: number },
  levelIndex: number,
  now: Date,
): EvaluationProfile {
  const skills = track.skills.slice(
    0,
    BASE_SKILL_COUNT + levelIndex * SKILLS_PER_LEVEL,
  );
  return {
    id: `${track.key}-${level.years}`,
    track: track.key,
    years: level.years,
    text: `${track.role}\nSkills: ${skills.join(", ")}`,
    profile: {
      targetRoles: [track.role],
      minimumPay: level.minimumPay,
      payCurrency: "GBP",
      payPeriod: "year",
      homeTownKey: null,
      maxDistanceMiles: null,
      willingToRelocate: true,
      workModes: ["remote", "hybrid"],
      experiences: [
        {
          title: track.role,
          startMonth: toIsoMonth(yearsBefore(now, level.years)),
          endMonth: null,
          isCurrent: true,
          skills,
        },
      ],
      projects: [],
      extraSkills: [],
      ...NO_MATCH_PREFERENCES,
    },
  };
}

export function buildFitEvaluationSet(now: Date): FitEvaluationSet {
  const profiles: EvaluationProfile[] = [];
  const jobs: EvaluationJob[] = [];
  for (const track of TRACKS) {
    for (const template of JOB_TEMPLATES) {
      for (const variant of VARIANTS) {
        jobs.push(buildJob(track, template, variant, now));
      }
    }
    for (let index = 0; index < PROFILE_LEVELS.length; index++) {
      profiles.push(buildProfile(track, PROFILE_LEVELS[index], index, now));
    }
  }
  return { profiles, jobs };
}
