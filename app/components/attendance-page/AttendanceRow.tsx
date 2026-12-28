import React from 'react'
import { View, Text } from 'react-native';
import { Attendance } from '@/src/types/attendance';
import type { DayType } from '@/src/types/calendar';
import StatusBadge from './StatusBadge';
import { formatDayLabel } from '@/src/libs/week';

interface AttendanceRowProps {
  date: Date;
  record: Attendance | null;
  /** Calendar type for this date. A non-Working day without a record is shown
   *  as Holiday/Weekend/Exam/Event, not as "Not Marked". */
  dayType?: DayType | null;
}

const AttendanceRow = ({ date, record, dayType }: AttendanceRowProps) => {
  const nonWorkingType = dayType && dayType !== 'Working' ? dayType : null;
  const status = record?.status ?? nonWorkingType ?? 'NotMarked';

  return (
    <View className="flex-row items-center justify-between px-4 py-3 border-b border-gray-100 last:border-b-0">
      <Text className="text-sm text-gray-700">{formatDayLabel(date)}</Text>
      <StatusBadge status={status} />
    </View>
  );
};

export default AttendanceRow;
