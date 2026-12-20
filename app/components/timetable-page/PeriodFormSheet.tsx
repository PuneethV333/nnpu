import React, { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import {
  BottomSheet,
  Field,
  PrimaryButton,
} from '@/components/ui/Primitives';
import { TimeField } from '@/components/ui/TimeField';
import { useCreatePeriod, useUpdatePeriod } from '@/src/hooks/useTimeTable';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import type { PeriodView, Stream } from '@/src/types/timeTable';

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
const PeriodFormSheet = ({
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

    if (initial) {
      update(
        { id: initial.id, body: common },
        { onSuccess: onClose, onError },
      );
    } else {
      create({ stream, ...common }, { onSuccess: onClose, onError });
    }
  };

  return (
    <BottomSheet
      title={initial ? 'Edit period' : 'Add period'}
      subtitle={`${stream} stream`}
      onClose={onClose}
    >
      <Field
        label="Order"
        value={orderText}
        onChangeText={(text) => {
          setOrderText(text);
          setError(null);
        }}
        placeholder={stream === 'Science' ? '1' : '11'}
        keyboardType="number-pad"
      />
      <View className="rounded-xl bg-blue-50 border border-blue-100 px-3 py-2 mb-4">
        <Text className="text-xs leading-4 text-blue-800">
          Order is unique across BOTH streams. Science uses 1–8, Commerce uses
          11–18. A duplicate order is rejected by the server with an
          explanation.
        </Text>
      </View>

      <TimeField label="Start time" value={startTime} onChange={setStartTime} />
      <TimeField label="End time" value={endTime} onChange={setEndTime} />

      <View className="flex-row items-center justify-between rounded-xl border border-gray-200 bg-white px-3 py-3 mb-4">
        <View className="flex-1 pr-3">
          <Text className="text-sm font-medium text-gray-900">Break period</Text>
          <Text className="text-xs text-gray-400 mt-0.5">
            Breaks are shown in the timetable grid but cannot hold a class.
          </Text>
        </View>
        <Switch
          value={isBreak}
          onValueChange={setIsBreak}
          trackColor={{ false: '#E5E7EB', true: '#BFDBFE' }}
          thumbColor={isBreak ? '#2563EB' : '#FFFFFF'}
        />
      </View>

      <Field
        label={isBreak ? 'Break label (optional)' : 'Label (optional)'}
        value={label}
        onChangeText={(text) => {
          setLabel(text);
          setError(null);
        }}
        placeholder={isBreak ? 'e.g. Lunch Break' : 'Optional note'}
      />

      {error ? (
        <Text className="text-xs text-red-600 mb-3 leading-4">{error}</Text>
      ) : null}

      <PrimaryButton
        label={initial ? 'Save period' : 'Add period'}
        icon="check"
        onPress={submit}
        loading={saving}
      />
      <View className="h-2" />
      <PrimaryButton
        label="Cancel"
        tone="neutral"
        onPress={onClose}
        disabled={saving}
      />
    </BottomSheet>
  );
};

export default PeriodFormSheet;
