import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { colors } from '@/constants/theme';

type Option<T> = { value: T; label: string };

/**
 * Wrapping single-select chip group for compact choices (class, subject,
 * teacher, language, combination). The existing PillTabs scrolls horizontally
 * and SectionChips is section-specific, so forms needed a small generic row.
 *
 * `T` may include `null` for an explicit "none/common" choice; keys include the
 * label because two options could otherwise both stringify to "null".
 */
export const ChoiceChips = <T,>({
  options,
  value,
  onChange,
  activeColor = colors.accent,
  disabled = false,
}: {
  options: Option<T>[];
  value: T;
  onChange: (next: T) => void;
  activeColor?: string;
  disabled?: boolean;
}) => (
  <View className="flex-row flex-wrap" style={{ gap: 8 }}>
    {options.map((option) => {
      const active = option.value === value;
      return (
        <Pressable
          key={`${String(option.value)}-${option.label}`}
          onPress={() => onChange(option.value)}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityState={{ selected: active, disabled }}
          // No className: NativeWind drops a function-valued style when a
          // Pressable also has className, which would lose the press fill.
          style={({ pressed }) => ({
            borderRadius: 999,
            borderWidth: 1,
            paddingHorizontal: 12,
            paddingVertical: 7,
            backgroundColor: active
              ? pressed
                ? '#1D4ED8'
                : activeColor
              : pressed
                ? '#E5E7EB'
                : '#FFFFFF',
            borderColor: active
              ? pressed
                ? '#1D4ED8'
                : activeColor
              : '#E5E7EB',
            opacity: disabled ? 0.5 : 1,
          })}
        >
          <Text
            className="text-[13px] font-medium"
            style={{ color: active ? '#FFFFFF' : '#374151' }}
          >
            {option.label}
          </Text>
        </Pressable>
      );
    })}
  </View>
);

export default ChoiceChips;
