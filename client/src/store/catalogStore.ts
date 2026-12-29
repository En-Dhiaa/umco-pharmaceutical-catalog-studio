import { create } from 'zustand';
import {
  BUILTIN_WORKSPACE_PRESETS,
  createDefaultDisplaySettings,
  createDefaultPageDesign,
  createDefaultWorkspace,
} from '@shared/defaults';
import type {
  AssetItem,
  CatalogPage,
  CatalogProject,
  CoverImageConfig,
  CustomFieldDefinition,
  FontAsset,
  FooterConfig,
  FullDesignSettings,
  HeaderConfig,
  PageDesignSettings,
  PageTemplate,
  Product,
  ProductOverviewWorkspace,
  ProjectSummary,
  WorkspaceCardOverride,
  WorkspaceDesignPreset,
  WorkspacePageBackground,
} from '@shared/types';
import { api } from '../api/client';
import { syncFontFaces } from '../utils/fontLoader';
import { clearEditorDraft, saveEditorDraft } from '../utils/indexedDbDrafts';
import {
  isCoverPage,
  normalizeBookPageOrder,
} from '../utils/layoutEngine';
import {
  buildPagesFromOrderedProducts,
  sortProducts,
  type FormFilterKey,
  type ProductSortKey,
  type SmartOrganizePlan,
} from '../utils/productFiltering';
import {
  getDynamicWorkspaceCategories,
  getDynamicWorkspaceForms,
  resolveOrderedWorkspaceDisplayItems,
  resolveOrderedWorkspaceProducts,
} from '../utils/workspaceEngine';
import type { SelectionTarget } from '../components/print/PharmaceuticalCatalogPage';
import { notify } from '../utils/notify';

export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'failed';
export type LeftSidebarTab =
  | 'pages'
  | 'products'
  | 'assets'
  | 'templates'
  | 'workspaces';
export type DesignSettingsTab =
  | 'fullDesign'
  | 'background'
  | 'borders'
  | 'colors'
  | 'layout'
  | 'fonts';

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
}

export type WorkspaceInspectorSection =
  | 'layout'
  | 'typography'
  | 'images'
  | 'background'
  | 'products'
  | 'advanced';

export type WorkspaceActionModalState = {
  type: 'excluded' | 'replace' | 'image';
  instanceKey?: string;
  productId?: string;
} | null;

let autosaveTimer: ReturnType<typeof setTimeout> | null = null;

interface CatalogStoreState {
  loading: boolean;
  error: string | null;
  projects: ProjectSummary[];
  project: CatalogProject | null;
  assets: AssetItem[];
  fonts: FontAsset[];
  templates: PageTemplate[];
  workspacePresets: WorkspaceDesignPreset[];
  activePageIndex: number;
  selectedTarget: SelectionTarget | null;
  saveStatus: SaveStatus;
  saveError: string | null;
  undoStack: CatalogProject[];
  redoStack: CatalogProject[];
  zoom: number;
  fitMode: boolean;
  previewMode: boolean;
  showDesignSettingsModal: boolean;
  designSettingsTab: DesignSettingsTab;
  showExportModal: boolean;
  showPdfImportModal: boolean;
  showCustomFieldsModal: boolean;
  showShortcutsModal: boolean;
  leftTab: LeftSidebarTab;
  searchProductQuery: string;
  filterFormCategory: FormFilterKey;
  filterTherapeuticCategory: string;
  filterSubcategory: string;
  filterCustomFieldKey: string;
  filterCustomFieldValue: string;
  filterSortBy: ProductSortKey;
  viewMode: 'book' | 'filtered';
  filteredPageIndex: number;
  customCategories: string[];

  // Product Overview Workspace UI state
  editorSurface: 'catalog' | 'workspace';
  activeWorkspaceId: string | null;
  activeWorkspacePageIndex: number;
  selectedWorkspaceProductId: string | null;
  showWorkspaceSetupModal: boolean;
  editingWorkspaceId: string | null;
  showWorkspaceExportModal: boolean;
  showWorkspacePreviewModal: boolean;
  workspaceInspectorTab: WorkspaceInspectorSection;
  workspaceActionModal: WorkspaceActionModalState;
  uiTheme: 'light' | 'dark';

  // Bootstrap & Project actions
  bootstrap: (preferredProjectId?: string) => Promise<void>;
  refreshLists: () => Promise<void>;
  loadProject: (id: string) => Promise<void>;
  createProject: (name: string, mode: 'empty' | 'demo') => Promise<CatalogProject>;
  renameProject: (id: string, name: string) => Promise<void>;
  duplicateProject: (id: string) => Promise<CatalogProject>;
  saveProjectAs: (newName: string) => Promise<CatalogProject | null>;
  deleteProject: (id: string) => Promise<void>;
  importProjectArchive: (file: File) => Promise<{ warnings: string[] }>;
  saveNow: (opts?: { manual?: boolean }) => Promise<void>;

  // Editor state & history
  setActivePageIndex: (index: number) => void;
  selectTarget: (target: SelectionTarget | null) => void;
  setZoom: (zoom: number, fitMode?: boolean) => void;
  setPreviewMode: (val: boolean) => void;
  setShowDesignSettingsModal: (val: boolean, tab?: DesignSettingsTab) => void;
  setDesignSettingsTab: (tab: DesignSettingsTab) => void;
  setShowExportModal: (val: boolean) => void;
  setShowPdfImportModal: (val: boolean) => void;
  setShowCustomFieldsModal: (val: boolean) => void;
  setShowShortcutsModal: (val: boolean) => void;
  setLeftTab: (tab: LeftSidebarTab) => void;
  setSearchProductQuery: (q: string) => void;
  setFilterFormCategory: (form: FormFilterKey) => void;
  setFilterTherapeuticCategory: (category: string) => void;
  setFilterSubcategory: (sub: string) => void;
  setFilterCustomFieldKey: (key: string) => void;
  setFilterCustomFieldValue: (val: string) => void;
  setFilterSortBy: (sort: ProductSortKey) => void;
  setViewMode: (mode: 'book' | 'filtered') => void;
  setFilteredPageIndex: (index: number) => void;
  resetFilters: () => void;
  addCustomCategory: (name: string) => void;
  addCustomFieldDefinition: (def: Omit<CustomFieldDefinition, 'id' | 'order'>) => void;
  updateCustomFieldDefinition: (id: string, patch: Partial<CustomFieldDefinition>) => void;
  deleteCustomFieldDefinition: (id: string) => void;
  applyPdfAlternativesResult: (updatedProject: CatalogProject) => void;
  applyProductOrderingToBook: (
    orderedProducts: Product[],
    pageNamePrefix?: string
  ) => void;
  applySmartOrganizePlan: (plan: SmartOrganizePlan) => void;
  restoreOriginalImportOrder: () => void;
  moveMultiplePlacementsToPage: (
    fromPageId: string,
    placementIds: string[],
    toPageId: string
  ) => void;
  assignUnmatchedPdfAlternative: (
    unmatchedId: string,
    productId: string | null
  ) => void;
  mutateProject: (
    updater: (draft: CatalogProject) => CatalogProject,
    recordUndo?: boolean
  ) => void;
  undo: () => void;
  redo: () => void;

  // Page & cover management
  addPage: () => void;
  addFrontCoverPage: (coverImage?: CoverImageConfig | null) => void;
  addBackCoverPage: (coverImage?: CoverImageConfig | null) => void;
  updateCoverImage: (pageId: string, coverImage: CoverImageConfig | null) => void;
  duplicatePage: (pageId: string) => void;
  deletePage: (pageId: string) => void;
  reorderPages: (oldIndex: number, newIndex: number) => void;
  updatePageMeta: (
    pageId: string,
    patch: Partial<Pick<CatalogPage, 'name' | 'pageNumberOverride' | 'locked'>>
  ) => void;

  // Product & placement management
  addProduct: (initial?: Partial<Product>, addToCurrentPage?: boolean) => Product | null;
  updateProduct: (productId: string, patch: Partial<Product>) => void;
  duplicateProduct: (productId: string) => void;
  deleteProduct: (productId: string) => void;
  addProductToPage: (productId: string, pageId?: string) => void;
  removePlacement: (pageId: string, placementId: string) => void;
  reorderPlacements: (pageId: string, oldIndex: number, newIndex: number) => void;
  movePlacementToPage: (
    fromPageId: string,
    placementId: string,
    toPageId: string
  ) => void;
  setPlacementRowHeight: (
    pageId: string,
    placementId: string,
    rowHeightMm: number | null
  ) => void;

  // Design, Header, Footer, Fonts, Assets, Templates
  updateDesign: (updater: (design: PageDesignSettings) => PageDesignSettings) => void;
  updateFullDesign: (
    fullDesign: FullDesignSettings,
    options?: { resetCustomOverrides?: boolean }
  ) => void;
  resetAllCustomOverrides: () => void;
  updateHeader: (patch: Partial<HeaderConfig>, currentPageOnly?: boolean) => void;
  updateFooter: (patch: Partial<FooterConfig>, currentPageOnly?: boolean) => void;
  resetDesignToReference: () => void;
  uploadAssetFile: (
    file: File,
    category: AssetItem['category'],
    name?: string
  ) => Promise<AssetItem>;
  deleteAssetById: (id: string) => Promise<void>;
  uploadFontFile: (
    file: File,
    meta: { name?: string; family?: string; weight?: string; role?: FontAsset['role'] }
  ) => Promise<FontAsset>;
  deleteFontById: (id: string) => Promise<void>;
  saveAsTemplate: (name: string, description: string) => Promise<void>;
  applyTemplate: (template: PageTemplate) => void;
  deleteTemplateById: (id: string) => Promise<void>;

  // Product Overview Workspace actions
  setEditorSurface: (
    surface: 'catalog' | 'workspace',
    workspaceId?: string
  ) => void;
  setActiveWorkspaceId: (id: string | null) => void;
  setActiveWorkspacePageIndex: (index: number) => void;
  setSelectedWorkspaceProductId: (productId: string | null) => void;
  setShowWorkspaceSetupModal: (
    open: boolean,
    editingWorkspaceId?: string | null
  ) => void;
  setShowWorkspaceExportModal: (open: boolean) => void;
  setShowWorkspacePreviewModal: (open: boolean) => void;
  createWorkspace: (
    name: string,
    options?: Partial<ProductOverviewWorkspace>
  ) => ProductOverviewWorkspace | null;
  updateWorkspace: (
    workspaceId: string,
    updater:
      | Partial<ProductOverviewWorkspace>
      | ((ws: ProductOverviewWorkspace) => ProductOverviewWorkspace)
  ) => void;
  duplicateWorkspace: (workspaceId: string) => void;
  deleteWorkspace: (workspaceId: string) => void;
  setWorkspaceSelection: (
    workspaceId: string,
    selectionMode: ProductOverviewWorkspace['selectionMode'],
    selectedProductIds?: string[]
  ) => void;
  reorderWorkspaceManualProducts: (
    workspaceId: string,
    dragProductId: string,
    dropProductId: string
  ) => void;
  autoArrangeWorkspace: (workspaceId: string) => void;
  updateWorkspaceCardOverride: (
    workspaceId: string,
    productId: string,
    patch: Partial<WorkspaceCardOverride> | null
  ) => void;
  setWorkspaceInspectorTab: (tab: WorkspaceInspectorSection) => void;
  setWorkspaceActionModal: (modal: WorkspaceActionModalState) => void;
  setUiTheme: (theme: 'light' | 'dark') => void;
  duplicateWorkspaceCard: (workspaceId: string, instanceKey: string) => void;
  excludeProductFromWorkspace: (workspaceId: string, targetKey: string) => void;
  removeProductFromWorkspace: (workspaceId: string, targetKey: string) => void;
  restoreProductToWorkspace: (workspaceId: string, productId: string) => void;
  replaceWorkspaceProduct: (
    workspaceId: string,
    targetKey: string,
    newProductId: string
  ) => void;
  applyWorkspaceDesignToAllProducts: (
    workspaceId: string,
    resetCustomOverrides?: boolean
  ) => void;
  applyWorkspacePreset: (
    workspaceId: string,
    preset: WorkspaceDesignPreset
  ) => void;
  resetWorkspaceDesign: (workspaceId: string) => void;
  updateWorkspacePageBackground: (
    workspaceId: string,
    pageIndex: number,
    bg: WorkspacePageBackground | null
  ) => void;
  saveCurrentAsWorkspacePreset: (
    workspaceId: string,
    name: string,
    description: string
  ) => Promise<void>;
  deleteWorkspacePresetById: (id: string) => Promise<void>;
}

export const useCatalogStore = create<CatalogStoreState>((set, get) => ({
  loading: true,
  error: null,
  projects: [],
  project: null,
  assets: [],
  fonts: [],
  templates: [],
  workspacePresets: BUILTIN_WORKSPACE_PRESETS.map((p) => ({
    ...p,
    createdAt: '',
  })),
  activePageIndex: 0,
  selectedTarget: null,
  saveStatus: 'saved',
  saveError: null,
  undoStack: [],
  redoStack: [],
  zoom: 0.72,
  fitMode: true,
  previewMode: false,
  showDesignSettingsModal: false,
  designSettingsTab: 'fullDesign',
  showExportModal: false,
  showPdfImportModal: false,
  showCustomFieldsModal: false,
  showShortcutsModal: false,
  leftTab: 'pages',
  searchProductQuery: '',
  filterFormCategory: 'all',
  filterTherapeuticCategory: 'all',
  filterSubcategory: 'all',
  filterCustomFieldKey: 'all',
  filterCustomFieldValue: '',
  filterSortBy: 'custom',
  viewMode: 'book',
  filteredPageIndex: 0,
  customCategories: [],
  editorSurface: 'catalog',
  activeWorkspaceId: null,
  activeWorkspacePageIndex: 0,
  selectedWorkspaceProductId: null,
  showWorkspaceSetupModal: false,
  editingWorkspaceId: null,
  showWorkspaceExportModal: false,
  showWorkspacePreviewModal: false,
  workspaceInspectorTab: 'layout',
  workspaceActionModal: null,
  uiTheme: 'light',

  setFilterFormCategory: (filterFormCategory) =>
    set({ filterFormCategory, filteredPageIndex: 0 }),
  setFilterTherapeuticCategory: (filterTherapeuticCategory) =>
    set({
      filterTherapeuticCategory,
      filterSubcategory: 'all',
      filteredPageIndex: 0,
    }),
  setFilterSubcategory: (filterSubcategory) =>
    set({ filterSubcategory, filteredPageIndex: 0 }),
  setFilterCustomFieldKey: (filterCustomFieldKey) =>
    set({ filterCustomFieldKey, filterCustomFieldValue: '', filteredPageIndex: 0 }),
  setFilterCustomFieldValue: (filterCustomFieldValue) =>
    set({ filterCustomFieldValue, filteredPageIndex: 0 }),
  setFilterSortBy: (filterSortBy) => set({ filterSortBy, filteredPageIndex: 0 }),
  setViewMode: (viewMode) => set({ viewMode, filteredPageIndex: 0 }),
  setFilteredPageIndex: (filteredPageIndex) =>
    set({ filteredPageIndex: Math.max(0, filteredPageIndex) }),
  resetFilters: () =>
    set({
      searchProductQuery: '',
      filterFormCategory: 'all',
      filterTherapeuticCategory: 'all',
      filterSubcategory: 'all',
      filterCustomFieldKey: 'all',
      filterCustomFieldValue: '',
      filterSortBy: 'custom',
      viewMode: 'book',
      filteredPageIndex: 0,
    }),
  addCustomCategory: (name) =>
    set((s) => {
      const clean = name.trim();
      if (!clean || s.customCategories.includes(clean)) return s;
      return { customCategories: [...s.customCategories, clean] };
    }),
  addCustomFieldDefinition: (def) => {
    get().mutateProject((draft) => {
      const existing = draft.customFieldDefinitions || [];
      const baseSlug = def.key
        .toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06FF]+/g, '_')
        .replace(/^_+|_+$/g, '') || `field_${existing.length + 1}`;
      let uniqueKey = baseSlug;
      let counter = 2;
      while (existing.some((f) => f.key === uniqueKey)) {
        uniqueKey = `${baseSlug}_${counter++}`;
      }
      const next: CustomFieldDefinition = {
        ...def,
        id: uid('cf'),
        key: uniqueKey,
        order: existing.length,
      };
      draft.customFieldDefinitions = [...existing, next];
      return draft;
    });
  },
  updateCustomFieldDefinition: (id, patch) => {
    get().mutateProject((draft) => {
      const list = draft.customFieldDefinitions || [];
      draft.customFieldDefinitions = list.map((f) =>
        f.id === id ? { ...f, ...patch } : f
      );
      return draft;
    });
  },
  deleteCustomFieldDefinition: (id) => {
    get().mutateProject((draft) => {
      const list = draft.customFieldDefinitions || [];
      const removed = list.find((f) => f.id === id);
      draft.customFieldDefinitions = list
        .filter((f) => f.id !== id)
        .map((f, idx) => ({ ...f, order: idx }));
      if (removed) {
        for (const p of draft.products) {
          if (p.customFields && removed.key in p.customFields) {
            delete p.customFields[removed.key];
          }
        }
      }
      return draft;
    });
  },
  setShowPdfImportModal: (showPdfImportModal) => set({ showPdfImportModal }),
  setShowCustomFieldsModal: (showCustomFieldsModal) => set({ showCustomFieldsModal }),
  setShowShortcutsModal: (showShortcutsModal) => set({ showShortcutsModal }),

  applyPdfAlternativesResult: (updatedProject) =>
    set((s) => ({
      project: updatedProject,
      undoStack: s.project ? [...s.undoStack.slice(-24), s.project] : s.undoStack,
      redoStack: [],
      saveStatus: 'saved',
      saveError: null,
    })),

  applyProductOrderingToBook: (orderedProducts, pageNamePrefix = 'Catalog Page') => {
    const current = get().project;
    if (!current) return;
    get().mutateProject((draft) => {
      if (!draft.originalProductOrder || draft.originalProductOrder.length === 0) {
        draft.originalProductOrder = draft.pages
          .flatMap((pg) => pg.placements.map((pl) => pl.productId))
          .filter((id, i, arr) => arr.indexOf(id) === i);
      }
      const orderSet = new Set(orderedProducts.map((p) => p.id));
      const remaining = draft.products.filter((p) => !orderSet.has(p.id));
      const fullList = [...orderedProducts, ...remaining];
      draft.products = fullList;
      draft.pages = buildPagesFromOrderedProducts(
        fullList,
        draft.pages,
        4,
        pageNamePrefix
      );
      return draft;
    });
    set({ activePageIndex: 0, viewMode: 'book', filterSortBy: 'custom' });
  },

  applySmartOrganizePlan: (plan) => {
    const current = get().project;
    if (!current) return;
    get().mutateProject((draft) => {
      if (!draft.originalProductOrder || draft.originalProductOrder.length === 0) {
        draft.originalProductOrder = draft.pages
          .flatMap((pg) => pg.placements.map((pl) => pl.productId))
          .filter((id, i, arr) => arr.indexOf(id) === i);
      }
      const orderSet = new Set(plan.orderedProducts.map((p) => p.id));
      const remaining = draft.products.filter((p) => !orderSet.has(p.id));
      draft.products = [...plan.orderedProducts, ...remaining];
      draft.pages = structuredClone(plan.proposedPages);
      return draft;
    });
    set({ activePageIndex: 0, viewMode: 'book', filterSortBy: 'custom' });
    notify.success(
      'Catalog organized',
      `Arranged ${plan.totalProducts} products across ${plan.pagesAfter} pages.`
    );
  },

  restoreOriginalImportOrder: () => {
    const current = get().project;
    if (!current) return;
    const restored = sortProducts(current.products, 'importOrder', current);
    get().applyProductOrderingToBook(restored, 'Catalog Page');
  },

  moveMultiplePlacementsToPage: (fromPageId, placementIds, toPageId) => {
    if (fromPageId === toPageId || placementIds.length === 0) return;
    const idSet = new Set(placementIds);
    get().mutateProject((draft) => {
      const fromPg = draft.pages.find((p) => p.id === fromPageId);
      const toPg = draft.pages.find((p) => p.id === toPageId);
      if (!fromPg || !toPg) return draft;
      const moved = fromPg.placements.filter((pl) => idSet.has(pl.placementId));
      fromPg.placements = fromPg.placements.filter(
        (pl) => !idSet.has(pl.placementId)
      );
      toPg.placements.push(...moved);
      return draft;
    });
  },

  assignUnmatchedPdfAlternative: (unmatchedId, productId) => {
    get().mutateProject((draft) => {
      const list = draft.unmatchedPdfAlternatives || [];
      const item = list.find((u) => u.id === unmatchedId);
      if (!item) return draft;
      item.assignedProductId = productId || undefined;
      item.resolved = Boolean(productId);
      if (productId) {
        const prod = draft.products.find((p) => p.id === productId);
        if (prod) {
          const existingKeys = new Set(
            prod.alternatives.map((a) => a.name.trim().toLowerCase())
          );
          item.alternativeNames.forEach((altName, i) => {
            if (existingKeys.has(altName.trim().toLowerCase())) return;
            prod.alternatives.push({
              id: `alt-pdf-manual-${unmatchedId}-${i + 1}`,
              name: altName,
              arabicName: altName,
              dosageForm: item.dosageForm,
              strength: item.packSize,
              status: 'approved',
              matchClass: 'B',
              evidenceType: 'pdf_official',
              confidence: 'medium',
              researchDate: item.importDate.slice(0, 10),
              sourcePdfFile: item.sourcePdfFile,
              pdfPageNumber: item.pdfPageNumber,
              extractedProductName: item.extractedProductName,
              associatedOriginalProductId: prod.id,
              importDate: item.importDate,
              matchingStatus: 'matched',
              notes: `Manually assigned from PDF Row #${item.pdfRowNumber ?? '?'}`,
            });
          });
        }
      }
      return draft;
    });
  },

  bootstrap: async (preferredProjectId?: string) => {
    set({ loading: true, error: null });
    try {
      const [projRes, assetRes, fontRes, tplRes, wsPresetRes] = await Promise.all([
        api.listProjects(),
        api.listAssets(),
        api.listFonts(),
        api.listTemplates(),
        api.listWorkspacePresets().catch(() => ({ presets: [] })),
      ]);

      syncFontFaces(fontRes.fonts);

      let activeProject: CatalogProject | null = null;
      const targetId = preferredProjectId || projRes.projects[0]?.id;
      if (targetId) {
        try {
          const res = await api.getProject(targetId);
          activeProject = res.project;
        } catch {
          if (projRes.projects[0]?.id) {
            const fallback = await api.getProject(projRes.projects[0].id);
            activeProject = fallback.project;
          }
        }
      }

      set({
        loading: false,
        projects: projRes.projects,
        assets: assetRes.assets,
        fonts: fontRes.fonts,
        templates: tplRes.templates,
        workspacePresets:
          wsPresetRes.presets.length > 0
            ? wsPresetRes.presets
            : BUILTIN_WORKSPACE_PRESETS.map((p) => ({ ...p, createdAt: '' })),
        project: activeProject,
        activePageIndex: 0,
        selectedTarget: null,
        editorSurface: 'catalog',
        activeWorkspaceId: activeProject?.workspaces?.[0]?.id ?? null,
        activeWorkspacePageIndex: 0,
        selectedWorkspaceProductId: null,
        undoStack: [],
        redoStack: [],
        saveStatus: 'saved',
      });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Failed to initialize studio',
      });
    }
  },

  refreshLists: async () => {
    const [projRes, assetRes, fontRes, tplRes, wsPresetRes] = await Promise.all([
      api.listProjects(),
      api.listAssets(),
      api.listFonts(),
      api.listTemplates(),
      api.listWorkspacePresets().catch(() => ({ presets: [] })),
    ]);
    syncFontFaces(fontRes.fonts);
    set({
      projects: projRes.projects,
      assets: assetRes.assets,
      fonts: fontRes.fonts,
      templates: tplRes.templates,
      workspacePresets:
        wsPresetRes.presets.length > 0
          ? wsPresetRes.presets
          : BUILTIN_WORKSPACE_PRESETS.map((p) => ({ ...p, createdAt: '' })),
    });
  },

  loadProject: async (id: string) => {
    set({ loading: true, error: null });
    try {
      const { project } = await api.getProject(id);
      set({
        loading: false,
        project,
        activePageIndex: 0,
        selectedTarget: null,
        editorSurface: 'catalog',
        activeWorkspaceId: project.workspaces?.[0]?.id ?? null,
        activeWorkspacePageIndex: 0,
        selectedWorkspaceProductId: null,
        undoStack: [],
        redoStack: [],
        saveStatus: 'saved',
        saveError: null,
      });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Failed to open project',
      });
    }
  },

  createProject: async (name: string, mode: 'empty' | 'demo') => {
    const { project } = await api.createProject({ name, mode });
    const { projects } = await api.listProjects();
    set({
      projects,
      project,
      activePageIndex: 0,
      selectedTarget: null,
      editorSurface: 'catalog',
      activeWorkspaceId: project.workspaces?.[0]?.id ?? null,
      activeWorkspacePageIndex: 0,
      selectedWorkspaceProductId: null,
      undoStack: [],
      redoStack: [],
      saveStatus: 'saved',
    });
    return project;
  },

  renameProject: async (id: string, name: string) => {
    const { project } = await api.renameProject(id, name);
    const { projects } = await api.listProjects();
    set((s) => ({
      projects,
      project: s.project?.id === id ? project : s.project,
    }));
  },

  duplicateProject: async (id: string) => {
    const { project } = await api.duplicateProject(id);
    const { projects } = await api.listProjects();
    set({
      projects,
      project,
      activePageIndex: 0,
      selectedTarget: null,
      editorSurface: 'catalog',
      activeWorkspaceId: project.workspaces?.[0]?.id ?? null,
      activeWorkspacePageIndex: 0,
      selectedWorkspaceProductId: null,
      undoStack: [],
      redoStack: [],
      saveStatus: 'saved',
    });
    return project;
  },

  saveProjectAs: async (newName: string) => {
    const current = get().project;
    if (!current || !newName.trim()) return null;
    await get().saveNow({ manual: false });
    const { project: duplicated } = await api.duplicateProject(current.id);
    const { project: renamed } = await api.renameProject(
      duplicated.id,
      newName.trim()
    );
    const { projects } = await api.listProjects();
    set({
      projects,
      project: renamed,
      activePageIndex: 0,
      selectedTarget: null,
      editorSurface: 'catalog',
      activeWorkspaceId: renamed.workspaces?.[0]?.id ?? null,
      activeWorkspacePageIndex: 0,
      selectedWorkspaceProductId: null,
      undoStack: [],
      redoStack: [],
      saveStatus: 'saved',
      saveError: null,
    });
    notify.success('Saved copy', `Created "${renamed.name}".`);
    return renamed;
  },

  deleteProject: async (id: string) => {
    await api.deleteProject(id);
    const { projects } = await api.listProjects();
    const current = get().project;
    if (current?.id === id) {
      if (projects[0]) {
        const next = await api.getProject(projects[0].id);
        set({
          projects,
          project: next.project,
          activePageIndex: 0,
          selectedTarget: null,
          undoStack: [],
          redoStack: [],
        });
      } else {
        const created = await api.createProject({
          name: 'New Pharmaceutical Catalog',
          mode: 'empty',
        });
        const listAfter = await api.listProjects();
        set({
          projects: listAfter.projects,
          project: created.project,
          activePageIndex: 0,
          selectedTarget: null,
        });
      }
    } else {
      set({ projects });
    }
  },

  importProjectArchive: async (file: File) => {
    const res = await api.importArchive(file);
    await get().refreshLists();
    set({
      project: res.project,
      activePageIndex: 0,
      selectedTarget: null,
      editorSurface: 'catalog',
      activeWorkspaceId: res.project.workspaces?.[0]?.id ?? null,
      activeWorkspacePageIndex: 0,
      selectedWorkspaceProductId: null,
      undoStack: [],
      redoStack: [],
      saveStatus: 'saved',
    });
    return { warnings: res.warnings };
  },

  saveNow: async (opts) => {
    const current = get().project;
    if (!current) return;
    if (autosaveTimer) {
      clearTimeout(autosaveTimer);
      autosaveTimer = null;
    }
    set({ saveStatus: 'saving', saveError: null });
    try {
      const { project: saved } = await api.saveProject(current);
      await clearEditorDraft(saved.id);
      const { projects } = await api.listProjects();
      set((s) => ({
        saveStatus: 'saved',
        saveError: null,
        projects,
        project: s.project ? { ...s.project, updatedAt: saved.updatedAt } : saved,
      }));
      if (opts?.manual) {
        notify.success('Project saved', `${saved.name} saved to database.`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save failed';
      set({
        saveStatus: 'failed',
        saveError: msg,
      });
      notify.error('Save failed', msg);
    }
  },

  setActivePageIndex: (index) => {
    const count = get().project?.pages.length ?? 1;
    set({
      activePageIndex: Math.max(0, Math.min(count - 1, index)),
      selectedTarget: null,
    });
  },

  selectTarget: (target) => set({ selectedTarget: target }),

  setZoom: (zoom, fitMode = false) =>
    set({ zoom: Math.max(0.3, Math.min(2, zoom)), fitMode }),

  setPreviewMode: (val) => set({ previewMode: val, selectedTarget: null }),

  setShowDesignSettingsModal: (val, tab) =>
    set((s) => ({
      showDesignSettingsModal: val,
      designSettingsTab: tab ?? s.designSettingsTab,
    })),

  setDesignSettingsTab: (designSettingsTab) => set({ designSettingsTab }),

  setShowExportModal: (val) => set({ showExportModal: val }),

  setLeftTab: (tab) => set({ leftTab: tab }),

  setSearchProductQuery: (q) => set({ searchProductQuery: q }),

  mutateProject: (updater, recordUndo = true) => {
    const current = get().project;
    if (!current) return;

    const next = updater(structuredClone(current));
    next.updatedAt = new Date().toISOString();

    set((state) => ({
      project: next,
      saveStatus: 'unsaved',
      saveError: null,
      undoStack: recordUndo
        ? [...state.undoStack.slice(-39), current]
        : state.undoStack,
      redoStack: recordUndo ? [] : state.redoStack,
    }));

    void saveEditorDraft(next);

    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      void get().saveNow();
    }, 1200);
  },

  undo: () => {
    const { undoStack, project } = get();
    if (!project || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    set((s) => ({
      project: prev,
      undoStack: s.undoStack.slice(0, -1),
      redoStack: [...s.redoStack, project],
      saveStatus: 'unsaved',
      activePageIndex: Math.min(s.activePageIndex, prev.pages.length - 1),
    }));
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => void get().saveNow(), 1200);
  },

  redo: () => {
    const { redoStack, project } = get();
    if (!project || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    set((s) => ({
      project: next,
      redoStack: s.redoStack.slice(0, -1),
      undoStack: [...s.undoStack, project],
      saveStatus: 'unsaved',
      activePageIndex: Math.min(s.activePageIndex, next.pages.length - 1),
    }));
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => void get().saveNow(), 1200);
  },

  addPage: () => {
    const current = get().project;
    if (!current) return;
    let insertedIdx = 0;
    const productPageCount = current.pages.filter((p) => !isCoverPage(p)).length;
    get().mutateProject((draft) => {
      const normalized = normalizeBookPageOrder(draft.pages);
      const backCoverIdx = normalized.findIndex(
        (p) => p.pageType === 'back-cover'
      );
      insertedIdx = backCoverIdx >= 0 ? backCoverIdx : normalized.length;
      normalized.splice(insertedIdx, 0, {
        id: uid('page'),
        name: `Page ${productPageCount + 1}`,
        pageType: 'product',
        placements: [],
        pageNumberOverride: null,
        designOverride: null,
      });
      draft.pages = normalized;
      return draft;
    });
    set({ activePageIndex: insertedIdx, selectedTarget: null });
  },

  addFrontCoverPage: (coverImage = null) => {
    const current = get().project;
    if (!current) return;
    const existingIdx = current.pages.findIndex(
      (p) => p.pageType === 'front-cover'
    );
    if (existingIdx >= 0) {
      if (coverImage !== undefined && coverImage !== null) {
        get().mutateProject((draft) => {
          const fc = draft.pages.find((p) => p.pageType === 'front-cover');
          if (fc) fc.coverImage = coverImage;
          draft.pages = normalizeBookPageOrder(draft.pages);
          return draft;
        });
      }
      set({ activePageIndex: 0, selectedTarget: { type: 'cover' }, viewMode: 'book' });
      return;
    }

    get().mutateProject((draft) => {
      const frontCover: CatalogPage = {
        id: uid('cover-front'),
        name: 'Front Cover',
        pageType: 'front-cover',
        coverImage: coverImage ?? null,
        placements: [],
        pageNumberOverride: null,
        designOverride: null,
      };
      draft.pages = normalizeBookPageOrder([frontCover, ...draft.pages]);
      return draft;
    });
    set({ activePageIndex: 0, selectedTarget: { type: 'cover' }, viewMode: 'book' });
  },

  addBackCoverPage: (coverImage = null) => {
    const current = get().project;
    if (!current) return;
    const existingIdx = current.pages.findIndex(
      (p) => p.pageType === 'back-cover'
    );
    if (existingIdx >= 0) {
      if (coverImage !== undefined && coverImage !== null) {
        get().mutateProject((draft) => {
          const bc = draft.pages.find((p) => p.pageType === 'back-cover');
          if (bc) bc.coverImage = coverImage;
          draft.pages = normalizeBookPageOrder(draft.pages);
          return draft;
        });
      }
      const nextPages = get().project?.pages || [];
      set({
        activePageIndex: Math.max(0, nextPages.length - 1),
        selectedTarget: { type: 'cover' },
        viewMode: 'book',
      });
      return;
    }

    let insertedIndex = current.pages.length;
    get().mutateProject((draft) => {
      const backCover: CatalogPage = {
        id: uid('cover-back'),
        name: 'Back Cover',
        pageType: 'back-cover',
        coverImage: coverImage ?? null,
        placements: [],
        pageNumberOverride: null,
        designOverride: null,
      };
      draft.pages = normalizeBookPageOrder([...draft.pages, backCover]);
      insertedIndex = draft.pages.length - 1;
      return draft;
    });
    set({
      activePageIndex: insertedIndex,
      selectedTarget: { type: 'cover' },
      viewMode: 'book',
    });
  },

  updateCoverImage: (pageId, coverImage) => {
    get().mutateProject((draft) => {
      const pg = draft.pages.find((p) => p.id === pageId);
      if (pg) {
        pg.coverImage = coverImage;
      }
      return draft;
    });
  },

  duplicatePage: (pageId) => {
    const current = get().project;
    if (!current) return;
    const idx = current.pages.findIndex((p) => p.id === pageId);
    if (idx < 0 || isCoverPage(current.pages[idx])) return;
    get().mutateProject((draft) => {
      const src = draft.pages[idx];
      const copy: CatalogPage = {
        ...structuredClone(src),
        id: uid('page'),
        name: `${src.name} (Copy)`,
        placements: src.placements.map((pl) => ({
          ...pl,
          placementId: uid('plc'),
        })),
      };
      draft.pages.splice(idx + 1, 0, copy);
      draft.pages = normalizeBookPageOrder(draft.pages);
      return draft;
    });
    set({ activePageIndex: idx + 1 });
  },

  deletePage: (pageId) => {
    const current = get().project;
    if (!current) return;
    const targetPg = current.pages.find((p) => p.id === pageId);
    if (!targetPg) return;
    const productCount = current.pages.filter((p) => !isCoverPage(p)).length;
    if (!isCoverPage(targetPg) && productCount <= 1) return;

    const idx = current.pages.findIndex((p) => p.id === pageId);
    get().mutateProject((draft) => {
      draft.pages = draft.pages.filter((p) => p.id !== pageId);
      return draft;
    });
    set((s) => ({
      activePageIndex: Math.max(0, Math.min(s.activePageIndex, idx > 0 ? idx - 1 : 0)),
      selectedTarget: null,
    }));
  },

  reorderPages: (oldIndex, newIndex) => {
    if (oldIndex === newIndex) return;
    const current = get().project;
    if (!current) return;
    const moving = current.pages[oldIndex];
    const target = current.pages[newIndex];
    if (!moving || !target || isCoverPage(moving) || isCoverPage(target)) return;
    get().mutateProject((draft) => {
      const [moved] = draft.pages.splice(oldIndex, 1);
      if (moved) draft.pages.splice(newIndex, 0, moved);
      draft.pages = normalizeBookPageOrder(draft.pages);
      return draft;
    });
    set({ activePageIndex: newIndex });
  },

  updatePageMeta: (pageId, patch) => {
    get().mutateProject((draft) => {
      const pg = draft.pages.find((p) => p.id === pageId);
      if (pg) Object.assign(pg, patch);
      return draft;
    });
  },

  addProduct: (initial, addToCurrentPage = true) => {
    const current = get().project;
    if (!current) return null;
    const now = new Date().toISOString();
    const newProduct: Product = {
      id: uid('prod'),
      productName: initial?.productName ?? 'NEW PRODUCT',
      productNameArabic: initial?.productNameArabic ?? '',
      dosageForm: initial?.dosageForm ?? 'CREAM',
      productImages: initial?.productImages ?? [],
      activeIngredients: initial?.activeIngredients ?? [
        { id: uid('ing'), name: 'Active Ingredient', amount: '10', unit: 'mg' },
      ],
      arabicDescription: initial?.arabicDescription ?? 'وصف المنتج باللغة العربية',
      alternatives: initial?.alternatives ?? [],
      displaySettings:
        initial?.displaySettings ??
        createDefaultDisplaySettings({
          uppercaseName: current.design.typography.defaultProductNameUppercase,
        }),
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    };

    const activeIdx = get().activePageIndex;
    let newPlacementId = '';

    get().mutateProject((draft) => {
      draft.products.push(newProduct);
      if (addToCurrentPage) {
        const candidatePg = draft.pages[activeIdx];
        const targetPg =
          candidatePg && !isCoverPage(candidatePg)
            ? candidatePg
            : draft.pages.find((p) => !isCoverPage(p));
        if (targetPg) {
          newPlacementId = uid('plc');
          targetPg.placements.push({
            placementId: newPlacementId,
            productId: newProduct.id,
            rowHeightMm: null,
          });
        }
      }
      return draft;
    });

    if (newPlacementId) {
      set({
        selectedTarget: {
          type: 'product',
          placementId: newPlacementId,
          productId: newProduct.id,
          subTarget: 'row',
        },
      });
    }
    return newProduct;
  },

  updateProduct: (productId, patch) => {
    get().mutateProject((draft) => {
      const idx = draft.products.findIndex((p) => p.id === productId);
      if (idx >= 0) {
        draft.products[idx] = {
          ...draft.products[idx],
          ...patch,
          updatedAt: new Date().toISOString(),
        };
      }
      return draft;
    });
  },

  duplicateProduct: (productId) => {
    const current = get().project;
    if (!current) return;
    const src = current.products.find((p) => p.id === productId);
    if (!src) return;
    const now = new Date().toISOString();
    const copy: Product = {
      ...structuredClone(src),
      id: uid('prod'),
      productName: `${src.productName} COPY`,
      isDemo: false,
      activeIngredients: src.activeIngredients.map((i) => ({ ...i, id: uid('ing') })),
      alternatives: src.alternatives.map((a) => ({ ...a, id: uid('alt') })),
      productImages: src.productImages.map((img) => ({ ...img, id: uid('img') })),
      createdAt: now,
      updatedAt: now,
    };
    const activeIdx = get().activePageIndex;
    get().mutateProject((draft) => {
      draft.products.push(copy);
      if (draft.pages[activeIdx]) {
        draft.pages[activeIdx].placements.push({
          placementId: uid('plc'),
          productId: copy.id,
          rowHeightMm: null,
        });
      }
      return draft;
    });
  },

  deleteProduct: (productId) => {
    get().mutateProject((draft) => {
      draft.products = draft.products.filter((p) => p.id !== productId);
      for (const pg of draft.pages) {
        pg.placements = pg.placements.filter((pl) => pl.productId !== productId);
      }
      for (const ws of draft.workspaces || []) {
        ws.selectedProductIds = ws.selectedProductIds.filter((id) => id !== productId);
        ws.excludedProductIds = (ws.excludedProductIds || []).filter(
          (id) => id !== productId
        );
        ws.duplicatedCards = (ws.duplicatedCards || []).filter(
          (dup) => dup.productId !== productId
        );
        ws.ordering.manualProductIds = ws.ordering.manualProductIds.filter(
          (id) => id !== productId
        );
        if (ws.cardOverrides && productId in ws.cardOverrides) {
          delete ws.cardOverrides[productId];
        }
      }
      return draft;
    });
    set((s) => ({
      selectedTarget:
        s.selectedTarget?.type === 'product' &&
        s.selectedTarget.productId === productId
          ? null
          : s.selectedTarget,
      selectedWorkspaceProductId:
        s.selectedWorkspaceProductId === productId
          ? null
          : s.selectedWorkspaceProductId,
    }));
  },

  addProductToPage: (productId, pageId) => {
    const activeIdx = get().activePageIndex;
    get().mutateProject((draft) => {
      const candidate = pageId
        ? draft.pages.find((p) => p.id === pageId)
        : draft.pages[activeIdx];
      const pg =
        candidate && !isCoverPage(candidate)
          ? candidate
          : draft.pages.find((p) => !isCoverPage(p));
      if (!pg) return draft;
      pg.placements.push({
        placementId: uid('plc'),
        productId,
        rowHeightMm: null,
      });
      return draft;
    });
  },

  removePlacement: (pageId, placementId) => {
    get().mutateProject((draft) => {
      const pg = draft.pages.find((p) => p.id === pageId);
      if (pg) {
        pg.placements = pg.placements.filter((pl) => pl.placementId !== placementId);
      }
      return draft;
    });
    set((s) => ({
      selectedTarget:
        s.selectedTarget?.type === 'product' &&
        s.selectedTarget.placementId === placementId
          ? null
          : s.selectedTarget,
    }));
  },

  reorderPlacements: (pageId, oldIndex, newIndex) => {
    if (oldIndex === newIndex) return;
    get().mutateProject((draft) => {
      const pg = draft.pages.find((p) => p.id === pageId);
      if (!pg) return draft;
      const [moved] = pg.placements.splice(oldIndex, 1);
      if (moved) pg.placements.splice(newIndex, 0, moved);
      return draft;
    });
  },

  movePlacementToPage: (fromPageId, placementId, toPageId) => {
    if (fromPageId === toPageId) return;
    get().mutateProject((draft) => {
      const fromPg = draft.pages.find((p) => p.id === fromPageId);
      const toPg = draft.pages.find((p) => p.id === toPageId);
      if (!fromPg || !toPg) return draft;
      const idx = fromPg.placements.findIndex((pl) => pl.placementId === placementId);
      if (idx < 0) return draft;
      const [moved] = fromPg.placements.splice(idx, 1);
      if (moved) toPg.placements.push(moved);
      return draft;
    });
  },

  setPlacementRowHeight: (pageId, placementId, rowHeightMm) => {
    get().mutateProject((draft) => {
      const pg = draft.pages.find((p) => p.id === pageId);
      const pl = pg?.placements.find((item) => item.placementId === placementId);
      if (pl) pl.rowHeightMm = rowHeightMm;
      return draft;
    });
  },

  updateDesign: (updater) => {
    get().mutateProject((draft) => {
      draft.design = updater(draft.design);
      return draft;
    });
  },

  updateFullDesign: (fullDesign, options) => {
    get().mutateProject((draft) => {
      draft.design.fullDesign = structuredClone(fullDesign);
      if (options?.resetCustomOverrides) {
        draft.design.header.useCustomOverride = false;
        draft.design.columnHeadings.useCustomOverride = false;
        draft.design.footer.useCustomOverride = false;
        for (const prod of draft.products) {
          prod.displaySettings.customOverrides = {};
        }
      }
      return draft;
    });
  },

  resetAllCustomOverrides: () => {
    get().mutateProject((draft) => {
      draft.design.header.useCustomOverride = false;
      draft.design.columnHeadings.useCustomOverride = false;
      draft.design.footer.useCustomOverride = false;
      for (const prod of draft.products) {
        prod.displaySettings.customOverrides = {};
      }
      return draft;
    });
  },

  updateHeader: (patch, currentPageOnly = false) => {
    const activeIdx = get().activePageIndex;
    get().mutateProject((draft) => {
      if (currentPageOnly && draft.pages[activeIdx]) {
        const pg = draft.pages[activeIdx];
        pg.designOverride = {
          ...(pg.designOverride || {}),
          header: { ...(pg.designOverride?.header || {}), ...patch },
        };
      } else {
        draft.design.header = { ...draft.design.header, ...patch };
      }
      return draft;
    });
  },

  updateFooter: (patch, currentPageOnly = false) => {
    const activeIdx = get().activePageIndex;
    get().mutateProject((draft) => {
      if (currentPageOnly && draft.pages[activeIdx]) {
        const pg = draft.pages[activeIdx];
        pg.designOverride = {
          ...(pg.designOverride || {}),
          footer: { ...(pg.designOverride?.footer || {}), ...patch },
        };
      } else {
        draft.design.footer = { ...draft.design.footer, ...patch };
      }
      return draft;
    });
  },

  resetDesignToReference: () => {
    get().mutateProject((draft) => {
      draft.design = createDefaultPageDesign();
      for (const pg of draft.pages) {
        pg.designOverride = null;
      }
      return draft;
    });
  },

  uploadAssetFile: async (file, category, name) => {
    const { asset } = await api.uploadAsset(file, category, name);
    set((s) => ({ assets: [asset, ...s.assets] }));
    return asset;
  },

  deleteAssetById: async (id) => {
    await api.deleteAsset(id);
    set((s) => ({ assets: s.assets.filter((a) => a.id !== id) }));
  },

  uploadFontFile: async (file, meta) => {
    const { font } = await api.uploadFont(file, meta);
    const nextFonts = [...get().fonts, font];
    syncFontFaces(nextFonts);
    set({ fonts: nextFonts });
    return font;
  },

  deleteFontById: async (id) => {
    await api.deleteFont(id);
    const nextFonts = get().fonts.filter((f) => f.id !== id);
    syncFontFaces(nextFonts);
    set({ fonts: nextFonts });
  },

  saveAsTemplate: async (name, description) => {
    const current = get().project;
    if (!current) return;
    const { template } = await api.saveTemplate({
      name,
      description,
      design: current.design,
    });
    set((s) => ({ templates: [template, ...s.templates] }));
  },

  applyTemplate: (template) => {
    get().mutateProject((draft) => {
      draft.design = structuredClone(template.design);
      return draft;
    });
  },

  deleteTemplateById: async (id) => {
    await api.deleteTemplate(id);
    set((s) => ({ templates: s.templates.filter((t) => t.id !== id) }));
  },

  setEditorSurface: (editorSurface, workspaceId) =>
    set((s) => ({
      editorSurface,
      activeWorkspaceId: workspaceId ?? s.activeWorkspaceId,
      activeWorkspacePageIndex: 0,
      selectedTarget: null,
      selectedWorkspaceProductId: null,
    })),

  setActiveWorkspaceId: (activeWorkspaceId) =>
    set({
      activeWorkspaceId,
      activeWorkspacePageIndex: 0,
      selectedWorkspaceProductId: null,
    }),

  setActiveWorkspacePageIndex: (activeWorkspacePageIndex) =>
    set({ activeWorkspacePageIndex: Math.max(0, activeWorkspacePageIndex) }),

  setSelectedWorkspaceProductId: (selectedWorkspaceProductId) =>
    set({ selectedWorkspaceProductId }),

  setShowWorkspaceSetupModal: (open, editingWorkspaceId = null) =>
    set({
      showWorkspaceSetupModal: open,
      editingWorkspaceId: open ? editingWorkspaceId : null,
    }),

  setShowWorkspaceExportModal: (showWorkspaceExportModal) =>
    set({ showWorkspaceExportModal }),

  setShowWorkspacePreviewModal: (showWorkspacePreviewModal) =>
    set({ showWorkspacePreviewModal }),

  createWorkspace: (name, options = {}) => {
    const proj = get().project;
    if (!proj) return null;
    const dynamicForms = getDynamicWorkspaceForms(
      proj.products,
      options.ordering?.formPriority
    );
    const dynamicCats = getDynamicWorkspaceCategories(
      proj.products,
      options.ordering?.categoryPriority
    );
    const base = createDefaultWorkspace(uid('ws'), name, options);
    const created: ProductOverviewWorkspace = {
      ...base,
      ordering: {
        ...base.ordering,
        formPriority: dynamicForms,
        categoryPriority: dynamicCats,
        manualProductIds:
          options.ordering?.manualProductIds && options.ordering.manualProductIds.length > 0
            ? options.ordering.manualProductIds
            : proj.products.map((p) => p.id),
      },
      design: {
        ...base.design,
        logoUrl:
          options.design?.logoUrl !== undefined
            ? options.design.logoUrl
            : proj.design.header.logoAssetUrl ||
              proj.design.footer.logoCustomUrl ||
              base.design.logoUrl,
        footerText:
          options.design?.footerText !== undefined
            ? options.design.footerText
            : proj.design.footer.items
                ?.filter((item) => item.visible && item.value.trim())
                .map((item) => `${item.label ? `${item.label} ` : ''}${item.value}`.trim())
                .join(' · ') || base.design.footerText,
        ...(options.design || {}),
      },
    };
    get().mutateProject((draft) => {
      draft.workspaces = [...(draft.workspaces || []), created];
      return draft;
    });
    set({
      editorSurface: 'workspace',
      activeWorkspaceId: created.id,
      activeWorkspacePageIndex: 0,
      selectedWorkspaceProductId: null,
      leftTab: 'workspaces',
    });
    return created;
  },

  updateWorkspace: (workspaceId, updater) => {
    const now = new Date().toISOString();
    get().mutateProject((draft) => {
      draft.workspaces = (draft.workspaces || []).map((ws) => {
        if (ws.id !== workspaceId) return ws;
        const next =
          typeof updater === 'function'
            ? updater(ws)
            : {
                ...ws,
                ...updater,
                design: updater.design ? { ...ws.design, ...updater.design } : ws.design,
                ordering: updater.ordering
                  ? { ...ws.ordering, ...updater.ordering }
                  : ws.ordering,
                planningGrid: updater.planningGrid
                  ? { ...ws.planningGrid, ...updater.planningGrid }
                  : ws.planningGrid,
              };
        return { ...next, updatedAt: now };
      });
      return draft;
    });
  },

  duplicateWorkspace: (workspaceId) => {
    const proj = get().project;
    if (!proj) return;
    const src = (proj.workspaces || []).find((w) => w.id === workspaceId);
    if (!src) return;
    const now = new Date().toISOString();
    const copy: ProductOverviewWorkspace = {
      ...structuredClone(src),
      id: uid('ws'),
      name: `${src.name} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    get().mutateProject((draft) => {
      const idx = (draft.workspaces || []).findIndex((w) => w.id === workspaceId);
      const list = [...(draft.workspaces || [])];
      list.splice(idx >= 0 ? idx + 1 : list.length, 0, copy);
      draft.workspaces = list;
      return draft;
    });
    set({
      editorSurface: 'workspace',
      activeWorkspaceId: copy.id,
      activeWorkspacePageIndex: 0,
      selectedWorkspaceProductId: null,
    });
  },

  deleteWorkspace: (workspaceId) => {
    const prevList = get().project?.workspaces || [];
    const remaining = prevList.filter((w) => w.id !== workspaceId);
    get().mutateProject((draft) => {
      draft.workspaces = (draft.workspaces || []).filter(
        (w) => w.id !== workspaceId
      );
      return draft;
    });
    set((s) => ({
      activeWorkspaceId:
        s.activeWorkspaceId === workspaceId
          ? remaining[0]?.id ?? null
          : s.activeWorkspaceId,
      editorSurface:
        s.activeWorkspaceId === workspaceId && remaining.length === 0
          ? 'catalog'
          : s.editorSurface,
      activeWorkspacePageIndex: 0,
      selectedWorkspaceProductId: null,
    }));
  },

  setWorkspaceSelection: (workspaceId, selectionMode, selectedProductIds) => {
    get().updateWorkspace(workspaceId, (ws) => ({
      ...ws,
      selectionMode,
      selectedProductIds:
        selectedProductIds !== undefined
          ? selectedProductIds
          : ws.selectedProductIds,
    }));
    set({ activeWorkspacePageIndex: 0 });
  },

  reorderWorkspaceManualProducts: (workspaceId, dragKey, dropKey) => {
    if (dragKey === dropKey) return;
    const proj = get().project;
    if (!proj) return;
    const ws = (proj.workspaces || []).find((w) => w.id === workspaceId);
    if (!ws) return;

    const currentItems = resolveOrderedWorkspaceDisplayItems(proj, ws).map(
      (it) => it.instanceKey
    );
    const allKeys = [...currentItems];
    for (const p of proj.products) {
      if (!allKeys.includes(p.id)) allKeys.push(p.id);
    }
    const fromIdx = allKeys.indexOf(dragKey);
    const toIdx = allKeys.indexOf(dropKey);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = allKeys.splice(fromIdx, 1);
    allKeys.splice(toIdx, 0, moved);

    get().updateWorkspace(workspaceId, (cur) => ({
      ...cur,
      ordering: {
        ...cur.ordering,
        mode: 'manual',
        manualProductIds: allKeys,
      },
    }));
  },

  autoArrangeWorkspace: (workspaceId) => {
    const proj = get().project;
    if (!proj) return;
    const ws = (proj.workspaces || []).find((w) => w.id === workspaceId);
    if (!ws) return;

    const arrangedProducts = resolveOrderedWorkspaceProducts(proj, {
      ...ws,
      ordering: {
        ...ws.ordering,
        mode: ws.ordering.mode === 'manual' ? 'form-priority' : ws.ordering.mode,
      },
    });
    const arrangedIds = arrangedProducts.map((p) => p.id);
    const dynamicForms = getDynamicWorkspaceForms(
      proj.products,
      ws.ordering.formPriority
    );
    const dynamicCats = getDynamicWorkspaceCategories(
      proj.products,
      ws.ordering.categoryPriority
    );

    get().updateWorkspace(workspaceId, (cur) => ({
      ...cur,
      ordering: {
        ...cur.ordering,
        mode: cur.ordering.mode === 'manual' ? 'form-priority' : cur.ordering.mode,
        formPriority: dynamicForms,
        categoryPriority: dynamicCats,
        manualProductIds: arrangedIds,
      },
    }));
    set({ activeWorkspacePageIndex: 0 });
  },

  updateWorkspaceCardOverride: (workspaceId, productId, patch) => {
    get().updateWorkspace(workspaceId, (ws) => {
      const nextOverrides = { ...(ws.cardOverrides || {}) };
      if (!patch) {
        delete nextOverrides[productId];
      } else {
        nextOverrides[productId] = {
          ...(nextOverrides[productId] || {}),
          ...patch,
        };
      }
      return {
        ...ws,
        cardOverrides: nextOverrides,
      };
    });
  },

  setWorkspaceInspectorTab: (workspaceInspectorTab) =>
    set({ workspaceInspectorTab }),

  setWorkspaceActionModal: (workspaceActionModal) =>
    set({ workspaceActionModal }),

  setUiTheme: (uiTheme) => set({ uiTheme }),

  duplicateWorkspaceCard: (workspaceId, instanceKey) => {
    const proj = get().project;
    if (!proj) return;
    const ws = (proj.workspaces || []).find((w) => w.id === workspaceId);
    if (!ws) return;

    const dupMatch = (ws.duplicatedCards || []).find(
      (d) => d.instanceId === instanceKey
    );
    const productId = dupMatch ? dupMatch.productId : instanceKey;
    if (!proj.products.some((p) => p.id === productId)) return;

    const newInstanceId = uid('wdup');
    get().updateWorkspace(workspaceId, (cur) => {
      const nextOverrides = { ...(cur.cardOverrides || {}) };
      if (nextOverrides[instanceKey]) {
        nextOverrides[newInstanceId] = structuredClone(
          nextOverrides[instanceKey]
        );
      }
      return {
        ...cur,
        duplicatedCards: [
          ...(cur.duplicatedCards || []),
          {
            instanceId: newInstanceId,
            productId,
            insertAfterKey: instanceKey,
          },
        ],
        cardOverrides: nextOverrides,
      };
    });
    set({ selectedWorkspaceProductId: newInstanceId });
  },

  excludeProductFromWorkspace: (workspaceId, targetKey) => {
    get().updateWorkspace(workspaceId, (ws) => {
      const isDup = (ws.duplicatedCards || []).some(
        (d) => d.instanceId === targetKey
      );
      if (isDup) {
        const nextOverrides = { ...(ws.cardOverrides || {}) };
        delete nextOverrides[targetKey];
        return {
          ...ws,
          duplicatedCards: (ws.duplicatedCards || []).filter(
            (d) => d.instanceId !== targetKey
          ),
          cardOverrides: nextOverrides,
        };
      }
      const nextExcluded = new Set(ws.excludedProductIds || []);
      nextExcluded.add(targetKey);
      return {
        ...ws,
        excludedProductIds: [...nextExcluded],
      };
    });
    set((s) => ({
      selectedWorkspaceProductId:
        s.selectedWorkspaceProductId === targetKey
          ? null
          : s.selectedWorkspaceProductId,
    }));
  },

  removeProductFromWorkspace: (workspaceId, targetKey) => {
    get().updateWorkspace(workspaceId, (ws) => {
      const isDup = (ws.duplicatedCards || []).some(
        (d) => d.instanceId === targetKey
      );
      if (isDup) {
        const nextOverrides = { ...(ws.cardOverrides || {}) };
        delete nextOverrides[targetKey];
        return {
          ...ws,
          duplicatedCards: (ws.duplicatedCards || []).filter(
            (d) => d.instanceId !== targetKey
          ),
          cardOverrides: nextOverrides,
        };
      }
      if (ws.selectionMode === 'selected') {
        return {
          ...ws,
          selectedProductIds: ws.selectedProductIds.filter(
            (id) => id !== targetKey
          ),
        };
      }
      const nextExcluded = new Set(ws.excludedProductIds || []);
      nextExcluded.add(targetKey);
      return {
        ...ws,
        excludedProductIds: [...nextExcluded],
      };
    });
    set((s) => ({
      selectedWorkspaceProductId:
        s.selectedWorkspaceProductId === targetKey
          ? null
          : s.selectedWorkspaceProductId,
    }));
  },

  restoreProductToWorkspace: (workspaceId, productId) => {
    get().updateWorkspace(workspaceId, (ws) => ({
      ...ws,
      excludedProductIds: (ws.excludedProductIds || []).filter(
        (id) => id !== productId
      ),
      selectedProductIds:
        ws.selectionMode === 'selected' &&
        !ws.selectedProductIds.includes(productId)
          ? [...ws.selectedProductIds, productId]
          : ws.selectedProductIds,
    }));
  },

  replaceWorkspaceProduct: (workspaceId, targetKey, newProductId) => {
    get().updateWorkspace(workspaceId, (ws) => {
      const dupIdx = (ws.duplicatedCards || []).findIndex(
        (d) => d.instanceId === targetKey
      );
      if (dupIdx >= 0) {
        const nextDups = [...(ws.duplicatedCards || [])];
        nextDups[dupIdx] = {
          ...nextDups[dupIdx],
          productId: newProductId,
        };
        return { ...ws, duplicatedCards: nextDups };
      }

      const nextExcluded = new Set(ws.excludedProductIds || []);
      nextExcluded.delete(newProductId);
      if (ws.selectionMode === 'all' && targetKey !== newProductId) {
        nextExcluded.add(targetKey);
      }

      const nextSelected =
        ws.selectionMode === 'selected'
          ? ws.selectedProductIds
              .map((id) => (id === targetKey ? newProductId : id))
              .filter((id, i, arr) => arr.indexOf(id) === i)
          : ws.selectedProductIds;

      const nextManual = ws.ordering.manualProductIds.map((id) =>
        id === targetKey ? newProductId : id
      );
      if (!nextManual.includes(newProductId)) nextManual.push(newProductId);

      const nextOverrides = { ...(ws.cardOverrides || {}) };
      if (nextOverrides[targetKey] && targetKey !== newProductId) {
        nextOverrides[newProductId] = nextOverrides[targetKey];
        delete nextOverrides[targetKey];
      }

      return {
        ...ws,
        selectedProductIds: nextSelected,
        excludedProductIds: [...nextExcluded],
        cardOverrides: nextOverrides,
        ordering: {
          ...ws.ordering,
          manualProductIds: nextManual,
        },
      };
    });
    set({ selectedWorkspaceProductId: newProductId });
  },

  applyWorkspaceDesignToAllProducts: (workspaceId, resetCustomOverrides = false) => {
    get().updateWorkspace(workspaceId, (ws) => {
      if (!resetCustomOverrides) return ws;
      const kept: typeof ws.cardOverrides = {};
      for (const [k, v] of Object.entries(ws.cardOverrides || {})) {
        if (v.locked) {
          kept[k] = v;
        }
      }
      return { ...ws, cardOverrides: kept };
    });
  },

  applyWorkspacePreset: (workspaceId, preset) => {
    get().updateWorkspace(workspaceId, (ws) => ({
      ...ws,
      layoutMode: preset.layoutMode,
      design: {
        ...ws.design,
        ...preset.design,
      },
    }));
  },

  resetWorkspaceDesign: (workspaceId) => {
    get().updateWorkspace(workspaceId, (ws) => {
      const def = createDefaultWorkspace(ws.id, ws.name, {
        pageSize: ws.pageSize,
        orientation: ws.orientation,
      });
      return {
        ...ws,
        layoutMode: def.layoutMode,
        design: {
          ...def.design,
          headerTitle: ws.design.headerTitle,
          headerSubtitle: ws.design.headerSubtitle,
          logoUrl: ws.design.logoUrl,
          footerText: ws.design.footerText,
        },
        planningGrid: def.planningGrid,
        pageBackgrounds: {},
      cardOverrides: {},
    };
  });
  notify.info('Workspace reset', 'Restored default workspace layout and styling.');
},

  updateWorkspacePageBackground: (workspaceId, pageIndex, bg) => {
    get().updateWorkspace(workspaceId, (ws) => {
      const next = { ...(ws.pageBackgrounds || {}) };
      const key = String(pageIndex);
      if (!bg) {
        delete next[key];
      } else {
        next[key] = bg;
      }
      return { ...ws, pageBackgrounds: next };
    });
  },

  saveCurrentAsWorkspacePreset: async (workspaceId, name, description) => {
    const proj = get().project;
    if (!proj) return;
    const ws = (proj.workspaces || []).find((w) => w.id === workspaceId);
    if (!ws) return;
    const { preset } = await api.saveWorkspacePreset({
      name,
      description,
      layoutMode: ws.layoutMode,
      design: ws.design,
    });
    set((s) => ({ workspacePresets: [...s.workspacePresets, preset] }));
    notify.success('Preset saved', `Saved "${preset.name}" to reusable workspace presets.`);
  },

  deleteWorkspacePresetById: async (id) => {
    await api.deleteWorkspacePreset(id);
    set((s) => ({
      workspacePresets: s.workspacePresets.filter((p) => p.id !== id),
    }));
  },
}));
