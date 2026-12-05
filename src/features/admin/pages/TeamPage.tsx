import { useState } from 'react';
import { Crown, KeyRound, Search, ShieldCheck, UserMinus } from 'lucide-react';
import {
  Alert, Badge, Button, Card, CardBody, CardHeader, ConfirmDialog, EmptyState, ErrorState, Field, Input, PageHeader, Select, SkeletonRows, StatusBadge,
  TBody, THead, Table, Td, Th, Tr, useToast,
} from '@/components/ui';
import { ROLE_LABELS, useAuth } from '@/features/auth/AuthProvider';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { getErrorMessage } from '@/lib/errors';
import { formatDate, formatDateTime, formatRelative } from '@/lib/utils';
import type { AccountStatus, AppRole } from '@/types/database';
import { findUser, useAuditLog, useSetUserRole, useTeam, useTransferOwnership } from '../api';

type FoundUser = { id: string; email: string; full_name: string; role: AppRole; status: AccountStatus };
type Pending =
  | { kind: 'role'; user: { id: string; name: string; role: AppRole }; role: AppRole }
  | { kind: 'transfer'; user: { id: string; name: string } };

const ASSIGNABLE: AppRole[] = ['content_manager', 'admin', 'student'];

export default function TeamPage() {
  useDocumentTitle('Team & access');
  const { user, isOwner, refreshProfile } = useAuth();
  const toast = useToast();
  const team = useTeam();
  const audit = useAuditLog();
  const setRole = useSetUserRole();
  const transfer = useTransferOwnership();
  const [email, setEmail] = useState('');
  const [searching, setSearching] = useState(false);
  const [found, setFound] = useState<FoundUser[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [newRole, setNewRole] = useState<AppRole>('content_manager');
  const [pending, setPending] = useState<Pending | null>(null);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setSearchError(null);
    setFound(null);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setSearchError('Enter the full email address the person registered with.'); return; }
    setSearching(true);
    try {
      setFound(await findUser(email.trim()));
    } catch (err) {
      setSearchError(getErrorMessage(err));
    } finally {
      setSearching(false);
    }
  }

  function canChange(role: AppRole, target: AppRole) {
    if (role === 'owner') return false;
    if (!isOwner && (role === 'admin' || target === 'admin')) return false;
    return true;
  }

  async function confirm() {
    if (!pending) return;
    try {
      if (pending.kind === 'role') {
        await setRole.mutateAsync({ userId: pending.user.id, role: pending.role });
        toast.success(pending.role === 'student' ? 'Staff access revoked' : `${pending.user.name} is now ${ROLE_LABELS[pending.role]}`);
        setFound(null);
        setEmail('');
      } else {
        await transfer.mutateAsync(pending.user.id);
        await refreshProfile();
        toast.success('Ownership transferred', `${pending.user.name} is now the owner. You remain an administrator.`);
      }
    } catch (e) {
      toast.fromError(e, 'Change not applied');
    } finally {
      setPending(null);
    }
  }

  const dialog = !pending ? null : pending.kind === 'transfer'
    ? { title: `Transfer ownership to ${pending.user.name}?`, description: 'They become the only owner and can manage administrators. You become an administrator, and only the new owner can change that. Use this when handing the platform over to the client.', label: 'Transfer ownership', tone: 'danger' as const }
    : pending.role === 'student'
      ? { title: `Revoke staff access for ${pending.user.name}?`, description: 'They keep their account as a student but lose access to the admin portal immediately. Use this to remove developer or former-staff access.', label: 'Revoke access', tone: 'danger' as const }
      : { title: `Make ${pending.user.name} ${ROLE_LABELS[pending.role]}?`, description: pending.role === 'admin' ? 'Administrators manage content, exams, students, messages and content managers.' : 'Content managers create and publish questions, subjects and exams. They cannot manage students or staff.', label: 'Confirm', tone: 'primary' as const };

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Security" title="Team & access" description="Roles are stored server-side and enforced by the database. Nobody can change their own role, and only the owner can appoint or remove administrators." />

      <Card>
        <CardHeader title="Add a team member" description="The person must first create an account with the public registration form. Staff roles can never be self-assigned." />
        <CardBody>
          <form onSubmit={search} className="flex flex-col gap-3 sm:flex-row sm:items-end" noValidate>
            <Field label="Email address" htmlFor="team-email" error={searchError ?? undefined} className="flex-1">
              <Input id="team-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
            </Field>
            <Button type="submit" variant="secondary" loading={searching} leftIcon={<Search className="h-4 w-4" />}>Find account</Button>
          </form>
          {found && (found.length === 0 ? <Alert tone="warning" className="mt-4">No account uses this email address. Ask the person to register first.</Alert> : found.map((f) => (
            <div key={f.id} className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-ice-50 p-4 ring-1 ring-ice-200">
              <div className="min-w-0 flex-1"><p className="font-medium text-ink">{f.full_name || f.email}</p><p className="text-sm text-ink-muted">{f.email} · currently {ROLE_LABELS[f.role]}{f.status !== 'active' && ' · suspended'}</p></div>
              {f.id === user?.id ? <p className="text-sm text-ink-muted">This is your account.</p> : f.role === 'owner' ? <Badge tone="brand">Owner</Badge> : (
                <>
                  <Select aria-label="New role" value={newRole} onChange={(e) => setNewRole(e.target.value as AppRole)} className="w-48">
                    {ASSIGNABLE.filter((r) => r !== f.role && canChange(f.role, r)).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                  </Select>
                  <Button disabled={newRole === f.role || !canChange(f.role, newRole)} onClick={() => setPending({ kind: 'role', user: { id: f.id, name: f.full_name || f.email, role: f.role }, role: newRole })}>Apply</Button>
                </>
              )}
            </div>
          )))}
          {!isOwner && <p className="mt-3 text-xs text-ink-muted">Only the owner can grant or revoke administrator access. You can add or remove content managers.</p>}
        </CardBody>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader title="Current staff" />
        {team.isLoading ? <CardBody><SkeletonRows rows={4} /></CardBody> : team.isError ? <CardBody><ErrorState error={team.error} onRetry={() => team.refetch()} /></CardBody> : !team.data?.length ? <CardBody><EmptyState title="No staff accounts" /></CardBody> : (
          <Table>
            <THead><tr><Th>Member</Th><Th>Role</Th><Th>Status</Th><Th>Since</Th><Th>Last seen</Th><Th className="text-right">Actions</Th></tr></THead>
            <TBody>
              {team.data.map((m) => {
                const self = m.id === user?.id;
                return (
                  <Tr key={m.id}>
                    <Td><span className="font-medium text-ink">{m.full_name || '—'}{self && <span className="ml-1.5 text-xs text-ink-faint">(you)</span>}</span><span className="block text-xs text-ink-muted">{m.email}</span></Td>
                    <Td><Badge tone={m.role === 'owner' ? 'brand' : m.role === 'admin' ? 'teal' : 'neutral'}>{m.role === 'owner' && <Crown className="mr-1 h-3 w-3" aria-hidden />}{ROLE_LABELS[m.role]}</Badge></Td>
                    <Td><StatusBadge status={m.status} /></Td>
                    <Td className="text-ink-muted">{formatDate(m.role_since)}{m.granted_by_name && <span className="block text-xs">by {m.granted_by_name}</span>}</Td>
                    <Td className="text-ink-muted">{m.last_seen_at ? formatRelative(m.last_seen_at) : 'Never'}</Td>
                    <Td className="text-right">
                      {!self && m.role !== 'owner' && (
                        <div className="flex justify-end gap-1.5">
                          {isOwner && m.role === 'admin' && m.status === 'active' && (
                            <Button size="sm" variant="outline" leftIcon={<KeyRound className="h-3.5 w-3.5" />} onClick={() => setPending({ kind: 'transfer', user: { id: m.id, name: m.full_name || m.email } })}>Make owner</Button>
                          )}
                          {canChange(m.role, 'student') && (
                            <Button size="sm" variant="ghost" leftIcon={<UserMinus className="h-3.5 w-3.5" />} onClick={() => setPending({ kind: 'role', user: { id: m.id, name: m.full_name || m.email, role: m.role }, role: 'student' })}>Revoke</Button>
                          )}
                        </div>
                      )}
                    </Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>

      {isOwner && (
        <Alert tone="info" title="Handing over the platform">
          To hand the platform to the client: ask them to register, appoint them administrator, then use “Make owner”. The new owner can then revoke developer access from this page.
        </Alert>
      )}

      <Card className="overflow-hidden">
        <CardHeader title="Audit log" description="The 50 most recent security-relevant actions." action={<ShieldCheck className="h-5 w-5 text-ink-faint" aria-hidden />} />
        {audit.isLoading ? <CardBody><SkeletonRows rows={5} /></CardBody> : audit.isError ? <CardBody><ErrorState error={audit.error} onRetry={() => audit.refetch()} /></CardBody> : !audit.data?.length ? <CardBody><p className="text-sm text-ink-muted">No entries yet.</p></CardBody> : (
          <Table>
            <THead><tr><Th>When</Th><Th>Who</Th><Th>Action</Th><Th>Details</Th></tr></THead>
            <TBody>
              {audit.data.map((a) => (
                <Tr key={a.id}>
                  <Td className="whitespace-nowrap text-ink-muted">{formatDateTime(a.created_at)}</Td>
                  <Td>{a.actor?.full_name || a.actor?.email || 'System'}</Td>
                  <Td><code className="rounded bg-ice-100 px-1.5 py-0.5 text-xs">{a.action}</code></Td>
                  <Td className="max-w-md truncate text-xs text-ink-muted" title={JSON.stringify(a.details)}>{a.details && typeof a.details === 'object' ? Object.entries(a.details).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join(' · ') : ''}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      {dialog && <ConfirmDialog open tone={dialog.tone} title={dialog.title} description={dialog.description} confirmLabel={dialog.label}
        loading={setRole.isPending || transfer.isPending} onConfirm={confirm} onCancel={() => setPending(null)} />}
    </div>
  );
}
