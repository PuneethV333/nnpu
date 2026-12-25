import React, { useRef, useEffect } from "react";
import { View, Text, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "$/hooks/useAuth";
import { useGetRange } from "$/hooks/useCalendar";
import { useGetLatest } from "$/hooks/useAnnouncement";
import { useGetAdminDashboard } from "$/hooks/useDashboard";
import { useGetNotifications } from "$/hooks/useNotifications";
import { toISODate } from "$/libs/week";
import { formatMoney } from "$/libs/money";
import { styles } from "$/style/Admin";
import type { DayType } from "$/types/calendar";
import HomeHeader from "../HomeHeader";
import SchoolStatsGrid from "../SchoolStatsGrid";
import QuickActions, { type QuickAction } from "../QuickActions";
import AnnouncementCard from "../Announcements";
import AnnouncementsHeader from "../AnnouncementsHeader";
import { DAY_CHIP_COLOR } from "@/constants/dayTypeColor";
import {
  DayChipSkeleton,
  MetricCardSkeleton,
  AnnouncementsRowSkeleton,
} from "@/components/ui/skeletons";
import { scrollEvents } from "@/src/libs/scrollEvents";

const QUICK_ACTIONS: QuickAction[] = [
  { label: "Mark Attendance", icon: "checkmark-done-outline", color: "#2563EB", route: "/(tabs)/attendance" },
  // "Enter Marks" was removed: the marks tab is hidden for admins, so the card
  // pointed at a route they cannot open.
  { label: "Announcements", icon: "megaphone-outline", color: "#4F46E5", route: "/(tabs)/announcements" },
  { label: "Manage Fees", icon: "cash-outline", color: "#D97706", route: "/(tabs)/fees" },
  { label: "Manage College", icon: "business-outline", color: "#16A34A", route: "/(tabs)/school" },
  { label: "Timetable", icon: "time-outline", color: "#0891B2", route: "/(tabs)/timetable-admin" },
  { label: "Calendar", icon: "calendar-outline", color: "#7C3AED", route: "/(tabs)/calendar-admin" },
  { label: "New Year Setup", icon: "sparkles-outline", color: "#0D9488", route: "/(tabs)/year-setup" },
];

const Admin = () => {
  const { user } = useAuth();
  const today = new Date();
  const todayISO = toISODate(today);

  const rangeQuery = useGetRange(todayISO, todayISO);
  const announcementsQuery = useGetLatest();
  const dashboardQuery = useGetAdminDashboard();
  const notificationsQuery = useGetNotifications();

  const todayType: DayType | undefined = rangeQuery.data?.[0]?.type;

  const announcements = announcementsQuery.data ?? [];
  const announcementsLoading = announcementsQuery.isLoading;
  const hasNotifications =
    (notificationsQuery.data ?? []).some((n) => !n.isRead) || false;

  const dashboard = dashboardQuery.data;

  const scrollViewRef = useRef<React.ElementRef<typeof ScrollView>>(null);

  // Listen for scroll-to-top requests when Home tab is tapped again
  useEffect(() => {
    return scrollEvents.onScrollToTop(() => {
      scrollViewRef.current?.scrollTo({ x: 0, y: 0, animated: true });
    });
  }, []);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView ref={scrollViewRef} contentContainerStyle={styles.scrollContent}>
        <HomeHeader hasNotifications={hasNotifications} />

        <SchoolStatsGrid school={user?.school ?? null} />

        {rangeQuery.isLoading ? (
          <DayChipSkeleton />
        ) : todayType ? (
          <View
            style={[
              styles.dayChip,
              { backgroundColor: DAY_CHIP_COLOR[todayType] + "1A" },
            ]}
          >
            <Text style={[styles.dayChipText, { color: DAY_CHIP_COLOR[todayType] }]}>
              Today: {todayType}
            </Text>
          </View>
        ) : null}

        <View className="px-4 mt-5">
          <Text className="text-base font-semibold text-gray-900 mb-3">
            Overview
          </Text>

          {dashboardQuery.isLoading ? (
            <MetricCardSkeleton count={4} />
          ) : dashboardQuery.isError ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>
                Couldn&apos;t load dashboard data. Pull to refresh or try again shortly.
              </Text>
            </View>
          ) : dashboard ? (
            <>
              <View style={styles.dashCard}>
                <Text style={styles.dashCardTitle}>Attendance Today</Text>
                <Text style={styles.dashCardValue}>
                  {dashboard.attendanceToday.marked}/{dashboard.attendanceToday.totalStudents}
                </Text>
                <Text style={styles.dashCardSubtext}>
                  {dashboard.attendanceToday.percentage}% marked
                </Text>
              </View>

              <View style={styles.dashCard}>
                <Text style={styles.dashCardTitle}>Teachers</Text>
                <Text style={styles.dashCardValue}>{dashboard.totalTeachers}</Text>
              </View>

              <View style={styles.dashCard}>
                <Text style={styles.dashCardTitle}>Pending Fees</Text>
                <Text style={styles.dashCardValue}>
                  {formatMoney(dashboard.fees.amountPending)}
                </Text>
                <Text style={styles.dashCardSubtext}>
                  {dashboard.fees.pendingInvoices} invoice
                  {dashboard.fees.pendingInvoices === 1 ? "" : "s"} pending
                </Text>
              </View>

              <View style={styles.dashCard}>
                <Text style={styles.dashCardTitle}>Upcoming Events</Text>
                {dashboard.upcomingEvents.length === 0 ? (
                  <Text style={styles.dashCardSubtext}>No upcoming events.</Text>
                ) : (
                  dashboard.upcomingEvents.map((event, idx) => (
                    <View
                      key={`${event.date.toISOString()}-${idx}`}
                      style={[
                        styles.eventRow,
                        idx === dashboard.upcomingEvents.length - 1
                          ? { borderBottomWidth: 0 }
                          : null,
                      ]}
                    >
                      <Text style={styles.eventLabel} numberOfLines={1}>
                        {event.label ?? event.type} &middot;{" "}
                        {event.date.toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                        })}
                      </Text>
                      <View
                        style={[
                          styles.eventPill,
                          { backgroundColor: DAY_CHIP_COLOR[event.type] + "1A" },
                        ]}
                      >
                        <Text
                          style={[
                            styles.eventPillText,
                            { color: DAY_CHIP_COLOR[event.type] },
                          ]}
                        >
                          {event.type}
                        </Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
            </>
          ) : null}
        </View>

        <View className="px-4 mt-5">
          <Text className="text-base font-semibold text-gray-900 mb-3">
            Quick Actions
          </Text>
          <QuickActions actions={QUICK_ACTIONS} />
        </View>

        <View className="px-4 mt-5">
          <AnnouncementsHeader titleClassName="text-base font-semibold text-gray-900" />

          {announcementsLoading ? (
            <AnnouncementsRowSkeleton />
          ) : announcements.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>No announcements yet.</Text>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.announcementsRow}
            >
              {announcements.map((item) => (
                <View key={item.id} style={styles.announcementItem}>
                  <AnnouncementCard {...item} />
                </View>
              ))}
            </ScrollView>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default Admin;