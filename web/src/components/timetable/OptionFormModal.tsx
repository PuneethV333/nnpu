import { useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import {
  DAY_LABELS,
  SECOND_LANGUAGES,
  type OptionDraft,
} from '@/lib/timeTable';
import type { SecondLanguage } from '@/types/enrollment';
import type {
  EditorCombination,
  EditorSubject,
  PeriodView,
  WeekDay,
} from '@/types/timeTable';
import {
  Button,
  ChoiceChips,
  FieldLabel,
} from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';

/**
 * One option in a timetable cell: subject + one of its teachers, with optional
 * combination and second language. Adding a second option to the same cell is
 * how parallel groups are expressed.
 */
export const OptionFormModal = ({
  sectionName,
  day,
  period,
  subjects,
  combinations,
  initial,
  onSave,
  onRemove,
  onClose,
}: {
  sectionName: string;
  day: WeekDay;
  period: PeriodView;
  subjects: EditorSubject[];
  combinations: EditorCombination[];
  initial?: OptionDraft;
  onSave: (option: OptionDraft) => void;
  onRemove?: () => void;
  onClose: () => void;
}) => {
  const [subjectId, setSubjectId] = useState(initial?.subjectId ?? '');
  const [teacherId, setTeacherId] = useState<string | null>(() => {
    if (initial?.teacherId) return initial.teacherId;
    const initialSubject = subjects.find(
      (s) => s.subjectId === initial?.subjectId,
    );
    return initialSubject && initialSubject.teachers.length === 1
      ? initialSubject.teachers[0].id
      : null;
  });
  const [combinationId, setCombinationId] = useState<string | null>(
    initial?.combinationId ?? null,
  );
  const [language, setLanguage] = useState<SecondLanguage | null>(
    initial?.language ?? null,
  );
  const [error, setError] = useState<string | null>(null);

  const subject = subjects.find((s) => s.subjectId === subjectId) ?? null;

  const selectSubject = (nextId: string) => {
    setSubjectId(nextId);
    setError(null);
    const next = subjects.find((s) => s.subjectId === nextId);
    // The backend preselects the only teacher of a single-teacher subject;
    // mirror that here so the admin does not have to click the obvious choice.
    if (next && next.teachers.length === 1) {
      setTeacherId(next.teachers[0].id);
    } else {
      setTeacherId(null);
    }
  };

  const submit = () => {
    if (!subject) {
      setError('Choose a subject for this option.');
      return;
    }
    if (subject.teachers.length > 0) {
      const validTeacher =
        teacherId !== null &&
        subject.teachers.some((teacher) => teacher.id === teacherId);
      if (!validTeacher) {
        setError('Choose a teacher for this subject.');
        return;
      }
    }
    onSave({
      subjectId: subject.subjectId,
      teacherId: subject.teachers.length === 0 ? null : teacherId,
      combinationId,
      language,
    });
  };

  const subjectOptions = subjects.map((s) => ({
    value: s.subjectId,
    label: s.name,
  }));

  const teacherOptions = subject
    ? subject.teachers.map((t) => ({
        value: t.id,
        label: t.name ?? 'Unnamed teacher',
      }))
    : [];

  const combinationOptions: { value: string | null; label: string }[] = [
    { value: null, label: 'Common to all' },
    ...combinations.map((c) => ({
      value: c.id,
      label: `${c.code} · ${c.name}`,
    })),
  ];

  const languageOptions: { value: SecondLanguage | null; label: string }[] = [
    { value: null, label: 'None' },
    ...SECOND_LANGUAGES.map((lang) => ({ value: lang, label: lang })),
  ];

  return (
    <Modal
      open
      onClose={onClose}
      title={initial ? 'Edit option' : 'Add option'}
      subtitle={`${sectionName} · ${DAY_LABELS[day]} · Period ${period.order} (${period.startTime}–${period.endTime})`}
      size="md"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          {initial && onRemove ? (
            <Button variant="danger" icon={Trash2} onClick={onRemove}>
              Remove option
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={Check} onClick={submit}>
            {initial ? 'Update option' : 'Add option'}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-xs leading-5 text-muted-foreground">
          Add a second option in the same period for parallel electives or
          second-language groups. Two options in one cell must differ in
          combination or language.
        </p>

        <div>
          <FieldLabel>Subject</FieldLabel>
          <ChoiceChips
            options={subjectOptions}
            value={subjectId}
            onChange={selectSubject}
          />
        </div>

        {subject ? (
          <>
            <div>
              <FieldLabel>Teacher</FieldLabel>
              {subject.teachers.length === 0 ? (
                <p className="text-xs leading-5 text-[#92400E]">
                  No teacher is assigned to {subject.name} in this section. You
                  can save this option without a teacher, or assign one in
                  College → Staffing.
                </p>
              ) : (
                <>
                  <ChoiceChips
                    options={teacherOptions}
                    value={teacherId}
                    onChange={(next) => {
                      setTeacherId(next);
                      setError(null);
                    }}
                  />
                  {subject.teachers.length === 1 ? (
                    <p className="mt-1.5 text-[11px] text-subtle">
                      The only teacher assigned to this subject was preselected.
                    </p>
                  ) : null}
                </>
              )}
            </div>

            <div>
              <FieldLabel>Combination (optional)</FieldLabel>
              <ChoiceChips
                options={combinationOptions}
                value={combinationId}
                onChange={setCombinationId}
              />
            </div>

            <div>
              <FieldLabel>Second language (optional)</FieldLabel>
              <ChoiceChips
                options={languageOptions}
                value={language}
                onChange={setLanguage}
              />
            </div>
          </>
        ) : (
          <p className="text-xs text-subtle">
            Pick a subject to choose its teacher, combination and language.
          </p>
        )}

        {error ? (
          <p role="alert" className="text-xs leading-4 text-destructive-strong">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
};
