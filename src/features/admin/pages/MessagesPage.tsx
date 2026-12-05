import { useEffect, useState } from 'react';
import { Mail, Trash2 } from 'lucide-react';
import { Button, Card, ConfirmDialog, EmptyState, ErrorState, PageHeader, Pagination, Select, SkeletonRows, StatusBadge, Tabs, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatDateTime } from '@/lib/utils';
import type { ContactMessageRow, MessageStatus } from '@/types/database';
import { useDeleteMessage, useMessages, useUpdateMessage } from '../api';

type Filter = 'all' | MessageStatus;

export default function MessagesPage() {
  useDocumentTitle('Messages');
  const { user } = useAuth();
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>('new');
  const [page, setPage] = useState(1);
  const [toDelete, setToDelete] = useState<ContactMessageRow | null>(null);
  const pageSize = 20;
  useEffect(() => setPage(1), [filter]);
  const messages = useMessages(filter === 'all' ? null : filter, page, pageSize);
  const update = useUpdateMessage();
  const del = useDeleteMessage();

  async function setStatus(m: ContactMessageRow, status: MessageStatus) {
    try {
      await update.mutateAsync({ id: m.id, status, handledBy: status === 'new' ? null : user?.id ?? null });
    } catch (e) {
      toast.fromError(e, 'Status not changed');
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Inbox" title="Contact messages" description="Enquiries sent from the public contact form." />
      <Tabs<Filter> value={filter} onChange={setFilter} items={[{ value: 'new', label: 'New' }, { value: 'read', label: 'Read' }, { value: 'resolved', label: 'Resolved' }, { value: 'all', label: 'All' }]} />
      {messages.isLoading ? <SkeletonRows rows={6} /> : messages.isError ? <ErrorState error={messages.error} onRetry={() => messages.refetch()} /> : !messages.data?.items.length ? (
        <EmptyState icon={<Mail className="h-6 w-6" />} title="No messages" description={filter === 'new' ? 'You are all caught up.' : undefined} />
      ) : (
        <div className="space-y-3">
          {messages.data.items.map((m) => (
            <Card key={m.id} className="p-5 sm:p-6">
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><h2 className="font-medium text-ink">{m.subject}</h2><StatusBadge status={m.status} /></div>
                  <p className="mt-1 text-sm text-ink-muted">
                    {m.full_name} · <a className="text-brand-700 hover:underline" href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject}`)}`}>{m.email}</a>
                    {m.phone && <> · <a className="hover:underline" href={`tel:${m.phone}`}>{m.phone}</a></>} · {formatDateTime(m.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Select aria-label="Message status" value={m.status} disabled={update.isPending} onChange={(e) => setStatus(m, e.target.value as MessageStatus)} className="h-9 w-32 text-sm">
                    <option value="new">New</option><option value="read">Read</option><option value="resolved">Resolved</option>
                  </Select>
                  <Button variant="ghost" size="icon" onClick={() => setToDelete(m)} aria-label="Delete message"><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
              <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{m.message}</p>
            </Card>
          ))}
          <Pagination page={page} pageSize={pageSize} total={messages.data.total} onPageChange={setPage} />
        </div>
      )}
      <ConfirmDialog open={!!toDelete} tone="danger" title="Delete this message?" description="This cannot be undone." confirmLabel="Delete" loading={del.isPending}
        onConfirm={async () => { try { await del.mutateAsync(toDelete!.id); toast.success('Message deleted'); } catch (e) { toast.fromError(e); } finally { setToDelete(null); } }}
        onCancel={() => setToDelete(null)} />
    </div>
  );
}
