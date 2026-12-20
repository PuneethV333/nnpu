import React, { useState } from "react";
import { View, Text, Pressable, Platform } from "react-native";
import { Feather } from "@expo/vector-icons";
import DateTimePicker, {
  type DateTimePickerChangeEvent,
} from "@react-native-community/datetimepicker";
import { FieldLabel } from "./Primitives";

const pad2 = (value: number) => String(value).padStart(2, "0");

const toHhMm = (d: Date) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

const fromHhMm = (value: string) => {
  const [hours, minutes] = value.split(":").map(Number);
  const d = new Date();
  d.setHours(
    Number.isFinite(hours) ? hours : 0,
    Number.isFinite(minutes) ? minutes : 0,
    0,
    0,
  );
  return d;
};

/**
 * Tap-to-pick wall-clock time field, the time counterpart of DateField.
 *
 * `value` and `onChange` are `"HH:MM"` strings — the exact shape the backend's
 * period contract uses. Formatting reads local hours/minutes (never UTC), so a
 * picked 08:00 stays 08:00 in IST.
 */
export const TimeField = ({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) => {
  const [open, setOpen] = useState(false);

  const handleValueChange = (_event: DateTimePickerChangeEvent, picked: Date) => {
    onChange(toHhMm(picked));
    if (Platform.OS === "android") setOpen(false);
  };

  const close = () => setOpen(false);

  return (
    <View style={{ marginBottom: 16 }}>
      <FieldLabel>{label}</FieldLabel>

      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || "not set"}`}
        style={{
          flexDirection: "row",
          alignItems: "center",
          borderRadius: 12,
          borderWidth: 1,
          borderColor: open ? "#2563EB" : "#E5E7EB",
          backgroundColor: "#FFFFFF",
          paddingHorizontal: 12,
          paddingVertical: 10,
        }}
      >
        <Feather name="clock" size={16} color="#6B7280" />
        <Text
          style={{
            flex: 1,
            marginLeft: 8,
            fontSize: 15,
            color: value ? "#111827" : "#9CA3AF",
          }}
        >
          {value || "Select time"}
        </Text>
      </Pressable>

      {open ? (
        <View>
          <DateTimePicker
            value={value ? fromHhMm(value) : new Date()}
            mode="time"
            display={Platform.OS === "ios" ? "spinner" : "default"}
            is24Hour
            onValueChange={handleValueChange}
            onDismiss={Platform.OS === "android" ? close : undefined}
          />
          {Platform.OS === "ios" ? (
            <Pressable
              onPress={() => setOpen(false)}
              style={{ alignSelf: "flex-end", paddingVertical: 6 }}
            >
              <Text style={{ color: "#2563EB", fontWeight: "600", fontSize: 14 }}>
                Done
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};
