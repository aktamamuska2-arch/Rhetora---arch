import { AppShell } from '@/components/AppShell';
import { MatriculationSessionView } from '@/components/matriculation/MatriculationSessionView';

export default function MatriculationSessionPage() {
  return (
    <AppShell focusMode>
      <main className="min-h-screen w-full px-4 sm:px-6 py-4 sm:py-8">
        <MatriculationSessionView />
      </main>
    </AppShell>
  );
}
