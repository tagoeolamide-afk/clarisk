// People (all fictional). The six in the demo switcher, plus the colleagues the screens name:
// investigators, department heads and action owners (IA §4, T01 department table, T06 escalation).
import type { IconName } from '../components/icon/icons';
import type { Department } from './types';

export type Role = 'employee' | 'actionOwner' | 'deptHead' | 'riskOfficer' | 'executive' | 'admin';

export type Person = {
  id: string;
  name: string;
  /** "A. Bello": how tables and the audit trail print a name. */
  short: string;
  initials: string;
  role: Role;
  roleLabel: string;
  department: Department;
  branch?: string;
  title?: string;
};

const p = (id: string, name: string, role: Role, roleLabel: string, department: Department, extra: Partial<Person> = {}): Person => {
  const [first, last] = name.split(' ');
  return { id, name, short: `${first[0]}. ${last}`, initials: `${first[0]}${last[0]}`, role, roleLabel, department, ...extra };
};

/** The demo switcher, in this order (D-157). */
export const people: Person[] = [
  p('chidi', 'Chidi Okafor', 'employee', 'Employee · Branch 04', 'Operations', { branch: 'Branch 04', title: 'Teller' }),
  p('amaka', 'Amaka Bello', 'riskOfficer', 'Risk & compliance officer', 'Compliance'),
  p('david', 'David Mensah', 'actionOwner', 'Action owner · IT', 'IT', { title: 'Systems engineer' }),
  p('grace', 'Grace Eze', 'deptHead', 'Head of Operations', 'Operations'),
  p('samuel', 'Samuel Adeleke', 'executive', 'Executive Director', 'Operations', { title: 'Executive Director' }),
  p('kemi', 'Kemi Adebayo', 'admin', 'Administrator', 'HR'),
];

/** Everyone else the data refers to. They can't be switched to; they act in the seed and the story. */
export const colleagues: Person[] = [
  p('ngozi', 'Ngozi Uche', 'riskOfficer', 'Risk & compliance officer', 'Compliance'),
  p('tunde', 'Tunde Bakare', 'riskOfficer', 'Head of Compliance', 'Compliance'),
  p('folake', 'Folake Ogunleye', 'executive', 'Chief Risk Officer', 'Compliance', { title: 'Chief Risk Officer' }),
  p('kunle', 'Kunle Obi', 'deptHead', 'Head of IT', 'IT'),
  p('ifeoma', 'Ifeoma Nwosu', 'deptHead', 'Head of Cards & payments', 'Cards & payments'),
  p('bola', 'Bola Ade', 'deptHead', 'Head of Finance', 'Finance'),
  p('ruth', 'Ruth Adamu', 'deptHead', 'Head of Customer service', 'Customer service'),
  p('zainab', 'Zainab Musa', 'deptHead', 'Head of HR', 'HR'),
  p('efe', 'Efe Okoro', 'deptHead', 'Head of Legal', 'Legal'),
  p('fatima', 'Fatima Ali', 'actionOwner', 'Action owner · Operations', 'Operations'),
  p('musa', 'Musa Ibrahim', 'actionOwner', 'Action owner · IT', 'IT'),
  p('segun', 'Segun Afolabi', 'actionOwner', 'Action owner · Operations', 'Operations'),
  p('halima', 'Halima Yusuf', 'actionOwner', 'Action owner · Cards & payments', 'Cards & payments'),
  p('emeka', 'Emeka Nnaji', 'actionOwner', 'Action owner · Finance', 'Finance'),
  p('blessing', 'Blessing Eze', 'actionOwner', 'Action owner · Customer service', 'Customer service'),
  p('yusuf', 'Yusuf Bello', 'actionOwner', 'Action owner · HR', 'HR'),
  p('ada', 'Ada Obi', 'actionOwner', 'Action owner · Legal', 'Legal'),
  p('tobi', 'Tobi Lawal', 'employee', 'Employee · Branch 07', 'Operations', { branch: 'Branch 07' }),
  p('mary', 'Mary Okon', 'employee', 'Employee · Branch 11', 'Cards & payments', { branch: 'Branch 11' }),
  p('ibrahim', 'Ibrahim Sani', 'employee', 'Employee · Head office', 'Customer service', { branch: 'Head office' }),
  p('lawal', 'Ibrahim Lawal', 'admin', 'Administrator', 'IT'),
  p('joy', 'Joy Etim', 'employee', 'Employee · Branch 02', 'Operations', { branch: 'Branch 02' }),
];

export const staff: Person[] = [...people, ...colleagues];
const byId = new Map(staff.map((x) => [x.id, x]));
export const person = (id: string): Person => {
  const found = byId.get(id);
  if (!found) throw new Error(`Unknown person ${id}`);
  return found;
};

export const departments: { name: Department; headId: string }[] = [
  { name: 'Operations', headId: 'grace' },
  { name: 'IT', headId: 'kunle' },
  { name: 'Cards & payments', headId: 'ifeoma' },
  { name: 'Finance', headId: 'bola' },
  { name: 'Customer service', headId: 'ruth' },
  { name: 'Compliance', headId: 'tunde' },
  { name: 'HR', headId: 'zainab' },
  { name: 'Legal', headId: 'efe' },
];

/** 15 branches plus head office (brief: 15 branches). */
export const branches = [...Array.from({ length: 15 }, (_, i) => `Branch ${String(i + 1).padStart(2, '0')}`), 'Head office'];

export const investigators = ['amaka', 'ngozi', 'tunde'];

export type NavItem = { to: string; label: string; icon: IconName };

const item = {
  review: { to: '/review', label: 'Review queue', icon: 'Eye' },
  incidents: { to: '/incidents', label: 'Incidents', icon: 'Register' },
  actions: { to: '/actions', label: 'Actions', icon: 'Actions' },
  dashboard: { to: '/dashboard', label: 'Dashboard', icon: 'Dashboard' },
  reports: { to: '/reports', label: 'Reports', icon: 'Reports' },
  tasks: { to: '/tasks', label: 'My tasks', icon: 'Check' },
  myReports: { to: '/my-reports', label: 'My reports', icon: 'File' },
  admin: { to: '/admin', label: 'Administration', icon: 'Settings' },
} satisfies Record<string, NavItem>;

/** Sidebar items per role, in the order of IA §6. "Report incident" is pinned above these for everyone. */
export const navByRole: Record<Role, NavItem[]> = {
  employee: [item.myReports, item.tasks],
  actionOwner: [item.tasks, item.actions, item.myReports],
  deptHead: [item.review, item.incidents, item.actions, item.dashboard, item.tasks, item.myReports],
  riskOfficer: [item.review, item.incidents, item.actions, item.dashboard, item.reports, item.tasks, item.myReports],
  executive: [item.dashboard, item.incidents, item.reports, item.myReports],
  admin: [item.admin, item.myReports],
};

export const homeByRole: Record<Role, string> = {
  employee: '/my-reports',
  actionOwner: '/tasks',
  deptHead: '/review',
  riskOfficer: '/review',
  executive: '/dashboard',
  admin: '/admin',
};
