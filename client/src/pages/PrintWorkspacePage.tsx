import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import type { CatalogProject, ProductOverviewWorkspace } from '@shared/types';
import { api } from '../api/client';
import { syncFontFaces } from '../utils/fontLoader';
import { buildWorkspaceLayoutPlan } from '../utils/workspaceEngine';
import { ProductOverviewWorkspaceRenderer } from '../components/print/ProductOverviewWorkspaceRenderer';

export const PrintWorkspacePage: React.FC = () => {
  const { projectId, workspaceId } = useParams<{
    projectId: string;
    workspaceId: string;
  }>();
  const [searchParams] = useSearchParams();
  const [project, setProject] = useState<CatalogProject | null>(null);
  const [workspace, setWorkspace] = useState<ProductOverviewWorkspace | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const snapshotToken = searchParams.get('snapshot');
  const scope = searchParams.get('scope') === 'current' ? 'current' : 'all';
  const pageIndexParam = Number.parseInt(searchParams.get('pageIndex') || '0', 10);
  const transparentBackground = searchParams.get('transparent') === '1';

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [{ fonts }, loaded] = await Promise.all([
          api.listFonts(),
          snapshotToken
            ? api.getWorkspaceExportSnapshot(snapshotToken)
            : api.getProject(projectId || '').then((res) => ({
                project: res.project,
                workspace:
                  (res.project.workspaces ?? []).find((w) => w.id === workspaceId) ||
                  null,
              })),
        ]);
        if (!active) return;
        syncFontFaces(fonts);
        if (!loaded.workspace) {
          throw new Error('Workspace not found');
        }
        setProject(loaded.project);
        setWorkspace(loaded.workspace);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load workspace');
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [projectId, workspaceId, snapshotToken]);

  const plan = useMemo(() => {
    if (!project || !workspace) return null;
    return buildWorkspaceLayoutPlan(project, workspace);
  }, [project, workspace]);

  const pagesToRender = useMemo(() => {
    if (!plan) return [];
    if (scope === 'current') {
      const clamped = Math.max(
        0,
        Math.min(
          Number.isFinite(pageIndexParam) ? pageIndexParam : 0,
          Math.max(0, plan.pages.length - 1)
        )
      );
      return plan.pages[clamped] ? [plan.pages[clamped]] : [];
    }
    return plan.pages;
  }, [plan, scope, pageIndexParam]);

  useEffect(() => {
    if (!project || !workspace || !plan) return;
    let active = true;
    const waitReady = async () => {
      try {
        await document.fonts.ready;
      } catch {
        // Ignore font readiness check failure
      }
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (active) setReady(true);
        });
      });
    };
    void waitReady();
    return () => {
      active = false;
    };
  }, [project, workspace, plan]);

  if (error) {
    return (
      <div style={{ padding: 24, fontFamily: 'sans-serif', color: '#c81d25' }}>
        {error}
      </div>
    );
  }

  if (!project || !workspace || !plan) {
    return <div style={{ padding: 24, fontFamily: 'sans-serif' }}>Loading workspace...</div>;
  }

  return (
    <div
      className="print-root workspace-print-root"
      data-print-ready={ready ? 'true' : 'false'}
      style={{
        background: transparentBackground ? 'transparent' : '#ffffff',
        minHeight: '100vh',
      }}
    >
      <style>{`
        @page {
          size: ${plan.capacity.pageWidthMm}mm ${plan.capacity.pageHeightMm}mm;
          margin: 0;
        }
        @media print {
          html, body {
            width: ${plan.capacity.pageWidthMm}mm !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            background: ${transparentBackground ? 'transparent' : '#ffffff'} !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .workspace-print-sheet {
            page-break-after: always;
            break-after: page;
          }
          .workspace-print-sheet:last-child {
            page-break-after: auto;
            break-after: auto;
          }
        }
      `}</style>
      {pagesToRender.map((pagePlan) => (
        <div
          key={`ws-print-${workspace.id}-${pagePlan.pageIndex}`}
          className="print-page-sheet workspace-print-sheet"
        >
          <ProductOverviewWorkspaceRenderer
            project={project}
            workspace={workspace}
            pagePlan={pagePlan}
            capacity={plan.capacity}
            totalPages={plan.pages.length}
            isExportMode={true}
            transparentBackground={transparentBackground}
          />
        </div>
      ))}
    </div>
  );
};
