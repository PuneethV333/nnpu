import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/lib/queryClient';
import { AuthProvider } from '@/context/AuthProvider';
import { RequireAuth } from '@/components/RequireAuth';
import { AppShell } from '@/components/AppShell';
import { SiteLayout } from '@/components/site/SiteLayout';
import LoginPage from '@/routes/LoginPage';
import PortalHomePage from '@/routes/HomePage';
import ComingSoonPage from '@/routes/ComingSoonPage';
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

                <Route
                  path="/attendance"
                  element={
                    <ComingSoonPage
                      title="Attendance"
                      description="Marking a section's attendance, the way the app does it — one list, one tap per student, and a register that stays in sync with the phone."
                    />
                  }
                />
                <Route
                  path="/announcements"
                  element={
                    <ComingSoonPage
                      title="Announcements"
                      description="Writing and reading announcements, to everyone, to one school, or to a single section."
                    />
                  }
                />
                <Route
                  path="/fees"
                  element={
                    <ComingSoonPage
                      title="Fees"
                      description="Fee structures, invoices, and the counter payments an admin records by hand."
                    />
                  }
                />
                <Route
                  path="/school"
                  element={
                    <ComingSoonPage
                      title="School"
                      description="Sections, staff accounts and the academic calendar."
                    />
                  }
                />
                <Route
                  path="/notifications"
                  element={
                    <ComingSoonPage
                      title="Notifications"
                      description="Everything that has happened on your account, in one list."
                    />
                  }
                />
              </Route>
            </Route>
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
