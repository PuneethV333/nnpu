import React, { useState } from 'react';
import { Alert, Pressable, Switch, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '@/src/hooks/useAuth';
import {
  useCreateAnnouncement,
  useUpdateAnnouncement,
} from '@/src/hooks/useAnnouncement';
import { useGetAllSections } from '@/src/hooks/useSections';
import { ANNOUNCEMENT_BODY_MAX_LENGTH } from '@/src/types/announcement';
import type {
  AnnouncementAudience,
  AnnouncementType,
  CreateAnnouncementBody,
  Latest,
  UpdateAnnouncementBody,
} from '@/src/types/announcement';
import { errorMessage } from '@/src/libs/errorMessage';
import {
  BottomSheet,
  Field,
  FieldLabel,
  PrimaryButton,
} from '@/components/ui/Primitives';
import { DateField } from '@/components/ui/DateField';
import SectionChips from '@/components/ui/SectionChips';
import {
  AUDIENCE_COPY,
  AUDIENCE_ORDER,
  TYPE_COPY,
  TYPE_ORDER,
} from './announcementMeta';
import { colors } from '@/constants/theme';

type Props = {
  /** When set the sheet edits this post; otherwise it creates a new one. */
  initial?: Latest | null;
  onClose: () => void;
};

/**
 * The picker returns a local "YYYY-MM-DD"; an exam is over at the end of that
 * local day, not at UTC midnight (which would unpin on the morning of the last
 * exam day in IST). Convert that end-of-day instant to the ISO string the
 * server compares against.
 */
const endOfDayIso = (ymd: string): string => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59, 59, 999).toISOString();
};

const ymdFromIso = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
};

/**
 * Mounted only while open, so every field initialises fresh from `initial`
 * without a reset effect.
 *
 * Edit semantics follow `UpdateAnnouncementBody`: the read payload does not
 * carry audience / section / pinned, so they cannot be pre-filled. They are
 * only sent when the admin explicitly chooses to re-scope — and then
 * `audience` and `sectionId` always travel together, because the server
 * answers 400 to a lone `sectionId`.
 */
const AnnouncementForm = ({ initial = null, onClose }: Props) => {
  const isEdit = !!initial;
  const { user } = useAuth();
  const hasSchool = !!user?.school?.id;

  const { data: sections } = useGetAllSections();
  const create = useCreateAnnouncement();
  const update = useUpdateAnnouncement();
  const saving = create.isPending || update.isPending;

  const [title, setTitle] = useState(initial?.title ?? '');
  const [body, setBody] = useState(initial?.body ?? '');
  const [type, setType] = useState<AnnouncementType>(initial?.type ?? 'Normal');
  const [rescope, setRescope] = useState(!isEdit);
  const [audience, setAudience] = useState<AnnouncementAudience>(
    hasSchool ? 'School' : 'Global',
  );
  const [sectionId, setSectionId] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const initialExamEndDate = initial?.examEndsAt
    ? ymdFromIso(initial.examEndsAt)
    : '';
  const [examEndDate, setExamEndDate] = useState(initialExamEndDate);

  const isExam = type === 'Exam';
  const needsSection = rescope && audience === 'Section';
  const trimmedTitle = title.trim();
  const trimmedBody = body.trim();
  const bodyOverLimit = body.length > ANNOUNCEMENT_BODY_MAX_LENGTH;
  // An existing post may predate the cap. It can still be edited without
  // touching the body, since an unchanged body is not sent in the patch.
  const bodyChanged = !initial || body !== initial.body;
  const examEndIso = examEndDate ? endOfDayIso(examEndDate) : '';
  // A new Exam, a newly Exam-typed edit, or a changed exam date must end in the
  // future. Keeping an already-ended exam's date unchanged stays allowed so its
  // title/body can still be corrected.
  const mustProvideFutureExamDate =
    isExam &&
    (!isEdit ||
      initial?.type !== 'Exam' ||
      examEndDate !== initialExamEndDate);
  const examDateValid =
    !mustProvideFutureExamDate ||
    (!!examEndIso && new Date(examEndIso).getTime() > new Date().getTime());
  const valid =
    trimmedTitle.length > 0 &&
    trimmedBody.length > 0 &&
    (!bodyChanged || !bodyOverLimit) &&
    examDateValid &&
    (!needsSection || !!sectionId);

  const fail = (err: unknown) =>
    Alert.alert(isEdit ? 'Could not update' : 'Could not post', errorMessage(err));

  const submit = () => {
    if (!valid) return;

    if (!initial) {
      const payload: CreateAnnouncementBody = {
        title: trimmedTitle,
        body: trimmedBody,
        type,
        audience,
        isPinned: isExam ? true : isPinned,
        ...(isExam ? { examEndsAt: examEndIso } : {}),
        ...(audience === 'Section' ? { sectionId } : {}),
      };
      create.mutate(payload, { onSuccess: onClose, onError: fail });
      return;
    }

    const diff: UpdateAnnouncementBody = {};
    if (trimmedTitle !== initial.title) diff.title = trimmedTitle;
    if (trimmedBody !== initial.body) diff.body = trimmedBody;
    if (type !== initial.type) diff.type = type;
    if (isExam) {
      // The server derives pinned from `examEndsAt` for Exam posts, so only a
      // changed date needs to travel.
      if (examEndIso && examEndDate !== initialExamEndDate) {
        diff.examEndsAt = examEndIso;
      }
      if (rescope) {
        diff.audience = audience;
        if (audience === 'Section') diff.sectionId = sectionId;
      }
    } else if (rescope) {
      diff.audience = audience;
      diff.isPinned = isPinned;
      if (audience === 'Section') diff.sectionId = sectionId;
    }

    if (Object.keys(diff).length === 0) {
      onClose();
      return;
    }

    update.mutate({ id: initial.id, body: diff }, { onSuccess: onClose, onError: fail });
  };

  return (
    <BottomSheet title={isEdit ? 'Edit announcement' : 'New announcement'} onClose={onClose}>
      <Field
        label="Title"
        value={title}
        onChangeText={setTitle}
        placeholder="e.g. Diwali holidays"
        maxLength={120}
      />
      <Field
        label="Message"
        value={body}
        onChangeText={setBody}
        placeholder="Write the announcement…"
        multiline
        maxLength={ANNOUNCEMENT_BODY_MAX_LENGTH}
      />
      <Text
        className="text-[11px] text-right"
        style={{
          marginTop: -8,
          marginBottom: 16,
          color: bodyOverLimit ? '#DC2626' : '#9CA3AF',
        }}
      >
        {body.length}/{ANNOUNCEMENT_BODY_MAX_LENGTH}
      </Text>

      <FieldLabel>Type</FieldLabel>
      <View className="flex-row flex-wrap mb-4" style={{ gap: 8 }}>
        {TYPE_ORDER.map((t) => {
          const active = t === type;
          const meta = TYPE_COPY[t];
          return (
            <Pressable
              key={t}
              onPress={() => setType(t)}
              className="rounded-full px-3 py-1.5 border"
              style={{
                backgroundColor: active ? meta.color : '#FFFFFF',
                borderColor: active ? meta.color : '#E5E7EB',
              }}
            >
              <Text
                className="text-sm font-medium"
                style={{ color: active ? '#FFFFFF' : '#374151' }}
              >
                {meta.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {isExam ? (
        <>
          <DateField
            label="Exam ends on"
            value={examEndDate}
            onChange={setExamEndDate}
            placeholder="Last day of the exam"
            clearable={false}
          />
          <View
            className="flex-row items-center"
            style={{ gap: 6, marginTop: -6, marginBottom: 16 }}
          >
            <Feather name="map-pin" size={13} color={colors.accent} />
            <Text className="text-xs text-gray-500 flex-1">
              Exam announcements stay pinned until the exam ends, then unpin
              automatically.
            </Text>
          </View>
        </>
      ) : null}

      {isEdit ? (
        <View className="flex-row items-center justify-between mb-4">
          <View className="flex-1 pr-3">
            <Text className="text-sm font-medium text-gray-900">Change who sees this</Text>
            <Text className="text-xs text-gray-500 mt-0.5">
              Current audience isn&apos;t shown here. Turn on to set it again.
            </Text>
          </View>
          <Switch
            value={rescope}
            onValueChange={setRescope}
            trackColor={{ true: colors.accent, false: '#E5E7EB' }}
          />
        </View>
      ) : null}

      {rescope ? (
        <>
          <FieldLabel>Audience</FieldLabel>
          <View className="flex-row flex-wrap" style={{ gap: 8 }}>
            {(hasSchool
              ? AUDIENCE_ORDER
              : AUDIENCE_ORDER.filter((a) => a !== 'School')
            ).map((a) => {
              const active = a === audience;
              return (
                <Pressable
                  key={a}
                  onPress={() => setAudience(a)}
                  className="rounded-full px-3 py-1.5 border"
                  style={{
                    backgroundColor: active ? colors.accent : '#FFFFFF',
                    borderColor: active ? colors.accent : '#E5E7EB',
                  }}
                >
                  <Text
                    className="text-sm font-medium"
                    style={{ color: active ? '#FFFFFF' : '#374151' }}
                  >
                    {AUDIENCE_COPY[a].label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text className="text-xs text-gray-400 mt-2 mb-4">
            {AUDIENCE_COPY[audience].hint}
            {!hasSchool
              ? ' Your account has no school assigned, so School-wide posts are unavailable.'
              : ''}
          </Text>

          {audience === 'Section' ? (
            <View className="mb-4">
              <FieldLabel>Section</FieldLabel>
              {!sections || sections.length === 0 ? (
                <Text className="text-sm text-gray-400">No sections available.</Text>
              ) : (
                <SectionChips
                  sections={sections}
                  selectedIds={sectionId ? [sectionId] : []}
                  onToggle={setSectionId}
                />
              )}
            </View>
          ) : null}

          {!isExam ? (
            <View className="flex-row items-center justify-between mb-5">
              <View className="flex-1 pr-3">
                <Text className="text-sm font-medium text-gray-900">Pin to top</Text>
                <Text className="text-xs text-gray-500 mt-0.5">
                  Pinned posts stay above newer ones.
                </Text>
              </View>
              <Switch
                value={isPinned}
                onValueChange={setIsPinned}
                trackColor={{ true: colors.accent, false: '#E5E7EB' }}
              />
            </View>
          ) : (
            <View className="mb-2" />
          )}
        </>
      ) : (
        <View className="mb-2" />
      )}

      <PrimaryButton
        label={isEdit ? 'Save changes' : 'Post announcement'}
        icon={isEdit ? 'check' : 'send'}
        onPress={submit}
        loading={saving}
        disabled={!valid}
      />
    </BottomSheet>
  );
};

export default AnnouncementForm;
