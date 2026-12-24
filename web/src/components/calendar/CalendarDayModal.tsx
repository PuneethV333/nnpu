import { useState } from 'react';
import { Check } from 'lucide-react';
import { DAY_TYPES, DAY_TYPE_COLOR } from '@/lib/dayType';
import type { DayType } from '@/types/calendar';
import { Button, FieldLabel, Input } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';

export const CalendarDayModal = ({
  dateLabel,
  initialType,
  initialLabel,
  onApply,
  onClose,
}: {
  dateLabel: string;
  initialType: DayType;
  initialLabel: string | null;
  onApply: (type: DayType, label: string | null) => void;
  onClose: () => void;
}) => {
  const [selectedType, setSelectedType] = useState<DayType>(initialType);
  const [label, setLabel] = useState(initialLabel ?? '');

  const submit = () => {
    const trimmed = label.trim();
    onApply(selectedType, trimmed.length > 0 ? trimmed : null);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Edit day"
      subtitle={dateLabel}
      size="md"
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={Check} className="flex-1" onClick={submit}>
            Apply
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <FieldLabel>Day type</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {DAY_TYPES.map((type) => {
              const active = type === selectedType;
              const color = DAY_TYPE_COLOR[type];
              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedType(type)}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-[13px] font-semibold transition"
                  style={{
                    backgroundColor: active ? color : '#FFFFFF',
                    borderColor: active ? color : '#E5E7EB',
                    color: active ? '#FFFFFF' : '#374151',
                  }}
                >
                  {!active ? (
                    <span
                      aria-hidden="true"
                      className="size-2 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                  ) : null}
                  {type}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="calendar-day-label">Label (optional)</FieldLabel>
          <Input
            id="calendar-day-label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Independence Day"
            maxLength={100}
          />
        </div>

        <p className="text-xs leading-5 text-subtle">
          Changes are held locally until you save the year. Turning a Working
          day into a non-Working day is rejected if attendance was already
          marked on it.
        </p>
      </div>
    </Modal>
  );
};
