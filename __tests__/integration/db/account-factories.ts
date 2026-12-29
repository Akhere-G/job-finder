import { composeFactory, defineFactory } from "@praha/drizzle-factory";
import { users } from "../../../db/auth-schema";
import { profiles } from "../../../db/profile-schema";

const schema = { users, profiles };

const FIXED_TIME = new Date("2026-01-01T00:00:00.000Z");
const UUID_PREFIX = "00000000-0000-4000-8000-";
const UUID_SUFFIX_LENGTH = 12;

function sequenceUuid(sequence: number): string {
  return `${UUID_PREFIX}${String(sequence).padStart(UUID_SUFFIX_LENGTH, "0")}`;
}

const usersFactory = defineFactory({
  schema,
  table: "users",
  resolver: ({ sequence }) => ({
    id: sequenceUuid(sequence),
    name: `User ${sequence}`,
    email: `user-${sequence}@example.com`,
    emailVerified: false,
    image: null,
    firstName: null,
    lastName: null,
    emailDigestsEnabled: false,
    checkInDueAt: null,
    createdAt: FIXED_TIME,
    updatedAt: FIXED_TIME,
  }),
});

const profilesFactory = defineFactory({
  schema,
  table: "profiles",
  resolver: ({ use: related }) => ({
    userId: () =>
      related(usersFactory)
        .create()
        .then((user) => user.id),
    summary: null,
    skills: [],
    yearsExperience: null,
    version: 1,
    timezone: "Europe/London",
    onboardedAt: null,
    targetRoles: [],
    minimumPay: null,
    payCurrency: null,
    payPeriod: null,
    homeTownKey: null,
    maxDistanceMiles: null,
    willingToRelocate: false,
    workModes: [],
    extraSkills: [],
    desiredSectors: [],
    unwantedSectors: [],
    companyValues: [],
    companySizes: [],
    needsVisaSponsorship: false,
    employmentTypes: [],
    embeddingInputHash: null,
    embedding: null,
    embeddedInputHash: null,
    embeddingModel: null,
    embeddedAt: null,
    createdAt: FIXED_TIME,
    updatedAt: FIXED_TIME,
  }),
});

export const accountFactories = composeFactory({
  users: usersFactory,
  profiles: profilesFactory,
});
