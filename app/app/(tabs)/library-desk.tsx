import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/src/hooks/useAuth';
import RequireLibraryStaff from '@/components/library/RequireLibraryStaff';
import {
  LibraryHeader,
  useLibraryBack,
} from '@/components/library/LibraryHeader';
import { Card } from '@/components/ui/Primitives';

const LINKS = [
  {
    route: '/library-desk-issue' as const,
    label: 'Issue a book',
    description: 'Choose a borrower, then scan or type an accession number.',
    icon: 'book' as const,
    color: '#2563EB',
  },
  {
    route: '/library-desk-loans' as const,
    label: 'Loans',
    description: 'Active and overdue loans: return, renew or mark lost.',
    icon: 'book-open' as const,
    color: '#7C3AED',
  },
  {
    route: '/library-desk-fines' as const,
    label: 'Fines desk',
    description: 'Record cash payments or waive pending fines.',
    icon: 'credit-card' as const,
    color: '#D97706',
  },
  {
    route: '/library-desk-catalogue' as const,
    label: 'Catalogue management',
    description: 'Manage categories, titles and physical copies.',
    icon: 'layers' as const,
    color: '#16A34A',
  },
  {
    route: '/library-desk-policies' as const,
    label: 'Policies & access',
    description: 'Borrowing rules and librarian assignment.',
    icon: 'file-text' as const,
    color: '#0891B2',
  },
];

export default function LibraryDeskScreen() {
  const router = useRouter();
  const back = useLibraryBack();
  const { role } = useAuth();

  return (
    <RequireLibraryStaff>
      <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
        <LibraryHeader
          title="Library desk"
          subtitle={
            role === 'Admin'
              ? 'Issue and return books, manage the catalogue, policies and librarian access.'
              : 'Issue and return books, record cash fines and manage the catalogue.'
          }
          onBack={back}
        />
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 32 }}
        >
          <View style={{ gap: 10 }}>
            {LINKS.map((item) => (
              <Pressable
                key={item.route}
                onPress={() => router.push(item.route)}
                accessibilityRole="button"
                style={({ pressed }) => ({
                  marginHorizontal: 16,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: '#F3F4F6',
                  backgroundColor: pressed ? '#F9FAFB' : '#FFFFFF',
                  padding: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                })}
              >
                <View
                  className="w-10 h-10 rounded-xl items-center justify-center"
                  style={{ backgroundColor: item.color + '1A' }}
                >
                  <Feather name={item.icon} size={18} color={item.color} />
                </View>
                <View className="flex-1 ml-3">
                  <Text className="text-[15px] font-semibold text-gray-900">
                    {item.label}
                  </Text>
                  <Text className="text-xs text-gray-500 mt-0.5">
                    {item.description}
                  </Text>
                </View>
                <Feather name="chevron-right" size={18} color="#9CA3AF" />
              </Pressable>
            ))}
          </View>

          <Card className="mt-5 py-3">
            <Text className="text-xs text-gray-500 px-4 leading-5">
              Librarians cannot issue books to themselves, and cannot mark their
              own fines paid or waived — an Admin must do that.
            </Text>
          </Card>
        </ScrollView>
      </SafeAreaView>
    </RequireLibraryStaff>
  );
}
