import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useCreateAssessment } from '@/hooks/useMarks';
import {
  ASSESSMENT_CATEGORIES,
  ASSESSMENT_CATEGORY_LABELS,
  type AssessmentCategory,
} from '@/types/marks';
import {
  Banner,
  Button,
  ChoiceChips,
  FieldLabel,
  Input,
} from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';
import { errorMessage } from '@/lib/errorMessage';

/**
 * Creates an assessment for one section + subject.
 *
 * `date` is optional and left out of the request when blank, so an assessment
 * the school never scheduled does not silently acquire today's date.
 */
export const CreateAssessmentModal = ({
  sectionId,
  sectionName,
  subjectId,
  subjectName,
  hasPractical,
  onClose,
  onCreated,
}: {
  sectionId: string;
  sectionName: string;
  subjectId: string;
  subjectName: string;
  hasPractical: boolean;
  onClose: () => void;
  onCreated?: (assessmentId: string) => void;
}) => {
  const createAssessment = useCreateAssessment();

  const [name, setName] = useState('');
  const [category, setCategory] = useState<AssessmentCategory>('UnitTest');
  const [maxMarks, setMaxMarks] = useState('');
  const [date, setDate] = useState('');
  const [error, setError] = useState<string | null>(null);

  // The backend refuses FinalPractical for a subject without a practical
  // component, so it is not offered rather than failing on submit.
  const categories = hasPractical
    ? ASSESSMENT_CATEGORIES
    : ASSESSMENT_CATEGORIES.filter((value) => value !== 'FinalPractical');

  const parsedMax = Number(maxMarks);
  const maxInvalid =
    maxMarks !== '' && (!Number.isInteger(parsedMax) || parsedMax < 1);
  const canSubmit =
    name.trim().length > 0 && maxMarks !== '' && !maxInvalid;

  const submit = () => {
    if (!canSubmit || createAssessment.isPending) return;
    setError(null);

    createAssessment.mutate(
      {
        name: name.trim(),
        category,
        subjectId,
        sectionId,
        maxMarks: parsedMax,
        ...(date ? { date } : {}),
      },
      {
        onSuccess: (created) => {
          onCreated?.(created.id);
          onClose();
        },
        onError: (err) =>
          setError(errorMessage(err, "Couldn't create the assessment.")),
      },
    );
  };

  return (
    <Modal
      open
      onClose={() => !createAssessment.isPending && onClose()}
      title="New assessment"
      subtitle={`${subjectName} · ${sectionName}`}
      footer={
        <div className="flex gap-2">
          <Button
            variant="secondary"
            className="flex-1"
            disabled={createAssessment.isPending}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="create-assessment-form"
            className="flex-1"
            icon={Plus}
            loading={createAssessment.isPending}
            disabled={!canSubmit}
          >
            Create
          </Button>
        </div>
      }
    >
      <form
        id="create-assessment-form"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="space-y-4"
      >
        <div>
          <FieldLabel htmlFor="assessment-name">Name</FieldLabel>
          <Input
            id="assessment-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Unit Test 1"
            maxLength={120}
            autoFocus
          />
        </div>

        <div>
          <span
            id="assessment-category-label"
            className="mb-1.5 block text-xs font-semibold tracking-wide text-subtle uppercase"
          >
            Category
          </span>
          <div
            role="group"
            aria-labelledby="assessment-category-label"
          >
            <ChoiceChips
              options={categories.map((value) => ({
                value,
                label: ASSESSMENT_CATEGORY_LABELS[value],
              }))}
              value={category}
              onChange={setCategory}
              disabled={createAssessment.isPending}
            />
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="assessment-max-marks">Maximum marks</FieldLabel>
          <Input
            id="assessment-max-marks"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            value={maxMarks}
            onChange={(event) => setMaxMarks(event.target.value)}
            placeholder="25"
            aria-invalid={maxInvalid || undefined}
          />
          {maxInvalid ? (
            <p className="mt-1.5 text-xs text-destructive-strong">
              Marks must be a whole number of at least 1.
            </p>
          ) : null}
        </div>

        <div>
          <FieldLabel htmlFor="assessment-date">Date (optional)</FieldLabel>
          <Input
            id="assessment-date"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </div>

        {error ? (
          <Banner tone="danger" title="Couldn't create the assessment">
            {error}
          </Banner>
        ) : null}
      </form>
    </Modal>
  );
};
