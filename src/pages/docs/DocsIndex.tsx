import { useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import { useLocation, useNavigate } from 'react-router-dom';

import Footer from '../../components/layout/Footer';
import { useNavigation } from '../../hooks/useNavigation';
import { spaClick } from '../../lib/navLink';
import { sectionId } from '../../lib/navSections';
import { SITE_NAME } from '../../lib/site';

/** /docs: every page in the sidebar, by section, with its description. */
export default function DocsIndex() {
  const { sections, isLoading } = useNavigation(undefined, '/docs');
  const navigate = useNavigate();
  const { hash } = useLocation();

  // Breadcrumbs link to a section here (/docs#guides).
  useEffect(() => {
    if (hash && !isLoading) {
      document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start' });
    }
  }, [hash, isLoading]);

  return (
    <div className="sid-index">
      <Helmet>
        <title>{`Documentation — ${SITE_NAME}`}</title>
      </Helmet>
      <div className="sid-index-inner">
        <h1>{SITE_NAME} Documentation</h1>
        <p className="sid-index-lead">
          Every page, by section.<span className="sid-index-keys"> Press ⌘K or Ctrl K to search.</span>
        </p>
        {sections.map(({ group, pages }) => (
          <section key={group} id={sectionId(group)} aria-labelledby={`h-${sectionId(group)}`}>
            <h2 id={`h-${sectionId(group)}`}>{group}</h2>
            <ul>
              {pages.map((page) => (
                <li key={page.slug}>
                  <a href={`/docs/${page.slug}`} onClick={spaClick(() => navigate(`/docs/${page.slug}`))}>
                    {page.title}
                  </a>
                  {page.description && <span>{page.description}</span>}
                </li>
              ))}
            </ul>
          </section>
        ))}
        <Footer />
      </div>
    </div>
  );
}
