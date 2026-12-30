import { lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/lib/queryClient';
import { AuthProvider } from '@/context/AuthProvider';
import { ToastProvider } from '@/context/ToastProvider';
import { useAuth } from '@/hooks/useAuth';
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
const StudentPerformancePage = lazy(
  () => import('@/routes/StudentPerformancePage'),
);
const ProfilePage = lazy(() => import('@/routes/ProfilePage'));
const MyLabsPage = lazy(() => import('@/routes/MyLabsPage'));
const ChangePasswordPage = lazy(() => import('@/routes/ChangePasswordPage'));
const RequireLibraryStaff = lazy(() =>
  import('@/components/library/RequireLibraryStaff').then((module) => ({
    default: module.RequireLibraryStaff,
  })),
);
const LibraryLayout = lazy(() => import('@/routes/library/LibraryLayout'));
const LibraryCataloguePage = lazy(
  () => import('@/routes/library/LibraryCataloguePage'),
);
const LibraryBookPage = lazy(
  () => import('@/routes/library/LibraryBookPage'),
);
const MyBooksPage = lazy(() => import('@/routes/library/MyBooksPage'));
const MyReservationsPage = lazy(
  () => import('@/routes/library/MyReservationsPage'),
);
const MyFinesPage = lazy(() => import('@/routes/library/MyFinesPage'));
const LibraryDeskHomePage = lazy(
  () => import('@/routes/library/LibraryDeskHomePage'),
);
const DeskIssuePage = lazy(() => import('@/routes/library/DeskIssuePage'));
const DeskLoansPage = lazy(() => import('@/routes/library/DeskLoansPage'));
const DeskFinesPage = lazy(() => import('@/routes/library/DeskFinesPage'));
const DeskCataloguePage = lazy(
  () => import('@/routes/library/DeskCataloguePage'),
);
const LibraryPoliciesPage = lazy(
  () => import('@/routes/library/LibraryPoliciesPage'),
);
const RequireInventoryStaff = lazy(() =>
  import('@/components/inventory/RequireInventoryStaff').then((module) => ({
    default: module.RequireInventoryStaff,
  })),
);
const InventoryLayout = lazy(() => import('@/routes/inventory/InventoryLayout'));
const InventoryOverviewPage = lazy(
  () => import('@/routes/inventory/InventoryOverviewPage'),
);
const InventoryItemsPage = lazy(
  () => import('@/routes/inventory/InventoryItemsPage'),
);
const InventoryItemPage = lazy(
  () => import('@/routes/inventory/InventoryItemPage'),
);
const InventoryRoomsPage = lazy(
  () => import('@/routes/inventory/InventoryRoomsPage'),
);
const InventoryRoomPage = lazy(
  () => import('@/routes/inventory/InventoryRoomPage'),
);
const InventoryCategoriesPage = lazy(
  () => import('@/routes/inventory/InventoryCategoriesPage'),
);
const InventoryHistoryPage = lazy(
  () => import('@/routes/inventory/InventoryHistoryPage'),
);
const InventoryOutstandingPage = lazy(
  () => import('@/routes/inventory/InventoryOutstandingPage'),
);
const InventoryWriteOffRequestsPage = lazy(
  () => import('@/routes/inventory/InventoryWriteOffRequestsPage'),
);
const InventoryFinesPage = lazy(
  () => import('@/routes/inventory/InventoryFinesPage'),
);

const StudentHomePage = lazy(() => import('@/routes/student/StudentHomePage'));
const StudentAttendancePage = lazy(
  () => import('@/routes/student/StudentAttendancePage'),
);
const StudentMarksPage = lazy(
  () => import('@/routes/student/StudentMarksPage'),
);
const StudentFeesPage = lazy(() => import('@/routes/student/StudentFeesPage'));
const StudentTimetablePage = lazy(
  () => import('@/routes/student/StudentTimetablePage'),
);
const StudentProfilePage = lazy(
  () => import('@/routes/student/StudentProfilePage'),
);
const StudentInventoryFinesPage = lazy(
  () => import('@/routes/student/StudentInventoryFinesPage'),
);

/** Role-specific page selection for routes shared by more than one role. */
const HomeRoute = () => {
  const { role } = useAuth();
  return role === 'Student' ? <StudentHomePage /> : <PortalHomePage />;
};

const AttendanceRoute = () => {
  const { role } = useAuth();
  return role === 'Student' ? <StudentAttendancePage /> : <AttendancePage />;
};

const MarksRoute = () => {
  const { role } = useAuth();
  return role === 'Student' ? <StudentMarksPage /> : <MarksPage />;
};

const FeesRoute = () => {
  const { role } = useAuth();
  return role === 'Student' ? <StudentFeesPage /> : <FeesPage />;
};

const TimetableRoute = () => {
  const { role } = useAuth();
  return role === 'Student' ? <StudentTimetablePage /> : <TimetablePage />;
};

const ProfileRoute = () => {
  const { role } = useAuth();
  return role === 'Student' ? <StudentProfilePage /> : <ProfilePage />;
};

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
                  <Route path="/home" element={<HomeRoute />} />
                  <Route path="/attendance" element={<AttendanceRoute />} />
                  <Route
                    path="/announcements"
                    element={<AnnouncementsPage />}
                  />
                  <Route
                    path="/notifications"
                    element={<NotificationsPage />}
                  />
                  <Route path="/profile" element={<ProfileRoute />} />
                  <Route
                    path="/change-password"
                    element={<ChangePasswordPage />}
                  />

                  <Route path="/library" element={<LibraryLayout />}>
                    <Route index element={<LibraryCataloguePage />} />
                    <Route
                      path="books/:bookId"
                      element={<LibraryBookPage />}
                    />
                    <Route path="my-books" element={<MyBooksPage />} />
                    <Route
                      path="reservations"
                      element={<MyReservationsPage />}
                    />
                    <Route path="fines" element={<MyFinesPage />} />
                    <Route element={<RequireRole roles={['Admin']} />}>
                      <Route path="policies" element={<LibraryPoliciesPage />} />
                    </Route>
                    <Route element={<RequireLibraryStaff />}>
                      <Route path="desk" element={<LibraryDeskHomePage />} />
                      <Route path="desk/issue" element={<DeskIssuePage />} />
                      <Route path="desk/loans" element={<DeskLoansPage />} />
                      <Route path="desk/fines" element={<DeskFinesPage />} />
                      <Route
                        path="desk/catalogue"
                        element={<DeskCataloguePage />}
                      />
                    </Route>
                  </Route>

                  <Route
                    path="/inventory"
                    element={<RequireInventoryStaff />}
                  >
                    <Route element={<InventoryLayout />}>
                      <Route index element={<InventoryOverviewPage />} />
                      <Route path="items" element={<InventoryItemsPage />} />
                      <Route
                        path="items/:itemId"
                        element={<InventoryItemPage />}
                      />
                      <Route
                        path="rooms"
                        element={<InventoryRoomsPage />}
                      />
                      <Route
                        path="rooms/:locationId"
                        element={<InventoryRoomPage />}
                      />
                      <Route
                        path="categories"
                        element={<InventoryCategoriesPage />}
                      />
                      <Route
                        path="history"
                        element={<InventoryHistoryPage />}
                      />
                      <Route
                        path="outstanding"
                        element={<InventoryOutstandingPage />}
                      />
                      <Route
                        path="write-off-requests"
                        element={<InventoryWriteOffRequestsPage />}
                      />
                      <Route path="fines" element={<InventoryFinesPage />} />
                    </Route>
                  </Route>

                  <Route
                    element={<RequireRole roles={['Teacher', 'Student']} />}
                  >
                    <Route path="/marks" element={<MarksRoute />} />
                  </Route>

                  <Route element={<RequireRole roles={['Teacher']} />}>
                    <Route path="/classes" element={<ClassesPage />} />
                    <Route path="/my-labs" element={<MyLabsPage />} />
                  </Route>

                  <Route element={<RequireRole roles={['Admin', 'Student']} />}>
                    <Route path="/fees" element={<FeesRoute />} />
                    <Route path="/timetable" element={<TimetableRoute />} />
                  </Route>

                  <Route element={<RequireRole roles={['Student']} />}>
                    <Route
                      path="/inventory-fines"
                      element={<StudentInventoryFinesPage />}
                    />
                  </Route>

                  <Route element={<RequireRole roles={['Admin']} />}>
                    <Route path="/school" element={<SchoolPage />} />
                    <Route
                      path="/calendar-admin"
                      element={<CalendarAdminPage />}
                    />
                    <Route path="/year-setup" element={<YearSetupPage />} />
                    <Route
                      path="/student-performance"
                      element={<StudentPerformancePage />}
                    />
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
