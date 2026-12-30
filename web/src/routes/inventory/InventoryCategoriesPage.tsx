import { useMemo, useState } from 'react';
import {
  Edit3,
  FolderPlus,
  Trash2,
} from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  useCreateInventoryCategory,
  useDeleteInventoryCategory,
  useInventoryCategories,
  useUpdateInventoryCategory,
} from '@/hooks/useInventory';
import {
  Banner,
  Button,
  Card,
  FieldLabel,
  Input,
  PageHeader,
  SectionTitle,
} from '@/components/ui/Primitives';
import {
  EmptyState,
  ErrorState,
  SkeletonRows,
} from '@/components/ui/Feedback';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import type { InventoryCategory } from '@/types/inventory';

export default function InventoryCategoriesPage() {
  usePageTitle('Inventory categories');
  const categoriesQuery = useInventoryCategories(true);
  const categories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data],
  );
  const createCategory = useCreateInventoryCategory();
  const updateCategory = useUpdateInventoryCategory();
  const deleteCategory = useDeleteInventoryCategory();

  const [newName, setNewName] = useState('');
  const [form, setForm] = useState<{ id: string; name: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InventoryCategory | null>(
    null,
  );
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);

  const submitCreate = () => {
    setCreateError(null);
    const name = newName.trim();
    if (!name) {
      setCreateError('Category name is required.');
      return;
    }
    createCategory.mutate(name, {
      onSuccess: () => {
        setNewName('');
        setNotice('Category created.');
      },
      onError: (err) => setCreateError(friendlyErrorMessage(err)),
    });
  };

  const submitRename = () => {
    if (!form) return;
    setFormError(null);
    const name = form.name.trim();
    if (!name) {
      setFormError('Category name is required.');
      return;
    }
    updateCategory.mutate(
      { id: form.id, name },
      {
        onSuccess: () => {
          setForm(null);
          setNotice('Category renamed.');
        },
        onError: (err) => setFormError(friendlyErrorMessage(err)),
      },
    );
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    deleteCategory.mutate(deleteTarget.id, {
      onSuccess: () => {
        setDeleteTarget(null);
        setNotice('Category deleted.');
      },
      onError: (err) => setDeleteError(friendlyErrorMessage(err)),
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Categories"
        subtitle="Group items for filtering and reports. Categories with items cannot be deleted."
      />

      {notice ? (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
        >
          {notice}
        </div>
      ) : null}

      <Card>
        <SectionTitle title="Add category" />
        {createError ? (
          <Banner tone="danger" title="Couldn't add category" className="mb-3">
            {createError}
          </Banner>
        ) : null}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <FieldLabel htmlFor="inventory-new-category">Name</FieldLabel>
            <Input
              id="inventory-new-category"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="Lab supplies"
              disabled={createCategory.isPending}
            />
          </div>
          <Button
            icon={FolderPlus}
            loading={createCategory.isPending}
            onClick={submitCreate}
          >
            Add category
          </Button>
        </div>
      </Card>

      {categoriesQuery.isLoading ? (
        <SkeletonRows count={4} />
      ) : categoriesQuery.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load categories"
            subtitle={friendlyErrorMessage(categoriesQuery.error)}
            onRetry={() => void categoriesQuery.refetch()}
          />
        </Card>
      ) : categories.length === 0 ? (
        <Card>
          <EmptyState
            title="No categories yet"
            subtitle="Add one above, then assign items to it."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="border-b border-muted bg-surface text-xs font-semibold tracking-wide text-subtle uppercase">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3 text-right">Items</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((category) => (
                  <tr
                    key={category.id}
                    className="border-b border-muted last:border-b-0"
                  >
                    <td className="px-4 py-3 font-semibold text-primary">
                      {category.name}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                      {category._count?.items ?? 0}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={Edit3}
                          onClick={() => {
                            setFormError(null);
                            setForm({ id: category.id, name: category.name });
                          }}
                        >
                          Rename
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={Trash2}
                          disabled={(category._count?.items ?? 0) > 0}
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget(category);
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

      <Modal
        open={!!form}
        onClose={() => !updateCategory.isPending && setForm(null)}
        title="Rename category"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setForm(null)}
              disabled={updateCategory.isPending}
            >
              Cancel
            </Button>
            <Button
              loading={updateCategory.isPending}
              onClick={submitRename}
            >
              Save changes
            </Button>
          </div>
        }
      >
        {form ? (
          <div className="space-y-3">
            {formError ? (
              <Banner tone="danger" title="Couldn't rename category">
                {formError}
              </Banner>
            ) : null}
            <div>
              <FieldLabel htmlFor="inventory-rename-category">Name</FieldLabel>
              <Input
                id="inventory-rename-category"
                value={form.name}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
                disabled={updateCategory.isPending}
              />
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete category"
        message={
          deleteTarget
            ? `Delete "${deleteTarget.name}"? Only empty categories can be deleted.`
            : undefined
        }
        confirmLabel="Delete category"
        danger
        loading={deleteCategory.isPending}
        onConfirm={confirmDelete}
        onClose={() => !deleteCategory.isPending && setDeleteTarget(null)}
      >
        {deleteError ? (
          <Banner tone="danger" title="Couldn't delete category" className="mt-3">
            {deleteError}
          </Banner>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
