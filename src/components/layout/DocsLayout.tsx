import { useCallback, useEffect, useRef, useState } from 'react';
import type { FC } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { XStack, YStack } from 'tamagui';

import { useNavigation } from '../../hooks/useNavigation';
import { normalizeSlug } from '../../hooks/useDocs';
import { NavIcon } from '../../lib/navIcons';
import { spaClick } from '../../lib/navLink';
import Sidebar from './Sidebar';
import TopNav from './TopNav';

const DocsLayout: FC = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const slug = pathname.startsWith('/docs/') ? normalizeSlug(pathname.slice('/docs/'.length)) : undefined;
  const nav = useNavigation(slug, pathname);

  const drawerRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const openMenu = () => {
    openerRef.current = document.activeElement as HTMLElement | null;
    setMenuOpen(true);
  };
  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    openerRef.current?.focus();
  }, []);

  // Keyboard users: move into the menu when it opens, and Escape closes it.
  useEffect(() => {
    if (!menuOpen) return;
    drawerRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen, closeMenu]);

  // Tabs that are just a link (e.g. the API reference, which has its own
  // sidebar) get no docs sidebar — ours would be empty.
  const activeTabDef = nav.tabs[nav.activeTab];
  const hasSidebar = Boolean(activeTabDef && !activeTabDef.href && activeTabDef.groups?.length);

  return (
    <YStack className="sid-shell" height="100vh" overflow="hidden" backgroundColor="$background">
      <TopNav onMenuPress={openMenu} tabs={nav.tabs} activeTab={nav.activeTab} tabHref={nav.tabHref} />

      <XStack flex={1} minHeight={0}>
        {/* Desktop/tablet sidebar (≥ md) — only when the tab has nav groups. */}
        {hasSidebar && (
          <YStack display="none" $md={{ display: 'flex' }} height="100%">
            <Sidebar groups={nav.groups} />
          </YStack>
        )}

        <YStack flex={1} minWidth={0} height="100%">
          <Outlet />
        </YStack>
      </XStack>

      {/* Mobile drawer (< md): the section tabs, which the top bar has no room
          for, then the sidebar. `inert` keeps it out of the tab order while
          it's off screen. */}
      <div
        className={`sid-drawer-overlay${menuOpen ? ' open' : ''}`}
        onClick={() => setMenuOpen(false)}
        aria-hidden
      />
      <div
        ref={drawerRef}
        className={`sid-drawer-panel${menuOpen ? ' open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Navigation"
        tabIndex={-1}
        inert={!menuOpen}
      >
        {nav.tabs.length > 1 && (
          <div className="sid-drawer-tabs">
            {nav.tabs.map((tab, i) => (
              <a
                key={tab.tab}
                href={nav.tabHref(i)}
                aria-current={i === nav.activeTab ? 'true' : undefined}
                onClick={spaClick(() => {
                  navigate(nav.tabHref(i));
                  setMenuOpen(false);
                })}
              >
                <NavIcon name={tab.icon} size={15} />
                {tab.tab}
              </a>
            ))}
          </div>
        )}
        {hasSidebar && (
          <div className="sid-drawer-body">
            <Sidebar groups={nav.groups} fullWidth onNavigate={() => setMenuOpen(false)} />
          </div>
        )}
      </div>
    </YStack>
  );
};

export default DocsLayout;
