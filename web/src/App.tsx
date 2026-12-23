// Le cadre de Vibe Design et les pages.
import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router';
import { FolderKanban, ListTodo, Rows3 } from 'lucide-react';
import { AppShell, SidebarSection, StatusRow, type NavItem } from 'vibe-design';
import { useProjects, useSync } from '@/lib/queries';
import { Accueil } from '@/pages/Accueil';
import { Projet } from '@/pages/Projet';
import { AFaire } from '@/pages/AFaire';
import { Ensemble } from '@/pages/Ensemble';

export function App() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  const { data: projects } = useProjects();
  const { data: sync } = useSync();
  const nav: NavItem[] = [
    { to: '/', label: 'Projets', icon: FolderKanban, end: true },
    { to: '/ensemble', label: 'Vue d’ensemble', icon: Rows3 },
    { to: '/a-faire', label: 'À faire', icon: ListTodo },
  ];
  const open = projects?.reduce((n, p) => n + p.open + p.doing, 0);
  const status = (
    <SidebarSection title="État">
      <StatusRow label="Projets" value={projects ? String(projects.filter((p) => !p.archived).length) : '…'} tone="info" />
      <StatusRow label="Tâches ouvertes" value={open === undefined ? '…' : String(open)} tone="info" />
      <StatusRow label="Todo" value={!sync ? '…' : sync.ok ? 'relié' : 'injoignable'} tone={!sync ? 'off' : sync.ok ? 'good' : 'warn'} title={sync?.error ?? undefined} />
    </SidebarSection>
  );
  return (
    <AppShell brand={{ name: 'Projets', tagline: 'les idées à dépiler', icon: '/icon.svg' }} nav={nav} sidebar={status}>
      <Routes>
        <Route path="/" element={<Accueil />} />
        <Route path="/ensemble" element={<Ensemble />} />
        <Route path="/a-faire" element={<AFaire />} />
        <Route path="/p/:id" element={<Projet />} />
        <Route path="*" element={<Accueil />} />
      </Routes>
    </AppShell>
  );
}
