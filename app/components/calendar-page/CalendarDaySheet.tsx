import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  BottomSheet,
  Field,
  FieldLabel,
  PrimaryButton,
} from '@/components/ui/Primitives';
import { DAY_CHIP_COLOR } from '@/constants/dayTypeColor';
import type { DayType } from '@/src/types/calendar';

export const DAY_TYPES: DayType[] = [
  'Working',
  'Holiday',
  'Exam',
  'Event',
  'Weekend',
];

const CalendarDaySheet = ({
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
    <BottomSheet
      title="Edit day"
      subtitle={dateLabel}
      onClose={onClose}
    >
      <FieldLabel>Day type</FieldLabel>
      <View className="flex-row flex-wrap mb-4" style={{ gap: 8 }}>
        {DAY_TYPES.map((type) => {
          const active = type === selectedType;
          const color = DAY_CHIP_COLOR[type];
          return (
            <Pressable
              key={type}
              onPress={() => setSelectedType(type)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => ({
                borderRadius: 999,
                borderWidth: 1,
                paddingHorizontal: 12,
                paddingVertical: 8,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: active
                  ? color
                  : pressed
                    ? '#F3F4F6'
                    : '#FFFFFF',
                borderColor: active ? color : '#E5E7EB',
                opacity: pressed ? 0.8 : 1,
              })}
            >
              {!active ? (
                <View
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: color,
                  }}
                />
              ) : null}
              <Text
                className="text-[13px] font-semibold"
                style={{ color: active ? '#FFFFFF' : '#374151' }}
              >
                {type}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Field
        label="Label (optional)"
        value={label}
        onChangeText={setLabel}
        placeholder="e.g. Independence Day"
        maxLength={100}
      />

      <Text className="text-xs text-gray-400 leading-4 mb-4">
        Changes are held locally until you save the year. Turning a Working day
        into a non-Working day is rejected if attendance was already marked on
        it.
      </Text>

      <PrimaryButton label="Apply" icon="check" onPress={submit} />
      <View className="h-2" />
      <PrimaryButton label="Cancel" tone="neutral" onPress={onClose} />
    </BottomSheet>
  );
};

export default CalendarDaySheet;
