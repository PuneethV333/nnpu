import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

/**
 * Shared mobile header for library screens. Back arrow is shown when the
 * route was pushed; root/tab screens omit it.
 */
export const LibraryHeader = ({
  title,
  subtitle,
  onBack,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
}) => {
  return (
    <View className="px-4 pt-4 pb-3 flex-row items-start">
      {onBack ? (
        <Pressable
          onPress={onBack}
          hitSlop={10}
          accessibilityLabel="Back"
          className="mr-3 mt-0.5"
        >
          <Feather name="arrow-left" size={22} color="#111827" />
        </Pressable>
      ) : null}
      <View className="flex-1">
        <Text className="text-2xl font-bold text-gray-900">{title}</Text>
        {subtitle ? (
          <Text className="text-sm text-gray-500 mt-0.5">{subtitle}</Text>
        ) : null}
      </View>
    </View>
  );
};

/** Standard route-back with a safe fallback to the Library tab. */
export const useLibraryBack = () => {
  const router = useRouter();
  return () => {
    if (router.canGoBack()) router.back();
    else router.replace('/library');
  };
};

