export const REDIS_CLIENT_AUTH = 'REDIS_CLIENT_AUTH';
export const REDIS_CLIENT_PROFILE = 'REDIS_CLIENT_PROFILE';
export const REDIS_CLIENT_TIMETABLE = 'REDIS_CLIENT_TIMETABLE';
export const REDIS_CLIENT_ATTENDANCE = 'REDIS_CLIENT_ATTENDANCE';
export const REDIS_CLIENT_CALENDAR = 'REDIS_CLIENT_CALENDAR';
export const REDIS_CLIENT_ANNOUNCEMENT = 'REDIS_CLIENT_ANNOUNCEMENT';
export const REDIS_CLIENT_SECTIONS = 'REDIS_CLIENT_SECTIONS';

export type RedisModuleKey =
  | 'auth'
  | 'profile'
  | 'timetable'
  | 'attendance'
  | 'calendar'
  | 'announcement'
  | 'sections';

export interface RedisModuleSpec {
  token: string;
  urlEnv: string;
  dbEnv: string;
  /** Module name used in connection logs. */
  label: string;
}

export const REDIS_MODULE_SPECS: Record<RedisModuleKey, RedisModuleSpec> = {
  auth: {
    token: REDIS_CLIENT_AUTH,
    urlEnv: 'REDIS_AUTH_URL',
    dbEnv: 'REDIS_AUTH_DB',
    label: 'auth',
  },
  profile: {
    token: REDIS_CLIENT_PROFILE,
    urlEnv: 'REDIS_PROFILE_URL',
    dbEnv: 'REDIS_PROFILE_DB',
    label: 'profile',
  },
  timetable: {
    token: REDIS_CLIENT_TIMETABLE,
    urlEnv: 'REDIS_TIMETABLE_URL',
    dbEnv: 'REDIS_TIMETABLE_DB',
    label: 'timetable',
  },
  attendance: {
    token: REDIS_CLIENT_ATTENDANCE,
    urlEnv: 'REDIS_ATTENDANCE_URL',
    dbEnv: 'REDIS_ATTENDANCE_DB',
    label: 'attendance',
  },
  calendar: {
    token: REDIS_CLIENT_CALENDAR,
    urlEnv: 'REDIS_CALENDAR_URL',
    dbEnv: 'REDIS_CALENDAR_DB',
    label: 'calendar',
  },
  announcement: {
    token: REDIS_CLIENT_ANNOUNCEMENT,
    urlEnv: 'REDIS_ANNOUNCEMENT_URL',
    dbEnv: 'REDIS_ANNOUNCEMENT_DB',
    label: 'announcement',
  },
  sections: {
    token: REDIS_CLIENT_SECTIONS,
    urlEnv: 'REDIS_SECTIONS_URL',
    dbEnv: 'REDIS_SECTIONS_DB',
    label: 'sections',
  },
};
