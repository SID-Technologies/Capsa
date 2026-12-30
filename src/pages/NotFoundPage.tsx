import { Helmet } from 'react-helmet-async';
import { useLocation, useNavigate } from 'react-router-dom';
import { YStack } from 'tamagui';

import TopNav from '../components/layout/TopNav';
import { useCommandPalette } from '../components/layout/CommandPalette';
import { HAS_HOME } from '../hooks/useDocs';
import { useNavigation } from '../hooks/useNavigation';
import { spaClick } from '../lib/navLink';
import { SITE_NAME } from '../lib/site';

/** What to show for a page that doesn't exist, and where to go instead. */
export function NotFound() {
  const navigate = useNavigate();
  const { open } = useCommandPalette();
  const link = (to: string, label: string) => (
    <a href={to} onClick={spaClick(() => navigate(to))}>
      {label}
    </a>
  );

  return (
    <div className="sid-notfound">
      <Helmet>
        <title>{`Page not found — ${SITE_NAME}`}</title>
      </Helmet>
      <h1>Page not found</h1>
      <p>There is no page at this address. It may have moved, or the link may be wrong.</p>
      <p className="sid-notfound-links">
        {link('/docs', 'All docs')}
        {HAS_HOME && link('/', 'Home')}
        <button type="button" onClick={open}>
          Search
        </button>
      </p>
    </div>
  );
}

/** The whole-page version: any URL outside /docs, and the static 404.html. */
export default function NotFoundPage() {
  const { pathname } = useLocation();
  const nav = useNavigation(undefined, pathname);
  return (
    <YStack minHeight="100vh" backgroundColor="$background">
      <TopNav tabs={nav.tabs} activeTab={-1} tabHref={nav.tabHref} showMenu={false} />
      <NotFound />
    </YStack>
  );
}
