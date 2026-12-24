import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/lib/queryClient';
import { AuthProvider } from '@/context/AuthProvider';
import { RequireAuth } from '@/components/RequireAuth';
import { AppShell } from '@/components/AppShell';
import { SiteLayout } from '@/components/site/SiteLayout';
import LoginPage from '@/routes/LoginPage';
import PortalHomePage from '@/routes/HomePage';
import AttendancePage from '@/routes/AttendancePage';
import AnnouncementsPage from '@/routes/AnnouncementsPage';
import FeesPage from '@/routes/FeesPage';
import SchoolPage from '@/routes/SchoolPage';
import NotificationsPage from '@/routes/NotificationsPage';
import TimetablePage from '@/routes/TimetablePage';
import CalendarAdminPage from '@/routes/CalendarAdminPage';
import YearSetupPage from '@/routes/YearSetupPage';
import ProfilePage from '@/routes/ProfilePage';
import ChangePasswordPage from '@/routes/ChangePasswordPage';
import HomePage from '@/routes/site/HomePage';
import AboutPage from '@/routes/site/AboutPage';
import ProgrammesPage from '@/routes/site/ProgrammesPage';
import AdmissionsPage from '@/routes/site/AdmissionsPage';
import CampusPage from '@/routes/site/CampusPage';
import CalendarPage from '@/routes/site/CalendarPage';
import ContactPage from '@/routes/site/ContactPage';
import NotFoundPage from '@/routes/site/NotFoundPage';

/**
 * Route table.
 *
 * Two halves sharing one origin:
 * - the public college website (`/`, `/about`, `/programmes`, …) in `SiteLayout`
 * - the school management portal (`/login`, `/home`, …) in `RequireAuth` + `AppShell`
 *
 * The portal is unchanged from before the website; the site simply adds the
 * public routes in front of it and links to the portal from the header, the
 * home page and the footer.
 */
export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route element={<SiteLayout />}>
              <Route index element={<HomePage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/programmes" element={<ProgrammesPage />} />
              <Route path="/admissions" element={<AdmissionsPage />} />
              <Route path="/campus" element={<CampusPage />} />
              <Route path="/calendar" element={<CalendarPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>

            <Route path="/login" element={<LoginPage />} />

            <Route element={<RequireAuth />}>
              <Route element={<AppShell />}>
                <Route path="/home" element={<PortalHomePage />} />
                <Route path="/attendance" element={<AttendancePage />} />
                <Route path="/announcements" element={<AnnouncementsPage />} />
                <Route path="/fees" element={<FeesPage />} />
                <Route path="/school" element={<SchoolPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/timetable" element={<TimetablePage />} />
                <Route path="/calendar-admin" element={<CalendarAdminPage />} />
                <Route path="/year-setup" element={<YearSetupPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/change-password" element={<ChangePasswordPage />} />
              </Route>
            </Route>
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
