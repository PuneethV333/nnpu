import React, { useState } from 'react';
import { Text, View } from 'react-native';
import {
  BottomSheet,
  FieldLabel,
  PrimaryButton,
} from '@/components/ui/Primitives';
import { ChoiceChips } from '@/components/ui/ChoiceChips';
import type {
  EditorCombination,
  EditorSubject,
  PeriodView,
  SecondLanguage,
  WeekDay,
} from '@/src/types/timeTable';

export type OptionDraft = {
  subjectId: string;
  teacherId: string | null;
  combinationId: string | null;
  language: SecondLanguage | null;
};

const LANGUAGES: SecondLanguage[] = ['Kannada', 'Hindi', 'Sanskrit'];

const DAY_LABELS: Record<WeekDay, string> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
};

/**
 * One option in a timetable cell: subject + one of its teachers, with optional
 * combination and second language. Adding a second option to the same cell is
 * how parallel groups are expressed.
 */
const OptionFormSheet = ({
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
    // mirror that here so the admin does not have to tap the obvious choice.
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

  const subjectOptions: { value: string; label: string }[] = subjects.map((s) => ({
    value: s.subjectId,
    label: s.name,
  }));

  const teacherOptions: { value: string | null; label: string }[] = subject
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
    ...LANGUAGES.map((lang) => ({ value: lang, label: lang })),
  ];

  return (
    <BottomSheet
      title={initial ? 'Edit option' : 'Add option'}
      subtitle={`${sectionName} · ${DAY_LABELS[day]} · Period ${period.order} (${period.startTime}–${period.endTime})`}
      onClose={onClose}
    >
      <Text className="text-xs text-gray-500 leading-4 mb-4">
        Add a second option in the same period for parallel electives or
        second-language groups. Two options in one cell must differ in
        combination or language.
      </Text>

      <FieldLabel>Subject</FieldLabel>
      <View className="mb-4">
        <ChoiceChips
          options={subjectOptions}
          value={subjectId}
          onChange={selectSubject}
        />
      </View>

      {subject ? (
        <>
          <FieldLabel>Teacher</FieldLabel>
          {subject.teachers.length === 0 ? (
            <Text className="text-xs text-amber-700 leading-4 mb-4">
              No teacher is assigned to {subject.name} in this section. You can
              save this option without a teacher, or assign one in College →
              Staffing.
            </Text>
          ) : (
            <View className="mb-4">
              <ChoiceChips
                options={teacherOptions}
                value={teacherId}
                onChange={(next) => {
                  setTeacherId(next);
                  setError(null);
                }}
              />
              {subject.teachers.length === 1 ? (
                <Text className="text-[11px] text-gray-400 mt-1.5">
                  The only teacher assigned to this subject was preselected.
                </Text>
              ) : null}
            </View>
          )}

          <FieldLabel>Combination (optional)</FieldLabel>
          <View className="mb-4">
            <ChoiceChips
              options={combinationOptions}
              value={combinationId}
              onChange={setCombinationId}
            />
          </View>

          <FieldLabel>Second language (optional)</FieldLabel>
          <View className="mb-4">
            <ChoiceChips
              options={languageOptions}
              value={language}
              onChange={setLanguage}
            />
          </View>
        </>
      ) : (
        <Text className="text-xs text-gray-400 mb-4">
          Pick a subject to choose its teacher, combination and language.
        </Text>
      )}

      {error ? (
        <Text className="text-xs text-red-600 mb-3 leading-4">{error}</Text>
      ) : null}

      <PrimaryButton
        label={initial ? 'Update option' : 'Add option'}
        icon="check"
        onPress={submit}
      />
      {initial && onRemove ? (
        <>
          <View className="h-2" />
          <PrimaryButton
            label="Remove option"
            tone="red"
            icon="trash-2"
            onPress={onRemove}
          />
        </>
      ) : null}
      <View className="h-2" />
      <PrimaryButton label="Cancel" tone="neutral" onPress={onClose} />
    </BottomSheet>
  );
};

export default OptionFormSheet;
