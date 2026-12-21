import { AppShell } from '@/components/AppShell';
import { PracticeView } from '@/components/views/PracticeView';

export default async function PracticePage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; passageId?: string }>;
}) {
  const sp = await searchParams;
  const initialTab =
    sp.mode === 'extensive'
      ? 'extensive'
      : sp.mode === 'bank'
        ? 'bank'
        : 'hub';

  return (
    <AppShell>
      <PracticeView initialTab={initialTab} initialPassageId={sp.passageId} />
    </AppShell>
  );
}
