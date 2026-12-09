import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import type { CatalogProject } from '@shared/types';
import { api } from '../api/client';
import { syncFontFaces } from '../utils/fontLoader';
import { PharmaceuticalCatalogPage } from '../components/print/PharmaceuticalCatalogPage';

export const PrintRenderPage: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const [searchParams] = useSearchParams();
  const [project, setProject] = useState<CatalogProject | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const snapshotToken = searchParams.get('snapshot');
  const pagesParam = searchParams.get('pages');
  const transparent = searchParams.get('transparent') === '1';

  useEffect(() => {
    if (transparent) {
      document.documentElement.style.background = 'transparent';
      document.body.style.background = 'transparent';
      const rootEl = document.getElementById('root');
      if (rootEl) rootEl.style.background = 'transparent';
    }
  }, [transparent]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [{ fonts }, projectRes] = await Promise.all([
          api.listFonts(),
          snapshotToken
            ? api.getExportSnapshot(snapshotToken)
            : api.getProject(projectId || ''),
        ]);
        if (cancelled) return;
        syncFontFaces(fonts);
        setProject(projectRes.project);

        await document.fonts.ready;
        // Wait 2 animation frames so cell auto-fit & cover images finish layout before PDF capture
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        );
        if (!cancelled) setReady(true);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load print view');
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [projectId, snapshotToken]);

  if (error) {
    return <div style={{ padding: 24, color: 'red' }}>{error}</div>;
  }

  if (!project) {
    return <div style={{ padding: 24 }}>Preparing print layout...</div>;
  }

  const selectedIndices = pagesParam
    ? pagesParam
        .split(',')
        .map((n) => Number.parseInt(n.trim(), 10) - 1)
        .filter((idx) => Number.isFinite(idx) && idx >= 0 && idx < project.pages.length)
    : project.pages.map((_, idx) => idx);

  return (
    <div
      data-print-ready={ready ? 'true' : 'false'}
      style={{
        margin: 0,
        padding: 0,
        background: transparent ? 'transparent' : '#ffffff',
      }}
    >
      {selectedIndices.map((idx) => {
        const pg = project.pages[idx];
        return (
          <PharmaceuticalCatalogPage
            key={pg.id}
            project={project}
            page={pg}
            pageIndex={idx}
            interactive={false}
            transparentBackground={transparent}
          />
        );
      })}
    </div>
  );
};
