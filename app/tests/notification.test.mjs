import test from 'node:test';
import assert from 'node:assert/strict';
import {
  notificationArraySchema,
  notificationTypeEnum,
} from '../src/types/notification.ts';
import { notificationMetaFor } from '../components/notifications/notificationMeta.ts';
import { MeResponseSchema } from '../src/types/auth.ts';

const base = {
  id: 'n1',
  userId: 'u1',
  title: 'Title',
  body: 'Body',
  isRead: false,
  createdAt: '2026-12-30T10:00:00Z',
};

test('unknown notification types render generically without failing the list', () => {
  const parsed = notificationArraySchema.parse([
    { ...base, type: 'SomeFutureNotification' },
    { ...base, id: 'n2', type: 'InventoryWriteOffRequested' },
    { ...base, id: 'n3', type: 'InventoryWriteOffDecided' },
    { ...base, id: 'n4', type: 'InventoryFineAdded' },
  ]);
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].type, 'Unknown');
  assert.equal(parsed[1].type, 'InventoryWriteOffRequested');
  assert.equal(parsed[2].type, 'InventoryWriteOffDecided');
  assert.equal(parsed[3].type, 'InventoryFineAdded');
  assert.equal(notificationMetaFor('InventoryFineAdded').label, 'Inventory fine added');
  assert.equal(notificationTypeEnum.parse('FutureType'), 'Unknown');
  assert.equal(notificationMetaFor('Unknown').label, 'Notification');
  assert.equal(notificationMetaFor('FutureType').label, 'Notification');
});

test('/auth/me isInCharge defaults to false when the backend omits it', () => {
  const response = MeResponseSchema.parse({
    data: {
      id: 'u1',
      role: 'Teacher',
      isActive: true,
      details: null,
      school: null,
      section: null,
      combination: null,
      language: null,
      teachingSubjects: [],
      classTeacherOf: null,
    },
  });
  assert.equal(response.data.isInCharge, false);

  const assigned = MeResponseSchema.parse({
    data: {
      id: 'u1',
      role: 'Teacher',
      isActive: true,
      isInCharge: true,
      details: null,
      school: null,
      section: null,
      combination: null,
      language: null,
      teachingSubjects: [],
      classTeacherOf: null,
    },
  });
  assert.equal(assigned.data.isInCharge, true);
});
