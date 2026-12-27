/**
 * Everything the public site states as fact about the college.
 *
 * Academic facts (streams, combinations, subjects, languages, period timings,
 * assessment dates and the academic calendar) mirror what the backend seeds
 * and serves to the app — `backend/prisma/dummy.ts` and the Prisma schema —
 * so the website and the school management system cannot disagree.
 *
 * The backend exposes no unauthenticated content endpoint (every route other
 * than the health probe sits behind JwtAuthGuard), so these values are held
 * here as the single content source for the site.
 */

export const college = {
  name: 'New National PU College',
  shortName: 'NNPU',
  trust: 'Mahadeshwara Educational Trust (R)',
  trustKannada: 'ಮಹಾದೇಶ್ವರ ಶಿಕ್ಷಣ ಟ್ರಸ್ಟ್',
  mottoKannada: 'ನಿರಂತರ ಜ್ಞಾನ ಪ್ರಸಾರ',
  mottoEnglish: 'Uninterrupted dissemination of knowledge',
  academicYear: '2026–27',
  address: {
    line1: 'No. 26/1/1A, 80 Feet Road',
    line2: 'Valagerahalli, Kengeri Satellite Town',
    city: 'Bengaluru',
    state: 'Karnataka',
    pin: '560060',
  },
  phones: [
    { label: 'Office', display: '+91 80 2848 6194', href: 'tel:+918028486194' },
    { label: 'Admissions', display: '+91 99800 07194', href: 'tel:+919980007194' },
  ],
  email: 'nnpu2019@gmail.com',
  officeHours: 'Monday to Saturday · 9:00 am – 4:00 pm',
  directionsUrl:
    'https://www.google.com/maps/search/?api=1&query=New+National+PU+College+Valagerahalli+Kengeri+Bengaluru',
  mapUrl:
    'https://www.openstreetmap.org/search?query=New%20National%20PU%20College%20Valagerahalli%20Kengeri%20Bengaluru',
} as const;

export const addressOneLine = `${college.address.line1}, ${college.address.line2}, ${college.address.city}, ${college.address.state} ${college.address.pin}`;

export const siteNav = [
  { label: 'About', to: '/about' },
  { label: 'Programmes', to: '/programmes' },
  { label: 'Admissions', to: '/admissions' },
  { label: 'Campus life', to: '/campus' },
  { label: 'Calendar', to: '/calendar' },
  { label: 'Contact', to: '/contact' },
] as const;

export const stats = [
  { value: '2', label: 'Streams', detail: 'Science & Commerce' },
  { value: '4', label: 'Combinations', detail: 'PCMB · PCMC · CEBA · SEBA' },
  { value: '3', label: 'Second languages', detail: 'Kannada · Hindi · Sanskrit' },
  { value: '6', label: 'Days a week', detail: 'Monday to Saturday' },
] as const;

export type StreamName = 'Science' | 'Commerce';

export type Combination = {
  id: string;
  code: string;
  stream: StreamName;
  name: string;
  summary: string;
  subjects: string[];
  pathway: string;
};

export const combinations: Combination[] = [
  {
    id: 'pcmb',
    code: 'PCMB',
    stream: 'Science',
    name: 'Physics, Chemistry, Mathematics & Biology',
    summary:
      'The classic science combination for students drawn to medicine, health sciences, research and engineering.',
    subjects: ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'English'],
    pathway: 'Medicine & allied health, engineering, pure sciences and research',
  },
  {
    id: 'pcmc',
    code: 'PCMC',
    stream: 'Science',
    name: 'Physics, Chemistry, Mathematics & Computer Science',
    summary:
      'Physics and Mathematics paired with computing — for students who like building, logic and code.',
    subjects: ['Physics', 'Chemistry', 'Mathematics', 'Computer Science', 'English'],
    pathway: 'Engineering, computer applications, data and design',
  },
  {
    id: 'ceba',
    code: 'CEBA',
    stream: 'Commerce',
    name: 'Commerce, Economics, Business Studies & Accountancy',
    summary:
      'The core commerce combination — how businesses are run, financed and accounted for.',
    subjects: ['Commerce', 'Economics', 'Business Studies', 'Accountancy', 'English'],
    pathway: 'B.Com, BBA, CA / CS foundation and economics',
  },
  {
    id: 'seba',
    code: 'SEBA',
    stream: 'Commerce',
    name: 'Statistics, Economics, Business Studies & Accountancy',
    summary:
      'Commerce with Statistics in place of a second commerce paper — for numbers-led minds.',
    subjects: ['Statistics', 'Economics', 'Business Studies', 'Accountancy', 'English'],
    pathway: 'B.Com, BBA, analytics and data-led commerce',
  },
];

export const streams: Array<{
  id: 'science' | 'commerce';
  name: StreamName;
  tagline: string;
  description: string;
  subjects: string[];
  combinations: Combination[];
}> = [
  {
    id: 'science',
    name: 'Science',
    tagline: 'Two combinations, one methodical approach',
    description:
      'Physics, Chemistry and Mathematics form the core, with Biology or Computer Science completing the picture. Practicals run alongside theory so the concepts stay grounded.',
    subjects: ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'Computer Science', 'English'],
    combinations: combinations.filter((c) => c.stream === 'Science'),
  },
  {
    id: 'commerce',
    name: 'Commerce',
    tagline: 'For students who see how the numbers move',
    description:
      'Accountancy, Business Studies and Economics form the core, with Commerce or Statistics at the fourth paper. Concepts are tied to Indian businesses and current affairs.',
    subjects: ['Commerce', 'Economics', 'Business Studies', 'Accountancy', 'Statistics', 'English'],
    combinations: combinations.filter((c) => c.stream === 'Commerce'),
  },
];

export const languages = [
  {
    name: 'Kannada',
    note: 'The state language — reading, writing and literature, taught with a focus on fluency.',
  },
  {
    name: 'Hindi',
    note: 'A national language option built around grammar, prose and comprehension.',
  },
  {
    name: 'Sanskrit',
    note: 'Classical language study for students who enjoy structure, precision and etymology.',
  },
];

/** Daily period grids for both streams, from the backend timetable seed. */
export const periodGrids: Array<{
  stream: StreamName;
  summary: string;
  slots: Array<{ label: string; time: string; isBreak?: boolean }>;
}> = [
  {
    stream: 'Science',
    summary: '8 teaching periods · 8:00 am to 2:15 pm',
    slots: [
      { label: 'Period 1', time: '8:00 – 8:45' },
      { label: 'Period 2', time: '8:45 – 9:30' },
      { label: 'Period 3', time: '9:30 – 10:15' },
      { label: 'Break', time: '10:15 – 10:30', isBreak: true },
      { label: 'Period 4', time: '10:30 – 11:15' },
      { label: 'Period 5', time: '11:15 – 12:00' },
      { label: 'Period 6', time: '12:00 – 12:45' },
      { label: 'Period 7', time: '12:45 – 1:30' },
      { label: 'Period 8', time: '1:30 – 2:15' },
    ],
  },
  {
    stream: 'Commerce',
    summary: '7 teaching periods · 8:00 am to 2:05 pm',
    slots: [
      { label: 'Period 1', time: '8:00 – 8:50' },
      { label: 'Period 2', time: '8:50 – 9:40' },
      { label: 'Period 3', time: '9:40 – 10:30' },
      { label: 'Break', time: '10:30 – 10:45', isBreak: true },
      { label: 'Period 4', time: '10:45 – 11:35' },
      { label: 'Period 5', time: '11:35 – 12:25' },
      { label: 'Period 6', time: '12:25 – 1:15' },
      { label: 'Period 7', time: '1:15 – 2:05' },
    ],
  },
];

/** The assessment year at a glance, from the academic calendar data. */
export const assessmentPattern = [
  { period: 'Unit Test 1', window: '20 – 22 July 2026', detail: 'Theory papers for both classes and a practical day' },
  { period: 'Mid-term examination', window: '14 – 18 September 2026', detail: 'Four theory days followed by practicals' },
  { period: 'Unit Test 2', window: '23 – 25 November 2026', detail: 'Theory papers for both classes and a practical day' },
  { period: 'Pre-board / annual examination', window: '5 – 9 January 2027', detail: 'Four theory days and a practical day' },
  { period: 'PU Board practical examination', window: 'From 20 February 2027', detail: 'Conducted by the Department of Pre-University Education' },
  { period: 'PU Board theory examination', window: '1 – 20 March 2027', detail: 'Final board examinations for 2nd PUC students' },
] as const;

export const admissionSteps = [
  {
    step: '01',
    title: 'Enquire',
    body: 'Call the office or send the enquiry form. We share the combination options, fee structure and the documents you will need.',
  },
  {
    step: '02',
    title: 'Visit the campus',
    body: 'Walk in on any working day to see the classrooms, laboratories and library, and meet the admissions team.',
  },
  {
    step: '03',
    title: 'Submit your documents',
    body: 'Complete the application at the office and hand in the marks card, transfer certificate and photographs.',
  },
  {
    step: '04',
    title: 'Confirm your seat',
    body: 'Pay the fee at the office and receive your College ID — the key to the NNPU Academy portal for attendance, marks and fees.',
  },
] as const;

export const admissionDocuments = [
  'Class 10 marks card (for 1st PUC) or 1st PUC statement of marks (for 2nd PUC)',
  'Transfer certificate from the previous school',
  'Conduct / character certificate',
  'Aadhaar card copy of the student and a parent',
  'Caste or income certificate, if applying under a reserved category',
  'Recent passport-size photographs',
] as const;

export const admissionFaqs = [
  {
    question: 'Which combinations are offered?',
    answer:
      'Science: PCMB and PCMC. Commerce: CEBA and SEBA. Each is a full two-year pre-university programme with English and one second language.',
  },
  {
    question: 'Which second languages can my child choose?',
    answer:
      'Kannada, Hindi or Sanskrit. The choice is made at admission and stays through 1st and 2nd PUC.',
  },
  {
    question: 'Who can join 1st PUC? What about 2nd PUC?',
    answer:
      '1st PUC is open to students who have passed Class 10 (SSLC or an equivalent examination). 2nd PUC is for students who have completed 1st PUC — continuing students are promoted from 1st PUC to 2nd PUC in the same section, so their College ID keeps working.',
  },
  {
    question: 'When does the academic year start?',
    answer:
      'The 2026–27 academic year begins on 1 June 2026 and runs until 31 March 2027. The first internal test is in July and the PU Board examinations run through March.',
  },
  {
    question: 'How do we keep track of attendance and marks?',
    answer:
      'Students and parents sign in to the NNPU Academy portal with the student’s College ID. Attendance is marked every day, marks are published after each assessment, and notices arrive through the portal instead of paper circulars.',
  },
  {
    question: 'How long does admission take?',
    answer:
      'Once the documents are verified and the fee is paid at the office, the College ID is generated on the spot. Most admissions are completed in a single campus visit.',
  },
] as const;

export type CalendarEntryType = 'event' | 'exam' | 'holiday';

export type CalendarEntry = {
  date: string; // YYYY-MM-DD
  type: CalendarEntryType;
  title: string;
};

/**
 * The 2026–27 academic calendar, taken from the backend's calendar seed for
 * the academic year (1 June 2026 → 31 March 2027), including the board
 * examination entries in February–March 2027.
 */
const calendarSeed: CalendarEntry[] = [
  // Events
  { date: '2026-06-01', type: 'event', title: 'First day of academic year 2026–27' },
  { date: '2026-06-05', type: 'event', title: 'World Environment Day — plantation drive' },
  { date: '2026-07-15', type: 'event', title: 'Sports Day' },
  { date: '2026-08-10', type: 'event', title: 'Independence Day celebration & flag hoisting' },
  { date: '2026-09-05', type: 'event', title: 'Teachers’ Day' },
  { date: '2026-10-05', type: 'event', title: 'Annual Science Exhibition' },
  { date: '2026-11-14', type: 'event', title: 'Children’s Day — cultural programme' },
  { date: '2026-12-10', type: 'event', title: 'Annual Day & prize distribution' },
  { date: '2027-01-26', type: 'event', title: 'Republic Day parade & celebration' },
  { date: '2027-02-14', type: 'event', title: 'Farewell — Class 2 students' },

  // Examinations
  { date: '2026-07-20', type: 'exam', title: 'Unit Test 1 — Class 1 (theory)' },
  { date: '2026-07-21', type: 'exam', title: 'Unit Test 1 — Class 2 (theory)' },
  { date: '2026-07-22', type: 'exam', title: 'Unit Test 1 — practical day' },
  { date: '2026-09-14', type: 'exam', title: 'Mid-term examination — Day 1' },
  { date: '2026-09-15', type: 'exam', title: 'Mid-term examination — Day 2' },
  { date: '2026-09-16', type: 'exam', title: 'Mid-term examination — Day 3' },
  { date: '2026-09-17', type: 'exam', title: 'Mid-term examination — Day 4' },
  { date: '2026-09-18', type: 'exam', title: 'Mid-term practical examination' },
  { date: '2026-11-23', type: 'exam', title: 'Unit Test 2 — Class 1 (theory)' },
  { date: '2026-11-24', type: 'exam', title: 'Unit Test 2 — Class 2 (theory)' },
  { date: '2026-11-25', type: 'exam', title: 'Unit Test 2 — practical day' },
  { date: '2027-01-05', type: 'exam', title: 'Pre-board / annual examination — Day 1' },
  { date: '2027-01-06', type: 'exam', title: 'Pre-board / annual examination — Day 2' },
  { date: '2027-01-07', type: 'exam', title: 'Pre-board / annual examination — Day 3' },
  { date: '2027-01-08', type: 'exam', title: 'Pre-board / annual examination — Day 4' },
  { date: '2027-01-09', type: 'exam', title: 'Pre-board practical examination' },
  { date: '2027-02-20', type: 'exam', title: 'PU Board practical examination begins' },
  { date: '2027-03-01', type: 'exam', title: 'PU Board theory examination begins' },
  { date: '2027-03-20', type: 'exam', title: 'PU Board theory examination ends' },

  // Holidays
  { date: '2026-06-15', type: 'holiday', title: 'Eid ul-Adha' },
  { date: '2026-08-15', type: 'holiday', title: 'Independence Day' },
  { date: '2026-08-25', type: 'holiday', title: 'Ganesh Chaturthi' },
  { date: '2026-10-02', type: 'holiday', title: 'Gandhi Jayanti' },
  { date: '2026-10-20', type: 'holiday', title: 'Vijayadashami (Dasara)' },
  { date: '2026-11-01', type: 'holiday', title: 'Kannada Rajyotsava' },
  { date: '2026-11-08', type: 'holiday', title: 'Diwali / Naraka Chaturdashi' },
  { date: '2026-11-09', type: 'holiday', title: 'Diwali / Balipadyami' },
  { date: '2026-12-25', type: 'holiday', title: 'Christmas Day' },
];

export const calendarEntries: CalendarEntry[] = [...calendarSeed].sort((a, b) =>
  a.date.localeCompare(b.date),
);

export const calendarTypeLabels: Record<CalendarEntryType, string> = {
  event: 'College event',
  exam: 'Examination',
  holiday: 'Holiday',
};

export const facilities = [
  {
    name: 'Science laboratories',
    body: 'Physics, Chemistry and Biology labs for regular practicals in both the PCMB and PCMC combinations.',
  },
  {
    name: 'Computer laboratory',
    body: 'Desktop systems for the Computer Science paper, with guided lab sessions every week.',
  },
  {
    name: 'Library & reading room',
    body: 'Reference books, textbooks and a quiet reading room for study periods and exam preparation.',
  },
  {
    name: 'Sports ground',
    body: 'An open ground for volleyball, throwball and athletics — and for the annual Sports Day.',
  },
  {
    name: 'Auditorium',
    body: 'The stage for the annual day, cultural programmes, Science Exhibition and farewell.',
  },
  {
    name: 'Classrooms',
    body: 'Compact sections — one Science and one Commerce section in each class — so every student is seen and heard.',
  },
] as const;

export const portalModules = [
  {
    name: 'Attendance',
    body: 'Marked by teachers every working day, visible to students and parents.',
  },
  {
    name: 'Marks',
    body: 'Unit tests, mid-terms, pre-boards and subject-wise reports, as they are evaluated.',
  },
  {
    name: 'Fees',
    body: 'Fee structure, invoices, online payment and receipts in one place.',
  },
  {
    name: 'Notices',
    body: 'Announcements for the whole college, one class or a single section.',
  },
] as const;
