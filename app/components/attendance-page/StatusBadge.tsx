import React from 'react';
import { View, Text } from 'react-native';
import { Attendance } from '@/src/types/attendance';
import type { DayType } from '@/src/types/calendar';

type BadgeStatus = Attendance['status'] | Exclude<DayType, 'Working'>;

const STATUS_STYLE: Record<
  BadgeStatus,
  { bg: string; text: string; label: string; border?: string }
> = {
  Present: { bg: '#DCFCE7', text: '#16A34A', label: 'Present' },
  Late: { bg: '#FEF3C7', text: '#D97706', label: 'Late' },
  Absent: { bg: '#FEE2E2', text: '#DC2626', label: 'Absent' },
  NotMarked: {
    bg: '#FFFFFF',
    text: '#6B7280',
    label: 'Not Marked',
    border: '#E5E7EB',
  },
  Holiday: {
    bg: '#FEF3C7',
    text: '#B45309',
    label: 'Holiday',
    border: '#FDE68A',
  },
  Weekend: {
    bg: '#FEF3C7',
    text: '#B45309',
    label: 'Weekend',
    border: '#FDE68A',
  },
  Exam: {
    bg: '#EEF2FF',
    text: '#4338CA',
    label: 'Exam',
    border: '#C7D2FE',
  },
  Event: {
    bg: '#E0F2FE',
    text: '#0369A1',
    label: 'Event',
    border: '#BAE6FD',
  },
};

const StatusBadge = ({ status }: { status: BadgeStatus }) => {
  const s = STATUS_STYLE[status];
  return (
    <View
      style={{
        backgroundColor: s.bg,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderWidth: s.border ? 1 : 0,
        borderColor: s.border,
      }}
    >
      <Text style={{ color: s.text, fontSize: 12, fontWeight: '600' }}>
        {s.label}
      </Text>
    </View>
  );
};

export default StatusBadge;
