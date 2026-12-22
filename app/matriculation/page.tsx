import { AppShell } from '@/components/AppShell';
import { MatriculationDashboard } from '@/components/matriculation/MatriculationDashboard';

export default function MatriculationPage() {
  return (
    <AppShell>
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 lg:pb-12">
        <MatriculationDashboard />
      </main>
    </AppShell>
  );
}
