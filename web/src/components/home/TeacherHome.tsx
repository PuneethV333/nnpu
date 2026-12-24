import { AnnouncementsSection } from '@/components/home/AnnouncementsSection';
import { TodayClasses } from '@/components/home/TodayClasses';
import { TeacherSections } from '@/components/home/TeacherSections';
import { TeacherQuickActions } from '@/components/home/TeacherQuickActions';
import type { LatestAnnouncement } from '@/types/announcement';

/**
 * Teacher home body, the web counterpart of
 * `app/components/home/main/Teacher.tsx`: today's classes, my sections, quick
 * actions and announcements. The greeting header is rendered by the shared
 * portal home above this.
 */
export const TeacherHome = ({
  announcements,
  announcementsLoading,
  announcementsError,
}: {
  announcements: LatestAnnouncement[];
  announcementsLoading: boolean;
  announcementsError: boolean;
}) => (
  <>
    <TodayClasses />

    <TeacherSections />

    <section aria-labelledby="quick-actions-heading">
      <h2
        id="quick-actions-heading"
        className="mb-3 text-base font-semibold text-primary"
      >
        Quick actions
      </h2>
      <TeacherQuickActions />
    </section>

    <AnnouncementsSection
      announcements={announcements}
      isLoading={announcementsLoading}
      isError={announcementsError}
    />
  </>
);
