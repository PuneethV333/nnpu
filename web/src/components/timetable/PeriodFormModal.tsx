import { useState } from 'react';
import { Check } from 'lucide-react';
import { useCreatePeriod, useUpdatePeriod } from '@/hooks/useTimeTable';
import { useToast } from '@/hooks/useToast';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import type { PeriodView, Stream } from '@/types/timeTable';
import { Button, FieldLabel, Input } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';

const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

const suggestOrder = (periods: PeriodView[], stream: Stream): number => {
  const min = stream === 'Science' ? 1 : 11;
  const max = stream === 'Science' ? 8 : 18;
  const used = new Set(periods.map((p) => p.order));
  for (let order = min; order <= max; order++) {
    if (!used.has(order)) return order;
  }
  return Math.max(min, ...periods.map((p) => p.order + 1));
};

/**
 * Add or edit one period in the selected stream. The stream itself is fixed to
 * the screen's segmented control, so moving a period between streams (which
 * the server refuses once any slot uses it) cannot happen by accident here.
 */
export const PeriodFormModal = ({
  stream,
  initial,
  existingPeriods,
  onClose,
}: {
  stream: Stream;
  initial: PeriodView | null;
  existingPeriods: PeriodView[];
  onClose: () => void;
}) => {
  const { mutate: create, isPending: creating } = useCreatePeriod();
  const { mutate: update, isPending: updating } = useUpdatePeriod();
  const { showToast } = useToast();
  const saving = creating || updating;

  const [orderText, setOrderText] = useState(() =>
    String(initial?.order ?? suggestOrder(existingPeriods, stream)),
  );
  const [startTime, setStartTime] = useState(initial?.startTime ?? '08:00');
  const [endTime, setEndTime] = useState(initial?.endTime ?? '08:45');
  const [isBreak, setIsBreak] = useState(initial?.isBreak ?? false);
  const [label, setLabel] = useState(initial?.label ?? '');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (saving) return;
    setError(null);

    const trimmedOrder = orderText.trim();
    const order = Number(trimmedOrder);
    if (!trimmedOrder || !Number.isInteger(order) || order < 1) {
      setError('Order must be a whole number of 1 or higher.');
      return;
    }
    if (!HH_MM.test(startTime) || !HH_MM.test(endTime)) {
      setError('Pick both a start time and an end time.');
      return;
    }
    if (startTime >= endTime) {
      setError('Start time must be earlier than end time.');
      return;
    }

    const trimmedLabel = label.trim();
    const common = {
      order,
      startTime,
      endTime,
      isBreak,
      label: trimmedLabel.length > 0 ? trimmedLabel : null,
    };

    const onError = (err: unknown) =>
      setError(friendlyErrorMessage(err, 'Could not save the period.'));
    const onSuccess = () => {
      showToast({
        tone: 'success',
        title: initial ? 'Period updated' : 'Period added',
        message: `${stream} · Period ${order}`,
      });
      onClose();
    };

    if (initial) {
      update({ id: initial.id, body: common }, { onSuccess, onError });
    } else {
      create({ stream, ...common }, { onSuccess, onError });
    }
  };

  return (
    <Modal
      open
      onClose={() => !saving && onClose()}
      title={initial ? 'Edit period' : 'Add period'}
      subtitle={`${stream} stream`}
      size="md"
      footer={
        <div className="flex gap-2">
          <Button
            variant="secondary"
            className="flex-1"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            icon={Check}
            className="flex-1"
            onClick={submit}
            loading={saving}
          >
            {initial ? 'Save period' : 'Add period'}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <FieldLabel htmlFor="period-order">Order</FieldLabel>
          <Input
            id="period-order"
            inputMode="numeric"
            value={orderText}
            onChange={(e) => {
              setOrderText(e.target.value);
              setError(null);
            }}
            placeholder={stream === 'Science' ? '1' : '11'}
          />
          <div className="mt-2 rounded-xl border border-[#DBEAFE] bg-accent-soft px-3 py-2">
            <p className="text-xs leading-4 text-[#1E40AF]">
              Order is unique across BOTH streams. Science uses 1–8, Commerce
              uses 11–18. A duplicate order is rejected by the server with an
              explanation.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="period-start">Start time</FieldLabel>
            <Input
              id="period-start"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="period-end">End time</FieldLabel>
            <Input
              id="period-end"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
            />
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-primary">
              Break period
            </span>
            <span className="mt-0.5 block text-xs text-subtle">
              Breaks are shown in the timetable grid but cannot hold a class.
            </span>
          </span>
          <input
            type="checkbox"
            checked={isBreak}
            onChange={(e) => setIsBreak(e.target.checked)}
            className="size-5 shrink-0 accent-[#2563EB]"
          />
        </label>

        <div>
          <FieldLabel htmlFor="period-label">
            {isBreak ? 'Break label (optional)' : 'Label (optional)'}
          </FieldLabel>
          <Input
            id="period-label"
            value={label}
            onChange={(e) => {
              setLabel(e.target.value);
              setError(null);
            }}
            placeholder={isBreak ? 'e.g. Lunch Break' : 'Optional note'}
            maxLength={100}
          />
        </div>

        {error ? (
          <p role="alert" className="text-xs leading-4 text-destructive-strong">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
};
