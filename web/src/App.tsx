import { lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/lib/queryClient';
import { AuthProvider } from '@/context/AuthProvider';
import { ToastProvider } from '@/context/ToastProvider';
import { RequireAuth } from '@/components/RequireAuth';
import { RequireRole } from '@/components/RequireRole';
import { AppShell } from '@/components/AppShell';
import { SiteLayout } from '@/components/site/SiteLayout';
import LoginPage from '@/routes/LoginPage';
import HomePage from '@/routes/site/HomePage';
import AboutPage from '@/routes/site/AboutPage';
import ProgrammesPage from '@/routes/site/ProgrammesPage';
import AdmissionsPage from '@/routes/site/AdmissionsPage';
import CampusPage from '@/routes/site/CampusPage';
import CalendarPage from '@/routes/site/CalendarPage';
import ContactPage from '@/routes/site/ContactPage';
import NotFoundPage from '@/routes/site/NotFoundPage';

// Portal screens are split per route. AppShell renders a loader while a chunk
// downloads, and the smaller initial bundle keeps the public site fast.
const PortalHomePage = lazy(() => import('@/routes/HomePage'));
const AttendancePage = lazy(() => import('@/routes/AttendancePage'));
const AnnouncementsPage = lazy(() => import('@/routes/AnnouncementsPage'));
const ClassesPage = lazy(() => import('@/routes/ClassesPage'));
const MarksPage = lazy(() => import('@/routes/MarksPage'));
const FeesPage = lazy(() => import('@/routes/FeesPage'));
const SchoolPage = lazy(() => import('@/routes/SchoolPage'));
const NotificationsPage = lazy(() => import('@/routes/NotificationsPage'));
const TimetablePage = lazy(() => import('@/routes/TimetablePage'));
const CalendarAdminPage = lazy(() => import('@/routes/CalendarAdminPage'));
const YearSetupPage = lazy(() => import('@/routes/YearSetupPage'));
const ProfilePage = lazy(() => import('@/routes/ProfilePage'));
const ChangePasswordPage = lazy(() => import('@/routes/ChangePasswordPage'));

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
      <ToastProvider>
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
                  <Route
                    path="/announcements"
                    element={<AnnouncementsPage />}
                  />
                  <Route
                    path="/notifications"
                    element={<NotificationsPage />}
                  />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route
                    path="/change-password"
                    element={<ChangePasswordPage />}
                  />

                  <Route
                    element={<RequireRole roles={['Admin', 'Teacher']} />}
                  >
                    <Route path="/attendance" element={<AttendancePage />} />
                  </Route>

                  <Route element={<RequireRole roles={['Teacher']} />}>
                    <Route path="/classes" element={<ClassesPage />} />
                    <Route path="/marks" element={<MarksPage />} />
                  </Route>

                  <Route element={<RequireRole roles={['Admin']} />}>
                    <Route path="/fees" element={<FeesPage />} />
                    <Route path="/school" element={<SchoolPage />} />
                    <Route path="/timetable" element={<TimetablePage />} />
                    <Route
                      path="/calendar-admin"
                      element={<CalendarAdminPage />}
                    />
                    <Route path="/year-setup" element={<YearSetupPage />} />
                  </Route>
                </Route>
              </Route>
            </Routes>
          </AuthProvider>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}
