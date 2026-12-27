import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  PageHeader,
  PillTabs,
  StatCard,
} from '@/components/ui/Primitives';
import { OverviewTab } from '@/components/school/OverviewTab';
import { StudentsTab } from '@/components/school/StudentsTab';
import { StaffingTab } from '@/components/school/StaffingTab';
import { YearEndTab } from '@/components/school/YearEndTab';

type SchoolTab = 'overview' | 'students' | 'staffing' | 'year-end';

const TABS: { value: SchoolTab; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'students', label: 'Students' },
  { value: 'staffing', label: 'Staffing' },
  { value: 'year-end', label: 'Year-end' },
];

export default function SchoolPage() {
  usePageTitle('College');
  const { user } = useAuth();
  const [tab, setTab] = useState<SchoolTab>('overview');

  const school = user?.school ?? null;

  return (
    <div className="space-y-5">
      <PageHeader title="College" subtitle={school?.name ?? 'Your college'} />

      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard label="Students" value={school?.noOfStudents ?? 0} />
        <StatCard label="Teachers" value={school?.noOfTeacher ?? 0} />
      </div>

      {school?.noOfBoys != null || school?.noOfGirls != null ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <StatCard label="Boys" value={school?.noOfBoys ?? 0} />
          <StatCard label="Girls" value={school?.noOfGirls ?? 0} />
        </div>
      ) : null}

      <PillTabs options={TABS} value={tab} onChange={setTab} />

      {tab === 'overview' ? <OverviewTab /> : null}
      {tab === 'students' ? <StudentsTab /> : null}
      {tab === 'staffing' ? <StaffingTab /> : null}
      {tab === 'year-end' ? <YearEndTab /> : null}
    </div>
  );
}
