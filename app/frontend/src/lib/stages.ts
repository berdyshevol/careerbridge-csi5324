// The stages of an application (domain model, ApplicationStatus) as the screens name them.
// The first four are active and count toward the applicant's limit (BR-4).
export const STAGES = ["Applied", "Screening", "Interview", "Offer"] as const;
export type Stage = (typeof STAGES)[number];

export const isActiveStage = (stage: string) => (STAGES as readonly string[]).includes(stage);

const CLOSED_STAGES = ["Hired", "Rejected", "Withdrawn", "Offer Declined"] as const;
export const ALL_STAGES = [...STAGES, ...CLOSED_STAGES] as const;
export type ApplicationStage = (typeof ALL_STAGES)[number];

// The pipeline is fixed (BR-8): from Interview the next step is an offer or a rejection, which other tickets build
export const NEXT_STAGE: Partial<Record<ApplicationStage, "Screening" | "Interview">> = {
  Applied: "Screening",
  Screening: "Interview",
};
