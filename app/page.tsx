import { AppShell } from '@/components/AppShell';
import { DashboardView } from '@/components/views/DashboardView';

export default function HomePage() {
  return (
    <AppShell>
      <DashboardView />
    </AppShell>
  );
}
