import { create } from 'zustand';
import {
  createDefaultDisplaySettings,
  createDefaultPageDesign,
} from '@shared/defaults';
import type {
  AssetItem,
  CatalogPage,
  CatalogProject,
  FontAsset,
  FooterConfig,
  HeaderConfig,
  PageDesignSettings,
  PageTemplate,
  Product,
  ProjectSummary,
} from '@shared/types';
import { api } from '../api/client';
import { syncFontFaces } from '../utils/fontLoader';
import { clearEditorDraft, saveEditorDraft } from '../utils/indexedDbDrafts';
import {
  buildPagesFromOrderedProducts,
  sortProducts,
  type FormFilterKey,
  type ProductSortKey,
} from '../utils/productFiltering';
import type { SelectionTarget } from '../components/print/PharmaceuticalCatalogPage';

export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'failed';
export type LeftSidebarTab = 'pages' | 'products' | 'assets' | 'templates';

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
}

let autosaveTimer: ReturnType<typeof setTimeout> | null = null;

interface CatalogStoreState {
  loading: boolean;
  error: string | null;
  projects: ProjectSummary[];
  project: CatalogProject | null;
  assets: AssetItem[];
  fonts: FontAsset[];
  templates: PageTemplate[];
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
  showExportModal: boolean;
  showPdfImportModal: boolean;
  leftTab: LeftSidebarTab;
  searchProductQuery: string;
  filterFormCategory: FormFilterKey;
  filterTherapeuticCategory: string;
  filterSubcategory: string;
  filterSortBy: ProductSortKey;
  viewMode: 'book' | 'filtered';
  filteredPageIndex: number;
  customCategories: string[];

  // Bootstrap & Project actions
  bootstrap: (preferredProjectId?: string) => Promise<void>;
  refreshLists: () => Promise<void>;
  loadProject: (id: string) => Promise<void>;
  createProject: (name: string, mode: 'empty' | 'demo') => Promise<CatalogProject>;
  renameProject: (id: string, name: string) => Promise<void>;
  duplicateProject: (id: string) => Promise<CatalogProject>;
  deleteProject: (id: string) => Promise<void>;
  importProjectArchive: (file: File) => Promise<{ warnings: string[] }>;
  saveNow: () => Promise<void>;

  // Editor state & history
  setActivePageIndex: (index: number) => void;
  selectTarget: (target: SelectionTarget | null) => void;
  setZoom: (zoom: number, fitMode?: boolean) => void;
  setPreviewMode: (val: boolean) => void;
  setShowDesignSettingsModal: (val: boolean) => void;
  setShowExportModal: (val: boolean) => void;
  setShowPdfImportModal: (val: boolean) => void;
  setLeftTab: (tab: LeftSidebarTab) => void;
  setSearchProductQuery: (q: string) => void;
  setFilterFormCategory: (form: FormFilterKey) => void;
  setFilterTherapeuticCategory: (category: string) => void;
  setFilterSubcategory: (sub: string) => void;
  setFilterSortBy: (sort: ProductSortKey) => void;
  setViewMode: (mode: 'book' | 'filtered') => void;
  setFilteredPageIndex: (index: number) => void;
  resetFilters: () => void;
  addCustomCategory: (name: string) => void;
  applyPdfAlternativesResult: (updatedProject: CatalogProject) => void;
  applyProductOrderingToBook: (
    orderedProducts: Product[],
    pageNamePrefix?: string
  ) => void;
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

  // Page management
  addPage: () => void;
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
}

export const useCatalogStore = create<CatalogStoreState>((set, get) => ({
  loading: true,
  error: null,
  projects: [],
  project: null,
  assets: [],
  fonts: [],
  templates: [],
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
  showExportModal: false,
  showPdfImportModal: false,
  leftTab: 'pages',
  searchProductQuery: '',
  filterFormCategory: 'all',
  filterTherapeuticCategory: 'all',
  filterSubcategory: 'all',
  filterSortBy: 'custom',
  viewMode: 'book',
  filteredPageIndex: 0,
  customCategories: [],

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
  setShowPdfImportModal: (showPdfImportModal) => set({ showPdfImportModal }),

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
      const [projRes, assetRes, fontRes, tplRes] = await Promise.all([
        api.listProjects(),
        api.listAssets(),
        api.listFonts(),
        api.listTemplates(),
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
        project: activeProject,
        activePageIndex: 0,
        selectedTarget: null,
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
    const [projRes, assetRes, fontRes, tplRes] = await Promise.all([
      api.listProjects(),
      api.listAssets(),
      api.listFonts(),
      api.listTemplates(),
    ]);
    syncFontFaces(fontRes.fonts);
    set({
      projects: projRes.projects,
      assets: assetRes.assets,
      fonts: fontRes.fonts,
      templates: tplRes.templates,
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
      undoStack: [],
      redoStack: [],
      saveStatus: 'saved',
    });
    return project;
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
      undoStack: [],
      redoStack: [],
      saveStatus: 'saved',
    });
    return { warnings: res.warnings };
  },

  saveNow: async () => {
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
    } catch (err) {
      set({
        saveStatus: 'failed',
        saveError: err instanceof Error ? err.message : 'Save failed',
      });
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

  setShowDesignSettingsModal: (val) => set({ showDesignSettingsModal: val }),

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
    const nextIndex = current.pages.length;
    get().mutateProject((draft) => {
      draft.pages.push({
        id: uid('page'),
        name: `Page ${nextIndex + 1}`,
        placements: [],
        pageNumberOverride: null,
        designOverride: null,
      });
      return draft;
    });
    set({ activePageIndex: nextIndex, selectedTarget: null });
  },

  duplicatePage: (pageId) => {
    const current = get().project;
    if (!current) return;
    const idx = current.pages.findIndex((p) => p.id === pageId);
    if (idx < 0) return;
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
      return draft;
    });
    set({ activePageIndex: idx + 1 });
  },

  deletePage: (pageId) => {
    const current = get().project;
    if (!current || current.pages.length <= 1) return;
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
    get().mutateProject((draft) => {
      const [moved] = draft.pages.splice(oldIndex, 1);
      if (moved) draft.pages.splice(newIndex, 0, moved);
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
      if (addToCurrentPage && draft.pages[activeIdx]) {
        newPlacementId = uid('plc');
        draft.pages[activeIdx].placements.push({
          placementId: newPlacementId,
          productId: newProduct.id,
          rowHeightMm: null,
        });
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
      return draft;
    });
    set((s) => ({
      selectedTarget:
        s.selectedTarget?.type === 'product' &&
        s.selectedTarget.productId === productId
          ? null
          : s.selectedTarget,
    }));
  },

  addProductToPage: (productId, pageId) => {
    const activeIdx = get().activePageIndex;
    get().mutateProject((draft) => {
      const pg = pageId
        ? draft.pages.find((p) => p.id === pageId)
        : draft.pages[activeIdx];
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
}));
