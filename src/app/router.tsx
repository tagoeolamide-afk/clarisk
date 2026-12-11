import type { ReactNode } from 'react';
import { createBrowserRouter, Navigate, useParams } from 'react-router-dom';
import { AppShell } from '../components/shell/AppShell';
import { TokensPage } from '../features/dev/TokensPage';
import { ComponentsPage } from '../features/dev/ComponentsPage';
import { ReviewQueuePage } from '../features/review/ReviewQueuePage';
import { IncidentPage } from '../features/incident/IncidentPage';
import { ActionPage } from '../features/actions/ActionPage';
import { DashboardPage } from '../features/monitor/DashboardPage';
import { RegisterPage } from '../features/monitor/RegisterPage';
import { ActionsPage } from '../features/actions/ActionsPage';
import { TasksPage } from '../features/tasks/TasksPage';
import { ReportsPage } from '../features/reports/ReportsPage';
import { AdminPage } from '../features/admin/AdminPage';
import { UpdateReplyPage } from '../features/tasks/UpdateReplyPage';
import { ReportPage } from '../features/report/ReportPage';
import { SubmittedPage } from '../features/report/SubmittedPage';
import { MyReportsPage } from '../features/my-reports/MyReportsPage';
import { ReportStatusPage } from '../features/my-reports/ReportStatusPage';
import { AccessRestricted } from '../features/access/AccessRestricted';
import { NotFound } from '../features/access/NotFound';
import { SignInPage } from '../features/auth/SignInPage';
import { homeByRole, type Person, type Role } from '../domain/people';
import { can, canViewAction, viewLevel } from '../domain/access';
import type { Db } from '../domain/types';
import { useCurrentPerson } from '../store/session';
import { useDb } from '../store/demo';

function Home() {
  const person = useCurrentPerson();
  return <Navigate to={homeByRole[person.role]} replace />;
}

/**
 * Access is checked at the route (IA §4, plan §3): a screen the person may not see is never rendered,
 * so it never receives the data. Record pages show the reference only (TC06 part B).
 */
function Gate({ allow, area = 'role', refParam, children }: { allow: (p: Person, db: Db, params: Record<string, string | undefined>) => boolean; area?: 'role' | 'investigation'; refParam?: string; children: ReactNode }) {
  const me = useCurrentPerson();
  const db = useDb();
  const params = useParams();
  if (allow(me, db, params)) return <>{children}</>;
  return <AccessRestricted reference={refParam ? params[refParam] : undefined} area={area} />;
}
const roles = (...r: Role[]) => (p: Person) => r.includes(p.role);
const g = (allow: Parameters<typeof Gate>[0]['allow'], el: ReactNode, opts: { area?: 'role' | 'investigation'; refParam?: string } = {}) => (
  <Gate allow={allow} {...opts}>
    {el}
  </Gate>
);

// Every route from the plan (§5) has its screen; an unknown address gets the Not found state.
export const router = createBrowserRouter([
  { path: 'sign-in', element: <SignInPage /> },
  {
    element: <AppShell />,
    children: [
      { index: true, element: <Home /> },
      { path: 'report', element: <ReportPage /> },
      { path: 'report/submitted/:ref', element: <SubmittedPage /> },
      { path: 'my-reports', element: <MyReportsPage /> },
      { path: 'my-reports/:ref', element: <ReportStatusPage /> },
      { path: 'review', element: g(roles('riskOfficer', 'deptHead'), <ReviewQueuePage />) },
      { path: 'incidents', element: g(roles('riskOfficer', 'deptHead', 'executive'), <RegisterPage />) },
      {
        path: 'incidents/:ref',
        element: g(
          (me, db, { ref }) => {
            const i = ref ? db.incidents[ref] : undefined;
            return !!i && ['full', 'summary'].includes(viewLevel(me, i, db));
          },
          <IncidentPage />,
          { area: 'investigation', refParam: 'ref' },
        ),
      },
      { path: 'actions', element: g(roles('riskOfficer', 'deptHead', 'actionOwner'), <ActionsPage />) },
      {
        path: 'actions/:id',
        element: g((me, db, { id }) => !!id && !!db.actions[id] && canViewAction(me, db.actions[id]), <ActionPage />, { refParam: 'id' }),
      },
      { path: 'tasks', element: <TasksPage /> },
      { path: 'tasks/requests/:id', element: <UpdateReplyPage /> },
      { path: 'dashboard', element: g((me) => can(me, 'analytics.view'), <DashboardPage />) },
      { path: 'reports', element: g(roles('riskOfficer', 'executive'), <ReportsPage />) },
      { path: 'admin/*', element: g((me) => can(me, 'admin.configure'), <AdminPage />) },
      { path: 'dev/tokens', element: <TokensPage /> },
      { path: 'dev/components', element: <ComponentsPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);
