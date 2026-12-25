import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { BottomSheet } from '@/components/ui/Primitives';
import { EmptyState, ErrorState } from '@/components/ui/Feedback';
import { useGetAssessmentLeaderboard } from '@/src/hooks/useMarks';
import { LeaderboardEntry } from '@/src/types/marks';

const rankColors = (rank: number) => {
  if (rank === 1) {
    return { bg: '#FEF3C7', border: '#FDE68A', text: '#B45309' };
  }
  if (rank === 2) {
    return { bg: '#F1F5F9', border: '#CBD5E1', text: '#475569' };
  }
  if (rank === 3) {
    return { bg: '#FFEDD5', border: '#FED7AA', text: '#C2410C' };
  }
  return { bg: '#F3F4F6', border: '#F3F4F6', text: '#4B5563' };
};

const LeaderboardRow = ({
  entry,
  isCurrentStudent,
}: {
  entry: LeaderboardEntry;
  isCurrentStudent: boolean;
}) => {
  const colors = rankColors(entry.rank);

  return (
    <View
      className="flex-row items-center gap-3 px-4 py-3 border-b border-gray-100"
      style={isCurrentStudent ? { backgroundColor: '#EFF6FF' } : undefined}
    >
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 16,
          borderWidth: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.bg,
          borderColor: colors.border,
        }}
      >
        <Text style={{ color: colors.text }} className="text-xs font-bold">
          {entry.rank}
        </Text>
      </View>
      <View className="flex-1">
        <View className="flex-row items-center gap-2">
          <Text className="text-[15px] font-semibold text-gray-900 flex-shrink">
            {entry.name}
          </Text>
          {isCurrentStudent ? (
            <View className="bg-blue-100 rounded-full px-2 py-0.5">
              <Text className="text-[10px] font-bold text-blue-700">YOU</Text>
            </View>
          ) : null}
        </View>
        <Text className="text-xs text-gray-500 mt-0.5">
          {entry.percentage}%
        </Text>
      </View>
      <Text className="text-sm font-bold text-gray-900">
        {entry.marksObtained}
        <Text className="text-xs font-normal text-gray-400">
          {' '}
          / {entry.maxMarks}
        </Text>
      </Text>
    </View>
  );
};

/**
 * Ranked results for one assessment, presented in a bottom sheet so the
 * caller only has to track which assessment is open.
 */
const LeaderboardSheet = ({
  assessmentId,
  assessmentName,
  subjectName,
  currentStudentId,
  onClose,
}: {
  assessmentId: string;
  assessmentName: string;
  subjectName?: string;
  currentStudentId?: string;
  onClose: () => void;
}) => {
  const { data, isLoading, isError, refetch } =
    useGetAssessmentLeaderboard(assessmentId);

  return (
    <BottomSheet
      title="Leaderboard"
      subtitle={
        subjectName
          ? `${assessmentName} · ${subjectName}`
          : assessmentName
      }
      onClose={onClose}
    >
      {isLoading ? (
        <View className="items-center justify-center py-10">
          <ActivityIndicator size="large" color="#2563EB" />
          <Text className="text-sm text-gray-400 mt-3">
            Loading leaderboard…
          </Text>
        </View>
      ) : isError ? (
        <ErrorState
          title="Couldn't load leaderboard"
          subtitle="Check your connection and try again."
          onRetry={() => void refetch()}
        />
      ) : !data || data.entries.length === 0 ? (
        <EmptyState
          icon="award"
          title="No results yet"
          subtitle="Marks need to be entered before a leaderboard can be shown."
        />
      ) : (
        <View>
          <View className="flex-row items-center gap-2 mb-3">
            <Feather name="award" size={14} color="#2563EB" />
            <Text className="text-xs text-gray-500">
              {data.subjectName} · {data.entries.length}{' '}
              {data.entries.length === 1 ? 'student' : 'students'} ranked
            </Text>
          </View>
          <View className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            {data.entries.map((entry) => (
              <LeaderboardRow
                key={entry.studentId}
                entry={entry}
                isCurrentStudent={entry.studentId === currentStudentId}
              />
            ))}
          </View>
        </View>
      )}
    </BottomSheet>
  );
};

export default LeaderboardSheet;
