/**
 * The subjects a student actually takes in a PU programme.
 *
 * A PU student has six subjects: the four subjects of their combination,
 * English, and their second language (Kannada / Hindi / Sanskrit). Sections
 * hold students from more than one combination and language, so a section's
 * subject list is a superset of any one student's — it must never be used to
 * decide which marks, pending assessments or subject comparisons a student
 * sees.
 *
 * Combination rows carry their subjects only inside the display `name` (and
 * even there "Maths" vs "Mathematics" differs), so the mapping lives here as
 * code-level data alongside the other combination code tables.
 */
export const COMBINATION_SUBJECTS: Record<string, readonly string[]> = {
  PCMB: ['Physics', 'Chemistry', 'Mathematics', 'Biology'],
  PCMC: ['Physics', 'Chemistry', 'Mathematics', 'Computer Science'],
  CEBA: ['Commerce', 'Economics', 'Business Studies', 'Accountancy'],
  SEBA: ['Statistics', 'Economics', 'Business Studies', 'Accountancy'],
};

export const COMMON_STUDENT_SUBJECTS: readonly string[] = ['English'];

/**
 * Returns the set of subject names a student is enrolled in, or `null` when
 * the combination is absent/unknown (callers then fall back to not filtering,
 * so an unmapped future combination does not hide every subject).
 */
export const studentSubjectNames = (
  combinationCode: string | null | undefined,
  language?: string | null,
): Set<string> | null => {
  if (!combinationCode) return null;

  const subjects = COMBINATION_SUBJECTS[combinationCode.toUpperCase()];
  if (!subjects) return null;

  const allowed = new Set<string>([...subjects, ...COMMON_STUDENT_SUBJECTS]);
  if (language) allowed.add(language);
  return allowed;
};
