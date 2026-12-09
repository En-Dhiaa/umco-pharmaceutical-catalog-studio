import type {
  AssetItem,
  CatalogProject,
  ExportRequest,
  FontAsset,
  PageDesignSettings,
  PageTemplate,
  PdfAlternativesImportMeta,
  PdfImportComparisonRow,
  Product,
  ProductOverviewWorkspace,
  ProjectSummary,
  UnmatchedPdfAlternative,
  WorkspaceDesignPreset,
  WorkspaceExportRequest,
} from '@shared/types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  listProjects: () => requestJson<{ projects: ProjectSummary[] }>('/api/projects'),

  getProject: (id: string) =>
    requestJson<{ project: CatalogProject }>(`/api/projects/${encodeURIComponent(id)}`),

  createProject: (payload: {
    name: string;
    mode: 'empty' | 'demo';
    description?: string;
  }) =>
    requestJson<{ project: CatalogProject }>('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  saveProject: (project: CatalogProject) =>
    requestJson<{ project: CatalogProject }>(
      `/api/projects/${encodeURIComponent(project.id)}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project }),
      }
    ),

  renameProject: (id: string, name: string) =>
    requestJson<{ project: CatalogProject }>(
      `/api/projects/${encodeURIComponent(id)}/rename`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      }
    ),

  duplicateProject: (id: string) =>
    requestJson<{ project: CatalogProject }>(
      `/api/projects/${encodeURIComponent(id)}/duplicate`,
      { method: 'POST' }
    ),

  deleteProject: (id: string) =>
    requestJson<{ deleted: boolean }>(
      `/api/projects/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  importArchive: async (file: File) => {
    const form = new FormData();
    form.append('archive', file);
    return requestJson<{ project: CatalogProject; warnings: string[] }>(
      '/api/projects/import',
      { method: 'POST', body: form }
    );
  },

  getExportSnapshot: (token: string) =>
    requestJson<{ project: CatalogProject }>(
      `/api/export/snapshot/${encodeURIComponent(token)}`
    ),

  getWorkspaceExportSnapshot: (token: string) =>
    requestJson<{ project: CatalogProject; workspace: ProductOverviewWorkspace }>(
      `/api/export/workspace-snapshot/${encodeURIComponent(token)}`
    ),

  listAssets: (category?: string) =>
    requestJson<{ assets: AssetItem[] }>(
      category
        ? `/api/assets?category=${encodeURIComponent(category)}`
        : '/api/assets'
    ),

  uploadAsset: async (
    file: File,
    category: AssetItem['category'] = 'product',
    name?: string
  ) => {
    const form = new FormData();
    form.append('file', file);
    form.append('category', category);
    if (name) form.append('name', name);
    return requestJson<{ asset: AssetItem }>('/api/assets/upload', {
      method: 'POST',
      body: form,
    });
  },

  deleteAsset: (id: string) =>
    requestJson<{ deleted: boolean }>(
      `/api/assets/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  listFonts: () => requestJson<{ fonts: FontAsset[] }>('/api/fonts'),

  uploadFont: async (
    file: File,
    meta: { name?: string; family?: string; weight?: string; role?: FontAsset['role'] }
  ) => {
    const form = new FormData();
    form.append('file', file);
    if (meta.name) form.append('name', meta.name);
    if (meta.family) form.append('family', meta.family);
    if (meta.weight) form.append('weight', meta.weight);
    if (meta.role) form.append('role', meta.role);
    return requestJson<{ font: FontAsset }>('/api/fonts/upload', {
      method: 'POST',
      body: form,
    });
  },

  deleteFont: (id: string) =>
    requestJson<{ deleted: boolean }>(
      `/api/fonts/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  listTemplates: () =>
    requestJson<{ templates: PageTemplate[] }>('/api/templates'),

  saveTemplate: (payload: {
    name: string;
    description: string;
    design: PageDesignSettings;
  }) =>
    requestJson<{ template: PageTemplate }>('/api/templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteTemplate: (id: string) =>
    requestJson<{ deleted: boolean }>(
      `/api/templates/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  listWorkspacePresets: () =>
    requestJson<{ presets: WorkspaceDesignPreset[] }>('/api/workspace-presets'),

  saveWorkspacePreset: (payload: {
    name: string;
    description: string;
    layoutMode: WorkspaceDesignPreset['layoutMode'];
    design: WorkspaceDesignPreset['design'];
  }) =>
    requestJson<{ preset: WorkspaceDesignPreset }>('/api/workspace-presets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteWorkspacePreset: (id: string) =>
    requestJson<{ deleted: boolean }>(
      `/api/workspace-presets/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  exportCatalog: async (
    payload: ExportRequest
  ): Promise<{ blob: Blob; fileName: string; pageCount: number }> => {
    const res = await fetch('/api/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error || `Export failed (${res.status})`);
    }
    const blob = await res.blob();
    const headerName = res.headers.get('X-Export-Filename');
    const pageCount = Number(res.headers.get('X-Export-Pages') || 1);
    const fileName = headerName
      ? decodeURIComponent(headerName)
      : `umco-catalog.${payload.format === 'pdf' ? 'pdf' : payload.format === 'jpg' ? 'jpg' : 'png'}`;
    return { blob, fileName, pageCount };
  },

  exportWorkspace: async (
    payload: WorkspaceExportRequest
  ): Promise<{ blob: Blob; fileName: string; pageCount: number }> => {
    const res = await fetch('/api/export/workspace', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error || `Workspace export failed (${res.status})`);
    }
    const blob = await res.blob();
    const headerName = res.headers.get('X-Export-Filename');
    const pageCount = Number(res.headers.get('X-Export-Pages') || 1);
    const fileName = headerName
      ? decodeURIComponent(headerName)
      : `umco-workspace.${payload.format === 'pdf' ? 'pdf' : payload.format === 'jpg' ? 'jpg' : payload.format === 'images-zip' ? 'zip' : 'png'}`;
    return { blob, fileName, pageCount };
  },

  scanImportSources: (payload?: {
    imagesDir?: string;
    docxPath?: string;
    docxPassword?: string;
    fullCatalogImagePath?: string;
    projectId?: string;
  }) =>
    requestJson<{
      scan: {
        imagesDir: string;
        fullCatalogImagePath: string | null;
        docx: {
          attempted: boolean;
          filePath: string;
          status: 'extracted' | 'missing' | 'password_failed' | 'error';
          message: string;
          paragraphs: string[];
          tables: string[][][];
        };
        images: Array<{
          fileName: string;
          fullPath: string;
          format: string;
          mode: string;
          width: number;
          height: number;
          hasAlpha: boolean;
          sizeBytes: number;
          normalizedKey: string;
        }>;
      };
      productMatches: Array<{
        productId: string;
        productName: string;
        matchedFiles: string[];
        confidence: 'exact' | 'normalized' | 'none';
      }>;
      unmatchedImages: Array<{
        fileName: string;
        fullPath: string;
        width: number;
        height: number;
        hasAlpha: boolean;
      }>;
    }>('/api/import/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
    }),

  assignLocalImage: (sourcePath: string, displayName: string) =>
    requestJson<{
      assetId: string;
      url: string;
      width: number;
      height: number;
      hasAlpha: boolean;
    }>('/api/import/assign-local-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourcePath, displayName }),
    }),

  commitBulkImport: (payload: {
    targetProjectId?: string;
    newProjectName?: string;
    overwriteExisting?: boolean;
    perPage?: number;
    products: Product[];
  }) =>
    requestJson<{ project: CatalogProject }>('/api/import/commit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getResearchReport: (projectId: string) =>
    requestJson<{
      projectId: string;
      projectName: string;
      rows: Array<{
        productId: string;
        productName: string;
        therapeuticCategory: string;
        subcategory: string;
        therapeuticUse: string;
        activeIngredients: string;
        dosageForm: string;
        matchedImage: string;
        imageStatus: string;
        alternatives: string;
        matchClasses: string;
        researchStatus: string;
        classificationStatus: string;
        pageNumber: string;
        rowOrder: number;
        sources: string;
      }>;
    }>(`/api/import/report/${encodeURIComponent(projectId)}`),

  previewPdfAlternatives: (payload: {
    projectId: string;
    pdfPath?: string;
    pdfBase64?: string;
    pdfFileName?: string;
    manualOverrides?: Record<string, string | null>;
    exclusivePdfMode?: boolean;
  }) =>
    requestJson<{
      defaultPdfPath: string | null;
      sourcePdfFile: string;
      sourcePdfPath: string;
      importDate: string;
      summary: PdfAlternativesImportMeta;
      comparisonRows: PdfImportComparisonRow[];
      unmatchedPdfAlternatives: UnmatchedPdfAlternative[];
      updatedProductsPreview: Product[];
    }>('/api/import/pdf-alternatives/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  applyPdfAlternatives: (payload: {
    projectId: string;
    pdfPath?: string;
    pdfBase64?: string;
    pdfFileName?: string;
    manualOverrides?: Record<string, string | null>;
    exclusivePdfMode?: boolean;
  }) =>
    requestJson<{
      project: CatalogProject;
      preview: {
        sourcePdfFile: string;
        sourcePdfPath: string;
        importDate: string;
        summary: PdfAlternativesImportMeta;
        comparisonRows: PdfImportComparisonRow[];
        unmatchedPdfAlternatives: UnmatchedPdfAlternative[];
        updatedProductsPreview: Product[];
      };
    }>('/api/import/pdf-alternatives/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
};
