// src/layouts/MainLayout.jsx
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, NavLink } from 'react-router-dom';
import { LogOut, LayoutDashboard, Table, Folder, Menu, Plus, BarChart3, Wallet } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { useFinishToasts } from '../components/ui/toast';
import ThemeChoice from '../components/ThemeChoice';
import TransactionDialog from '../components/TransactionDialog';
import usePageChange from '../hooks/usePageChange';
import { cn, isTyping } from '../lib/utils';

const HOME = { to: '/dashboard', label: 'מסך בית', shortLabel: 'בית', Icon: LayoutDashboard };
const TRANSACTIONS = { to: '/transactions', label: 'פעולות', shortLabel: 'פעולות', Icon: Table };
const CATEGORIES = { to: '/categories', label: 'קטגוריות', Icon: Folder };
const ANALYTICS = { to: '/analytics', label: 'ניתוח נתונים', shortLabel: 'ניתוח', Icon: BarChart3 };

const navLinkClass = ({ isActive }) =>
  cn(
    'flex min-h-touch items-center gap-3 rounded-control px-3 text-sm font-medium transition-colors',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    isActive
      ? 'bg-primary-soft text-primary'
      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
  );

function NavLinks({ items, onNavigate }) {
  return items.map(({ to, label, Icon }) => (
    <NavLink key={to} to={to} onClick={onNavigate} className={navLinkClass}>
      <Icon size={20} aria-hidden="true" />
      {label}
    </NavLink>
  ));
}

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-9 items-center justify-center rounded-control bg-primary text-primary-foreground" aria-hidden="true">
        <Wallet size={18} />
      </span>
      <span className="text-lg font-bold text-foreground">מעקב תקציב</span>
    </div>
  );
}

const SIGN_OUT_WAIT_MS = 3000;

function Account() {
  const { user, signOutUser } = useAuth();
  const finishToasts = useFinishToasts();
  const navigate = useNavigate();
  const handleLogout = async () => {
    // A delete that can still be undone is done now: once signed out it would be refused. Without a
    // connection there is no answer, so it is not waited for longer than this.
    await Promise.race([finishToasts(), new Promise((resolve) => { setTimeout(resolve, SIGN_OUT_WAIT_MS); })]);
    await signOutUser();
    navigate('/login');
  };

  return (
    <div className="mt-6 border-t pt-4">
      <p className="mb-3 truncate px-1 text-xs text-muted-foreground" title={user?.email}>
        <bdi>{user?.email}</bdi>
      </p>
      <ThemeChoice className="mb-3" />
      <Button variant="outlineDanger" className="w-full" onClick={handleLogout}>
        <LogOut size={16} className="rtl:-scale-x-100" aria-hidden="true" />
        התנתקות
      </Button>
    </div>
  );
}

// An item of the bottom bar. The current one is marked by colour and by the shape behind its icon.
const barItemClass = cn(
  'group flex flex-col items-center justify-center gap-0.5 rounded-control text-xs font-medium',
  'text-muted-foreground aria-[current]:text-primary',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'
);

function BarItem({ Icon, children }) {
  return (
    <>
      <span className="flex h-7 w-12 items-center justify-center rounded-full group-aria-[current]:bg-primary-soft">
        <Icon size={20} aria-hidden="true" />
      </span>
      {children}
    </>
  );
}

function BarLink({ page: { to, shortLabel, Icon } }) {
  return <NavLink to={to} className={barItemClass}><BarItem Icon={Icon}>{shortLabel}</BarItem></NavLink>;
}

// The navigation on phones, where the thumb is. What is not needed every day is behind "more".
function BottomBar({ onAdd }) {
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <nav data-bottom-bar="" aria-label="ניווט ראשי" className="fixed inset-x-0 bottom-0 z-40 grid h-bar grid-cols-5 border-t bg-card px-1 md:hidden">
      <BarLink page={HOME} />
      <BarLink page={TRANSACTIONS} />
      <div className="flex items-center justify-center">
        <Button size="iconLg" aria-label="הוספת הוצאה" onClick={onAdd}><Plus size={24} aria-hidden="true" /></Button>
      </div>
      <BarLink page={ANALYTICS} />
      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogTrigger className={barItemClass} aria-current={pathname === CATEGORIES.to || undefined}>
          <BarItem Icon={Menu}>עוד</BarItem>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader><DialogTitle>עוד</DialogTitle></DialogHeader>
          <div className="mt-4"><NavLinks items={[CATEGORIES]} onNavigate={() => setMoreOpen(false)} /></div>
          <Account />
        </DialogContent>
      </Dialog>
    </nav>
  );
}

// The N key opens the add dialog from anywhere, unless a dialog is open or a field has the cursor.
// It goes by the physical key, so it also works in the Hebrew keyboard layout.
const isAddShortcut = (event) =>
  event.code === 'KeyN'
  && !event.ctrlKey && !event.metaKey && !event.altKey && !event.repeat
  && !isTyping(event)
  && !document.querySelector('[role=dialog], [role=alertdialog]');

export default function MainLayout({ children }) {
  const mainRef = useRef(null);
  const [addOpen, setAddOpen] = useState(false);
  const openAdd = () => setAddOpen(true);
  usePageChange(mainRef);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (!isAddShortcut(event)) return;
      event.preventDefault();
      setAddOpen(true);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-canvas">
      <a
        href="#content"
        onClick={(event) => { event.preventDefault(); mainRef.current.focus(); }}
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-primary focus:px-4 focus:py-3 focus:text-sm focus:font-medium focus:text-primary-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
      >
        דילוג לתוכן
      </a>

      <header className="border-b bg-card px-4 py-3 md:hidden"><Brand /></header>

      {/* Sidebar (from md up): the first flex child, so it sits on the start (right) side in RTL, and it
          stays in view while the page scrolls. */}
      <aside className="hidden flex-col justify-between border-e bg-card p-5 md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:self-start md:overflow-y-auto">
        <div>
          <div className="mb-6 px-1"><Brand /></div>
          <Button className="mb-6 w-full" aria-keyshortcuts="n" onClick={openAdd}>
            <Plus size={18} aria-hidden="true" />
            הוספת הוצאה
            <kbd className="rounded border border-primary-foreground/40 px-1.5 font-sans text-xs font-normal" aria-hidden="true">N</kbd>
          </Button>
          <nav className="space-y-1" aria-label="ניווט ראשי">
            <NavLinks items={[HOME, TRANSACTIONS, CATEGORIES, ANALYTICS]} />
          </nav>
        </div>
        <Account />
      </aside>

      {/* Main content: scrolls with the page, centred and capped on wide screens. On phones its end stays
          clear of the bottom bar. */}
      <main id="content" ref={mainRef} tabIndex={-1} className="min-w-0 flex-1 bg-canvas px-4 pb-above-bar pt-4 focus:outline-none sm:px-6 sm:pt-6 md:pb-6 lg:p-8">
        <div className="mx-auto w-full max-w-7xl">{children}</div>
      </main>

      <BottomBar onAdd={openAdd} />
      <TransactionDialog open={addOpen} onOpenChange={setAddOpen} />
    </div>
  );
}
