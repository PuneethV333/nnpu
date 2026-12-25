import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Image as ImageIcon, Send, Trash2, Check } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import {
  useCreateAnnouncement,
  useUpdateAnnouncement,
} from '@/hooks/useAnnouncements';
import { useGetAllSections } from '@/hooks/useSections';
import { cloudinaryConfig } from '@/lib/env';
import { errorMessage } from '@/lib/errorMessage';
import {
  ANNOUNCEMENT_TYPE_ORDER,
  AUDIENCE_COPY,
  AUDIENCE_ORDER,
  ANNOUNCEMENT_TYPE_COPY,
} from '@/lib/announcementType';
import {
  ANNOUNCEMENT_BODY_MAX_LENGTH,
  type AnnouncementAudience,
  type AnnouncementType,
  type CreateAnnouncementBody,
  type LatestAnnouncement,
  type UpdateAnnouncementBody,
} from '@/types/announcement';
import {
  Banner,
  Button,
  ChoiceChips,
  FieldLabel,
  Input,
  Textarea,
} from '@/components/ui/Primitives';
import { SectionPicker } from '@/components/ui/SectionPicker';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/lib/cn';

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

const Toggle = ({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint: string;
}) => (
  <div className="mb-4 flex items-center justify-between gap-3">
    <div className="min-w-0">
      <p className="text-sm font-medium text-primary">{label}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-7 w-12 shrink-0 rounded-full border transition',
        checked ? 'border-accent bg-accent' : 'border-border bg-muted',
      )}
    >
      <span
        className={cn(
          'absolute top-0.5 size-5 rounded-full bg-white shadow transition-all',
          checked ? 'left-[26px]' : 'left-0.5',
        )}
      />
    </button>
  </div>
);

export const AnnouncementFormModal = ({
  initial = null,
  onClose,
}: {
  initial?: LatestAnnouncement | null;
  onClose: () => void;
}) => {
  const isEdit = !!initial;
  const { user } = useAuth();
  const { showToast } = useToast();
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
  const [isPinned, setIsPinned] = useState(initial?.isPinned ?? false);
  const [pinTouched, setPinTouched] = useState(false);
  const initialExamEndDate = initial?.examEndsAt
    ? ymdFromIso(initial.examEndsAt)
    : '';
  const [examEndDate, setExamEndDate] = useState(initialExamEndDate);
  const existingImageUrl = initial?.imageUrl ?? null;
  const [pickedImage, setPickedImage] = useState<File | null>(null);
  const [imageRemoved, setImageRemoved] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const libraryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const previewImageUri = useMemo(() => {
    if (pickedImage) return URL.createObjectURL(pickedImage);
    if (imageRemoved) return null;
    return existingImageUrl;
  }, [pickedImage, imageRemoved, existingImageUrl]);

  useEffect(
    () => () => {
      if (pickedImage && previewImageUri) URL.revokeObjectURL(previewImageUri);
    },
    [pickedImage, previewImageUri],
  );

  const isExam = type === 'Exam';
  const needsSection = rescope && audience === 'Section';
  const trimmedTitle = title.trim();
  const trimmedBody = body.trim();
  const bodyOverLimit = body.length > ANNOUNCEMENT_BODY_MAX_LENGTH;
  const bodyChanged = !initial || body !== initial.body;
  const examEndIso = examEndDate ? endOfDayIso(examEndDate) : '';
  const mustProvideFutureExamDate =
    isExam &&
    (!isEdit || initial?.type !== 'Exam' || examEndDate !== initialExamEndDate);
  const examDateValid =
    !mustProvideFutureExamDate ||
    (!!examEndIso && new Date(examEndIso).getTime() > new Date().getTime());
  const valid =
    trimmedTitle.length > 0 &&
    trimmedBody.length > 0 &&
    (!bodyChanged || !bodyOverLimit) &&
    examDateValid &&
    (!needsSection || !!sectionId);

  const onFilePicked = (file: File | undefined) => {
    if (!file) return;
    if (!cloudinaryConfig.cloudName || !cloudinaryConfig.uploadPreset) {
      setFormError(
        'Image uploads are not set up in this build. Ask an admin to configure Cloudinary.',
      );
      return;
    }
    setFormError(null);
    setPickedImage(file);
    setImageRemoved(false);
  };

  const clearImage = () => {
    setPickedImage(null);
    if (existingImageUrl) setImageRemoved(true);
  };

  const submit = () => {
    if (!valid || saving) return;
    setFormError(null);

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
      create.mutate(
        { body: payload, image: pickedImage },
        {
          onSuccess: () => {
            showToast({
              tone: 'success',
              title: 'Announcement posted',
              message: trimmedTitle,
            });
            onClose();
          },
          onError: (err) => setFormError(errorMessage(err, 'Could not post')),
        },
      );
      return;
    }

    const diff: UpdateAnnouncementBody = {};
    if (trimmedTitle !== initial.title) diff.title = trimmedTitle;
    if (trimmedBody !== initial.body) diff.body = trimmedBody;
    if (type !== initial.type) diff.type = type;
    if (isExam) {
      if (examEndIso && examEndDate !== initialExamEndDate) {
        diff.examEndsAt = examEndIso;
      }
    } else if (pinTouched) {
      diff.isPinned = isPinned;
    }
    if (rescope) {
      diff.audience = audience;
      if (audience === 'Section') diff.sectionId = sectionId;
    }

    const image =
      pickedImage ?? (imageRemoved && existingImageUrl ? null : undefined);
    if (Object.keys(diff).length === 0 && image === undefined) {
      onClose();
      return;
    }

    update.mutate(
      { id: initial.id, body: diff, image },
      {
        onSuccess: () => {
          showToast({
            tone: 'success',
            title: 'Announcement updated',
            message: trimmedTitle,
          });
          onClose();
        },
        onError: (err) => setFormError(errorMessage(err, 'Could not update')),
      },
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? 'Edit announcement' : 'New announcement'}
      size="lg"
      footer={
        <Button
          size="lg"
          className="w-full"
          icon={isEdit ? Check : Send}
          loading={saving}
          disabled={!valid}
          onClick={submit}
        >
          {isEdit ? 'Save changes' : 'Post announcement'}
        </Button>
      }
    >
      <div className="space-y-4">
        {formError ? <Banner tone="danger">{formError}</Banner> : null}

        <div>
          <FieldLabel htmlFor="announcement-title">Title</FieldLabel>
          <Input
            id="announcement-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Diwali holidays"
            maxLength={120}
          />
        </div>

        <div>
          <FieldLabel htmlFor="announcement-body">Message</FieldLabel>
          <Textarea
            id="announcement-body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write the announcement…"
            maxLength={ANNOUNCEMENT_BODY_MAX_LENGTH}
          />
          <p
            className={cn(
              'mt-1 text-right text-[11px]',
              bodyOverLimit ? 'text-destructive' : 'text-subtle',
            )}
          >
            {body.length}/{ANNOUNCEMENT_BODY_MAX_LENGTH}
          </p>
        </div>

        <div>
          <FieldLabel>Type</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {ANNOUNCEMENT_TYPE_ORDER.map((t) => {
              const active = t === type;
              const meta = ANNOUNCEMENT_TYPE_COPY[t];
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setType(t)}
                  className="rounded-full border px-3 py-1.5 text-sm font-medium transition"
                  style={{
                    backgroundColor: active ? meta.color : '#FFFFFF',
                    borderColor: active ? meta.color : '#E5E7EB',
                    color: active ? '#FFFFFF' : '#374151',
                  }}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>

        {isExam ? (
          <div>
            <FieldLabel htmlFor="announcement-exam-end">
              Exam ends on
            </FieldLabel>
            <Input
              id="announcement-exam-end"
              type="date"
              value={examEndDate}
              onChange={(e) => setExamEndDate(e.target.value)}
              aria-describedby="announcement-exam-hint"
            />
            <p
              id="announcement-exam-hint"
              className="mt-1.5 text-xs text-muted-foreground"
            >
              Exam announcements stay pinned until the exam ends, then unpin
              automatically.
            </p>
          </div>
        ) : null}

        <div>
          <FieldLabel>
            {isExam ? 'Exam timetable image (optional)' : 'Image (optional)'}
          </FieldLabel>
          <input
            ref={libraryInputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              onFilePicked(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => {
              onFilePicked(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {previewImageUri ? (
            <div>
              <img
                src={previewImageUri}
                alt="Announcement attachment preview"
                className="h-44 w-full rounded-xl border border-muted bg-muted object-contain"
              />
              <div className="mt-2 flex gap-2">
                <Button
                  variant="secondary"
                  className="flex-1"
                  icon={ImageIcon}
                  disabled={saving}
                  onClick={() => libraryInputRef.current?.click()}
                >
                  Replace
                </Button>
                <Button
                  variant="secondary"
                  className="flex-1 border-destructive-border bg-destructive-soft text-destructive-strong hover:bg-destructive-soft"
                  icon={Trash2}
                  disabled={saving}
                  onClick={clearImage}
                >
                  Remove
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex gap-2">
              <Button
                variant="secondary"
                className="flex-1"
                icon={ImageIcon}
                disabled={saving}
                onClick={() => libraryInputRef.current?.click()}
              >
                Choose image
              </Button>
              <Button
                variant="secondary"
                className="flex-1"
                icon={Camera}
                disabled={saving}
                onClick={() => cameraInputRef.current?.click()}
              >
                Take photo
              </Button>
            </div>
          )}
          <p className="mt-2 text-xs text-subtle">
            {isExam
              ? 'Optional — attach a photo or screenshot of the exam timetable.'
              : 'Optional image shown with this announcement.'}
          </p>
        </div>

        {isEdit ? (
          <Toggle
            checked={rescope}
            onChange={setRescope}
            label="Change who sees this"
            hint="Current audience isn't shown here. Turn on to set it again."
          />
        ) : null}

        {rescope ? (
          <>
            <div>
              <FieldLabel>Audience</FieldLabel>
              <ChoiceChips
                options={(hasSchool
                  ? AUDIENCE_ORDER
                  : AUDIENCE_ORDER.filter((a) => a !== 'School')
                ).map((a) => ({
                  value: a,
                  label: AUDIENCE_COPY[a].label,
                }))}
                value={audience}
                onChange={setAudience}
              />
              <p className="mt-2 text-xs text-subtle">
                {AUDIENCE_COPY[audience].hint}
                {!hasSchool
                  ? ' Your account has no college assigned, so College-wide posts are unavailable.'
                  : ''}
              </p>
            </div>

            {audience === 'Section' ? (
              <div>
                <FieldLabel>Section</FieldLabel>
                {!sections || sections.length === 0 ? (
                  <p className="text-sm text-subtle">No sections available.</p>
                ) : (
                  <SectionPicker
                    sections={sections}
                    selectedId={sectionId}
                    onSelect={setSectionId}
                  />
                )}
              </div>
            ) : null}
          </>
        ) : null}

        {!isExam ? (
          <Toggle
            checked={isPinned}
            onChange={(value) => {
              setIsPinned(value);
              setPinTouched(true);
            }}
            label="Pin to top"
            hint="Pinned posts stay above newer ones."
          />
        ) : null}
      </div>
    </Modal>
  );
};
