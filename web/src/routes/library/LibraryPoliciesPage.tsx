import { useMemo, useState } from 'react';
import {
  Edit3,
  Plus,
  ScrollText,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCog,
} from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useGetTeachers } from '@/hooks/useUsers';
import {
  useCreatePolicy,
  useDeletePolicy,
  usePolicies,
  useSetLibrarian,
  useUpdatePolicy,
} from '@/hooks/useLibrary';
import { useSetAccountant } from '@/hooks/useInventory';
import {
  Banner,
  Button,
  Card,
  FieldLabel,
  Input,
  PageHeader,
  Pill,
  SectionTitle,
  Select,
} from '@/components/ui/Primitives';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/Feedback';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import { formatRupees, parseWholeRupees } from '@/lib/library';
import type { LibraryPolicy } from '@/types/library';

type Role = 'Student' | 'Teacher' | 'Admin';
const ROLES: Role[] = ['Student', 'Teacher', 'Admin'];

type PolicyForm = {
  id: string | null;
  role: Role;
  maxBooks: string;
  loanDays: string;
  maxRenewals: string;
  finePerDay: string;
  holdDays: string;
};

const EMPTY_POLICY_FORM: PolicyForm = {
  id: null,
  role: 'Student',
  maxBooks: '3',
  loanDays: '14',
  maxRenewals: '1',
  finePerDay: '0',
  holdDays: '2',
};

const parseNonNegInt = (text: string): number | null => {
  const cleaned = text.trim();
  if (!/^\d+$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isSafeInteger(value) ? value : null;
};

export default function LibraryPoliciesPage() {
  usePageTitle('Library policies & access');

  const policiesQuery = usePolicies(true);
  const policies = useMemo(
    () => policiesQuery.data ?? [],
    [policiesQuery.data],
  );
  const createPolicy = useCreatePolicy();
  const updatePolicy = useUpdatePolicy();
  const deletePolicy = useDeletePolicy();

  const [form, setForm] = useState<PolicyForm | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LibraryPolicy | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const openCreate = () => {
    setFormError(null);
    const used = new Set(policies.map((policy) => policy.role));
    const nextRole = ROLES.find((candidate) => !used.has(candidate));
    if (!nextRole) {
      setNotice('A policy already exists for every role.');
      return;
    }
    setForm({ ...EMPTY_POLICY_FORM, role: nextRole });
  };

  const openEdit = (policy: LibraryPolicy) => {
    setFormError(null);
    setForm({
      id: policy.id,
      role: policy.role,
      maxBooks: String(policy.maxBooks),
      loanDays: String(policy.loanDays),
      maxRenewals: String(policy.maxRenewals),
      finePerDay: String(policy.finePerDay),
      holdDays: String(policy.holdDays),
    });
  };

  const submitPolicy = () => {
    if (!form) return;
    setFormError(null);
    const maxBooks = parseNonNegInt(form.maxBooks);
    const loanDays = parseNonNegInt(form.loanDays);
    const maxRenewals = parseNonNegInt(form.maxRenewals);
    const finePerDay = parseWholeRupees(form.finePerDay, 0);
    const holdDays = parseNonNegInt(form.holdDays);

    if (maxBooks === null) {
      setFormError('Max books must be a whole number, 0 or more.');
      return;
    }
    if (loanDays === null || loanDays < 1) {
      setFormError('Loan days must be a whole number, at least 1.');
      return;
    }
    if (maxRenewals === null) {
      setFormError('Max renewals must be a whole number, 0 or more.');
      return;
    }
    if (finePerDay === null) {
      setFormError('Fine per day must be whole rupees, 0 or more.');
      return;
    }
    if (holdDays === null || holdDays < 1) {
      setFormError('Hold days must be a whole number, at least 1.');
      return;
    }

    const onSuccess = () => {
      setNotice(
        form.id ? 'Policy updated.' : `Policy created for ${form.role}.`,
      );
      setForm(null);
    };
    const onError = (err: unknown) =>
      setFormError(friendlyErrorMessage(err));

    if (form.id) {
      updatePolicy.mutate(
        {
          id: form.id,
          body: {
            role: form.role,
            maxBooks,
            loanDays,
            maxRenewals,
            finePerDay,
            holdDays,
          },
        },
        { onSuccess, onError },
      );
    } else {
      createPolicy.mutate(
        {
          role: form.role,
          maxBooks,
          loanDays,
          maxRenewals,
          finePerDay,
          holdDays,
        },
        { onSuccess, onError },
      );
    }
  };

  const saving =
    createPolicy.isPending || updatePolicy.isPending;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Library policies & access"
        subtitle="Borrowing rules per role and which teachers can work the library desk."
      />

      {notice ? (
        <Banner tone="success" title="Done">
          {notice}
        </Banner>
      ) : null}

      <section className="space-y-3" aria-labelledby="policies-heading">
        <div className="flex items-center justify-between gap-3">
          <h2
            id="policies-heading"
            className="text-base font-semibold text-primary"
          >
            Borrowing policies
          </h2>
          <Button icon={Plus} size="sm" onClick={openCreate}>
            Add policy
          </Button>
        </div>

        {policiesQuery.isLoading ? (
          <SkeletonRows count={3} />
        ) : policiesQuery.isError ? (
          <Card>
            <ErrorState
              title="Couldn't load policies"
              subtitle={friendlyErrorMessage(policiesQuery.error)}
              onRetry={() => void policiesQuery.refetch()}
            />
          </Card>
        ) : policies.length === 0 ? (
          <Card>
            <EmptyState
              icon={ScrollText}
              title="No borrowing policies configured"
              subtitle="Add a policy for each role so loans and renewals can be issued."
              action={
                <Button icon={Plus} onClick={openCreate}>
                  Add policy
                </Button>
              }
            />
          </Card>
        ) : (
          <Card className="overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b border-muted bg-surface text-xs font-semibold tracking-wide text-subtle uppercase">
                  <tr>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Max books</th>
                    <th className="px-4 py-3">Loan days</th>
                    <th className="px-4 py-3">Max renewals</th>
                    <th className="px-4 py-3">Fine per day</th>
                    <th className="px-4 py-3">Hold days</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {policies.map((policy) => (
                    <tr
                      key={policy.id}
                      className="border-b border-muted last:border-b-0"
                    >
                      <td className="px-4 py-3">
                        <Pill label={policy.role} color="#2563EB" />
                      </td>
                      <td className="px-4 py-3 font-medium text-primary">
                        {policy.maxBooks}
                      </td>
                      <td className="px-4 py-3 text-label">
                        {policy.loanDays}
                      </td>
                      <td className="px-4 py-3 text-label">
                        {policy.maxRenewals}
                      </td>
                      <td className="px-4 py-3 text-label">
                        {formatRupees(policy.finePerDay)}
                      </td>
                      <td className="px-4 py-3 text-label">
                        {policy.holdDays}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={Edit3}
                            onClick={() => openEdit(policy)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={Trash2}
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget(policy);
                            }}
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </section>

      <LibrarianAccessSection />
      <AccountantAccessSection />

      <Modal
        open={!!form}
        onClose={() => !saving && setForm(null)}
        title={form?.id ? 'Edit policy' : 'Add policy'}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setForm(null)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button loading={saving} onClick={submitPolicy}>
              {form?.id ? 'Save changes' : 'Add policy'}
            </Button>
          </div>
        }
      >
        {form ? (
          <div className="space-y-3">
            {formError ? (
              <Banner tone="danger" title="Couldn't save this policy">
                {formError}
              </Banner>
            ) : null}
            <div>
              <FieldLabel htmlFor="policy-role">Role</FieldLabel>
              <Select
                id="policy-role"
                value={form.role}
                onChange={(event) =>
                  setForm({ ...form, role: event.target.value as Role })
                }
                disabled={saving}
              >
                {ROLES.map((roleOption) => (
                  <option key={roleOption} value={roleOption}>
                    {roleOption}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="policy-max-books">Max books</FieldLabel>
                <Input
                  id="policy-max-books"
                  inputMode="numeric"
                  value={form.maxBooks}
                  onChange={(event) =>
                    setForm({ ...form, maxBooks: event.target.value })
                  }
                  disabled={saving}
                />
              </div>
              <div>
                <FieldLabel htmlFor="policy-loan-days">Loan days</FieldLabel>
                <Input
                  id="policy-loan-days"
                  inputMode="numeric"
                  value={form.loanDays}
                  onChange={(event) =>
                    setForm({ ...form, loanDays: event.target.value })
                  }
                  disabled={saving}
                />
              </div>
              <div>
                <FieldLabel htmlFor="policy-max-renewals">
                  Max renewals
                </FieldLabel>
                <Input
                  id="policy-max-renewals"
                  inputMode="numeric"
                  value={form.maxRenewals}
                  onChange={(event) =>
                    setForm({ ...form, maxRenewals: event.target.value })
                  }
                  disabled={saving}
                />
              </div>
              <div>
                <FieldLabel htmlFor="policy-fine-per-day">
                  Fine per day (₹)
                </FieldLabel>
                <Input
                  id="policy-fine-per-day"
                  inputMode="numeric"
                  value={form.finePerDay}
                  onChange={(event) =>
                    setForm({ ...form, finePerDay: event.target.value })
                  }
                  disabled={saving}
                />
              </div>
              <div>
                <FieldLabel htmlFor="policy-hold-days">Hold days</FieldLabel>
                <Input
                  id="policy-hold-days"
                  inputMode="numeric"
                  value={form.holdDays}
                  onChange={(event) =>
                    setForm({ ...form, holdDays: event.target.value })
                  }
                  disabled={saving}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Days a ready reservation is held for pickup.
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete policy"
        message={
          deleteTarget
            ? `Delete the ${deleteTarget.role} borrowing policy? Borrowers with that role will not be able to borrow until another policy exists.`
            : undefined
        }
        confirmLabel="Delete policy"
        danger
        loading={deletePolicy.isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          setDeleteError(null);
          deletePolicy.mutate(deleteTarget.id, {
            onSuccess: () => {
              setDeleteTarget(null);
              setNotice('Policy deleted.');
            },
            onError: (err) => setDeleteError(friendlyErrorMessage(err)),
          });
        }}
        onClose={() => !deletePolicy.isPending && setDeleteTarget(null)}
      >
        {deleteError ? (
          <Banner
            tone="danger"
            title="Couldn't delete this policy"
            className="mt-3"
          >
            {deleteError}
          </Banner>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}

function LibrarianAccessSection() {
  const teachersQuery = useGetTeachers();
  const setLibrarian = useSetLibrarian();
  const teachers = useMemo(
    () => teachersQuery.data ?? [],
    [teachersQuery.data],
  );
  const [pendingTeacherId, setPendingTeacherId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{
    teacherId: string;
    name: string;
    grant: boolean;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const submit = () => {
    if (!confirm) return;
    setError(null);
    setPendingTeacherId(confirm.teacherId);
    setLibrarian.mutate(
      { userId: confirm.teacherId, isLibrarian: confirm.grant },
      {
        onSuccess: () => {
          setNotice(
            confirm.grant
              ? `${confirm.name} can now work the library desk.`
              : `Library desk access removed from ${confirm.name}.`,
          );
          setConfirm(null);
        },
        onError: (err) => {
          setError(friendlyErrorMessage(err));
          setConfirm(null);
        },
        onSettled: () => setPendingTeacherId(null),
      },
    );
  };

  return (
    <section className="space-y-3" aria-labelledby="librarian-access-heading">
      <div>
        <h2
          id="librarian-access-heading"
          className="text-base font-semibold text-primary"
        >
          Librarian access
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Grant active teachers the library desk: issue and return books, record
          cash fines and manage the catalogue.
        </p>
      </div>

      {notice ? (
        <Banner tone="success" title="Done">
          {notice}
        </Banner>
      ) : null}
      {error ? (
        <Banner tone="danger" title="Couldn't update librarian access">
          {error}
        </Banner>
      ) : null}

      {teachersQuery.isLoading ? (
        <SkeletonRows count={4} />
      ) : teachersQuery.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load teachers"
            subtitle={friendlyErrorMessage(teachersQuery.error)}
            onRetry={() => void teachersQuery.refetch()}
          />
        </Card>
      ) : teachers.length === 0 ? (
        <Card>
          <EmptyState
            icon={UserCog}
            title="No active teachers"
            subtitle="Add an active teacher before granting library desk access."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="border-b border-muted bg-surface text-xs font-semibold tracking-wide text-subtle uppercase">
                <tr>
                  <th className="px-4 py-3">Teacher</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {teachers.map((teacher) => {
                  const status = teacher.isLibrarian;
                  return (
                    <tr
                      key={teacher.id}
                      className="border-b border-muted last:border-b-0"
                    >
                      <td className="px-4 py-3 font-semibold text-primary">
                        {teacher.name}
                      </td>
                      <td className="px-4 py-3">
                        <Pill
                          label={status ? 'Librarian' : 'Not librarian'}
                          color={status ? '#16A34A' : '#6B7280'}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {status ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              icon={ShieldOff}
                              disabled={pendingTeacherId === teacher.id}
                              onClick={() => {
                                setError(null);
                                setConfirm({
                                  teacherId: teacher.id,
                                  name: teacher.name,
                                  grant: false,
                                });
                              }}
                            >
                              Revoke access
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={ShieldCheck}
                              disabled={pendingTeacherId === teacher.id}
                              onClick={() => {
                                setError(null);
                                setConfirm({
                                  teacherId: teacher.id,
                                  name: teacher.name,
                                  grant: true,
                                });
                              }}
                            >
                              Grant access
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={!!confirm}
        title={
          confirm?.grant ? 'Grant library access' : 'Revoke library access'
        }
        message={
          confirm
            ? confirm.grant
              ? `Allow ${confirm.name} to work the library desk? They will be able to issue books, record returns, and mark cash fines paid or waived (except their own).`
              : `Remove library desk access from ${confirm.name}? They keep their normal teacher screens and will no longer see the desk.`
            : undefined
        }
        confirmLabel={confirm?.grant ? 'Grant access' : 'Revoke access'}
        danger={!confirm?.grant}
        loading={setLibrarian.isPending}
        onConfirm={submit}
        onClose={() => !setLibrarian.isPending && setConfirm(null)}
      />

      <Card>
        <SectionTitle title="How access works" />
        <p className="text-xs text-muted-foreground">
          Librarians cannot issue books to themselves and cannot settle their
          own fines — another librarian must do either. Access is derived from
          the teacher’s account, so revoking it takes effect as soon as their
          next request is checked.
        </p>
      </Card>
    </section>
  );
}

function AccountantAccessSection() {
  const teachersQuery = useGetTeachers();
  const setAccountant = useSetAccountant();
  const teachers = useMemo(
    () => teachersQuery.data ?? [],
    [teachersQuery.data],
  );
  const [pendingTeacherId, setPendingTeacherId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{
    teacherId: string;
    name: string;
    grant: boolean;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const submit = () => {
    if (!confirm) return;
    setError(null);
    setPendingTeacherId(confirm.teacherId);
    setAccountant.mutate(
      { userId: confirm.teacherId, isAccountant: confirm.grant },
      {
        onSuccess: () => {
          setNotice(
            confirm.grant
              ? `${confirm.name} can now manage inventory.`
              : `Inventory access removed from ${confirm.name}.`,
          );
          setConfirm(null);
        },
        onError: (err) => {
          setError(friendlyErrorMessage(err));
          setConfirm(null);
        },
        onSettled: () => setPendingTeacherId(null),
      },
    );
  };

  return (
    <section className="space-y-3" aria-labelledby="accountant-access-heading">
      <div>
        <h2
          id="accountant-access-heading"
          className="text-base font-semibold text-primary"
        >
          Accountant / inventory access
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Grant active teachers access to inventory: items, categories,
          purchases, issues, returns, write-offs and stock adjustments. This
          does not grant any fee access.
        </p>
      </div>

      {notice ? (
        <Banner tone="success" title="Done">
          {notice}
        </Banner>
      ) : null}
      {error ? (
        <Banner tone="danger" title="Couldn't update inventory access">
          {error}
        </Banner>
      ) : null}

      {teachersQuery.isLoading ? (
        <SkeletonRows count={4} />
      ) : teachersQuery.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load teachers"
            subtitle={friendlyErrorMessage(teachersQuery.error)}
            onRetry={() => void teachersQuery.refetch()}
          />
        </Card>
      ) : teachers.length === 0 ? (
        <Card>
          <EmptyState
            icon={UserCog}
            title="No active teachers"
            subtitle="Add an active teacher before granting inventory access."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="border-b border-muted bg-surface text-xs font-semibold tracking-wide text-subtle uppercase">
                <tr>
                  <th className="px-4 py-3">Teacher</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {teachers.map((teacher) => {
                  const status = teacher.isAccountant;
                  return (
                    <tr
                      key={teacher.id}
                      className="border-b border-muted last:border-b-0"
                    >
                      <td className="px-4 py-3 font-semibold text-primary">
                        {teacher.name}
                      </td>
                      <td className="px-4 py-3">
                        <Pill
                          label={status ? 'Accountant' : 'Not accountant'}
                          color={status ? '#16A34A' : '#6B7280'}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {status ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              icon={ShieldOff}
                              disabled={pendingTeacherId === teacher.id}
                              onClick={() => {
                                setError(null);
                                setConfirm({
                                  teacherId: teacher.id,
                                  name: teacher.name,
                                  grant: false,
                                });
                              }}
                            >
                              Revoke access
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={ShieldCheck}
                              disabled={pendingTeacherId === teacher.id}
                              onClick={() => {
                                setError(null);
                                setConfirm({
                                  teacherId: teacher.id,
                                  name: teacher.name,
                                  grant: true,
                                });
                              }}
                            >
                              Grant access
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={!!confirm}
        title={
          confirm?.grant ? 'Grant inventory access' : 'Revoke inventory access'
        }
        message={
          confirm
            ? confirm.grant
              ? `Allow ${confirm.name} to manage inventory? They will be able to add items, record purchases, issues, returns, write-offs and stock adjustments.`
              : `Remove inventory access from ${confirm.name}? They keep their normal teacher screens and lose access to inventory.`
            : undefined
        }
        confirmLabel={confirm?.grant ? 'Grant access' : 'Revoke access'}
        danger={!confirm?.grant}
        loading={setAccountant.isPending}
        onConfirm={submit}
        onClose={() => !setAccountant.isPending && setConfirm(null)}
      />

      <Card>
        <SectionTitle title="How access works" />
        <p className="text-xs text-muted-foreground">
          Inventory access applies to every inventory route and does not change
          fee permissions. Access is derived from the teacher’s account, so
          revoking it takes effect on their next request.
        </p>
      </Card>
    </section>
  );
}
