export type JobSections = {
  responsibilities: string[];
  benefits: string[];
  applicationProcess: string[];
  companyValues: string[];
};

export type StoredJobSections = {
  [Section in keyof JobSections]: string[] | null;
};

export const NO_JOB_SECTIONS: JobSections = {
  responsibilities: [],
  benefits: [],
  applicationProcess: [],
  companyValues: [],
};

export function toJobSections(stored: StoredJobSections): JobSections {
  return {
    responsibilities: stored.responsibilities ?? [],
    benefits: stored.benefits ?? [],
    applicationProcess: stored.applicationProcess ?? [],
    companyValues: stored.companyValues ?? [],
  };
}
