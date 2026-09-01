export type Situation = "idle" | "saturated" | "unsure";

export type LeadAnswers = {
  situation: Situation;
  sector: string;
  activities: string[];
  estimatedHours: number;
  guaranteesVoluntary: boolean;
  guaranteesAuthenticity: boolean;
};

export type FailReason = "volume" | "auth" | "voluntary" | "activities" | null;

export type ScoreResult = {
  fitScore: number;
  qualified: boolean;
  status: "qualified" | "waitlist";
  failReason: FailReason;
  hasVolume: boolean;
};

export function scoreLead(answers: LeadAnswers): ScoreResult {
  const hasVolume = answers.estimatedHours >= 100;
  const activitiesOk = answers.activities.length >= 1;

  let fit = 0;

  if (answers.situation === "saturated") fit += 12;
  else if (answers.situation === "idle") fit += 12;
  else fit += 8;

  if (answers.sector) fit += 8;

  const count = answers.activities.length;
  if (count >= 3) fit += 12;
  else if (count === 2) fit += 10;
  else if (count === 1) fit += 8;

  if (hasVolume) {
    if (answers.estimatedHours >= 400) fit += 28;
    else if (answers.estimatedHours >= 200) fit += 26;
    else fit += 24;
  } else if (answers.estimatedHours >= 40) {
    fit += 8;
  }

  if (answers.guaranteesVoluntary) fit += 20;
  if (answers.guaranteesAuthenticity) fit += 20;

  const fitScore = Math.min(100, fit);

  let failReason: FailReason = null;
  if (!answers.guaranteesVoluntary) failReason = "voluntary";
  else if (!answers.guaranteesAuthenticity) failReason = "auth";
  else if (!activitiesOk) failReason = "activities";
  else if (!hasVolume) failReason = "volume";

  const qualified =
    hasVolume &&
    answers.guaranteesVoluntary &&
    answers.guaranteesAuthenticity &&
    activitiesOk &&
    fitScore >= 90;

  return {
    fitScore,
    qualified,
    status: qualified ? "qualified" : "waitlist",
    failReason: qualified ? null : failReason,
    hasVolume,
  };
}
