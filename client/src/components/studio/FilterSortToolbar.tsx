import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  BookOpen,
  Check,
  ChevronDown,
  Download,
  Filter,
  FolderPlus,
  Layers,
  MoreHorizontal,
  RotateCcw,
  Search,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import { useCatalogStore } from '../../store/catalogStore';
import {
  buildSmartOrganizePlan,
  filterProducts,
  getAvailableFilters,
  sortProducts,
  type FormFilterKey,
  type ProductSortKey,
} from '../../utils/productFiltering';
import { notify } from '../../utils/notify';

interface FilterSortToolbarProps {
  onOpenExportFiltered: () => void;
}

export const FilterSortToolbar: React.FC<FilterSortToolbarProps> = ({
  onOpenExportFiltered,
}) => {
  const {
    project,
    previewMode,
    searchProductQuery,
    filterFormCategory,
    filterTherapeuticCategory,
    filterSubcategory,
    filterCustomFieldKey,
    filterCustomFieldValue,
    filterSortBy,
    viewMode,
    customCategories,
    setSearchProductQuery,
    setFilterFormCategory,
    setFilterTherapeuticCategory,
    setFilterSubcategory,
    setFilterCustomFieldKey,
    setFilterCustomFieldValue,
    setFilterSortBy,
    setViewMode,
    resetFilters,
    addCustomCategory,
    applyProductOrderingToBook,
    applySmartOrganizePlan,
    restoreOriginalImportOrder,
    setShowCustomFieldsModal,
  } = useCatalogStore();

  const [showFilterPopover, setShowFilterPopover] = useState(false);
  const [showMorePopover, setShowMorePopover] = useState(false);
  const [showAutoOrganizeModal, setShowAutoOrganizeModal] = useState(false);
  const [autoRule, setAutoRule] = useState<ProductSortKey>('category');
  const [groupByFormInAuto, setGroupByFormInAuto] = useState(true);
  const [respectLocked, setRespectLocked] = useState(true);
  const [overflowSafePagination, setOverflowSafePagination] = useState(false);
  const [showNewCatInput, setShowNewCatInput] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setShowFilterPopover(false);
        setShowMorePopover(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowFilterPopover(false);
        setShowMorePopover(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  const available = useMemo(
    () => getAvailableFilters(project?.products || [], customCategories),
    [project?.products, customCategories]
  );

  const visibleCustomFields = useMemo(
    () =>
      (project?.customFieldDefinitions || [])
        .filter((f) => f.visible)
        .sort((a, b) => a.order - b.order),
    [project?.customFieldDefinitions]
  );

  const filteredProducts = useMemo(() => {
    if (!project) return [];
    const matched = filterProducts(project.products, {
      query: searchProductQuery,
      formCategory: filterFormCategory,
      therapeuticCategory: filterTherapeuticCategory,
      subcategory: filterSubcategory,
      customFieldKey: filterCustomFieldKey,
      customFieldValue: filterCustomFieldValue,
    });
    return sortProducts(matched, filterSortBy, project);
  }, [
    project,
    searchProductQuery,
    filterFormCategory,
    filterTherapeuticCategory,
    filterSubcategory,
    filterCustomFieldKey,
    filterCustomFieldValue,
    filterSortBy,
  ]);

  const smartOrganizePreview = useMemo(() => {
    if (!project || !showAutoOrganizeModal) return null;
    return buildSmartOrganizePlan(project, {
      primaryRule: autoRule,
      groupByDosageForm: groupByFormInAuto,
      respectLockedPositions: respectLocked,
      overflowSafePagination,
      namePrefix: 'Organized Page',
    });
  }, [
    project,
    showAutoOrganizeModal,
    autoRule,
    groupByFormInAuto,
    respectLocked,
    overflowSafePagination,
  ]);

  if (!project || previewMode) return null;

  const activeFilterCount =
    (filterFormCategory !== 'all' ? 1 : 0) +
    (filterTherapeuticCategory !== 'all' ? 1 : 0) +
    (filterSubcategory !== 'all' ? 1 : 0) +
    (filterCustomFieldKey !== 'all' ? 1 : 0);

  const hasActiveFilters = Boolean(searchProductQuery.trim()) || activeFilterCount > 0;

  const selectedCatObj = available.categories.find(
    (c) => c.name === filterTherapeuticCategory
  );

  const activeFormDef = available.forms.find((f) => f.key === filterFormCategory);

  const handleApplySorting = () => {
    const plan = buildSmartOrganizePlan(project, {
      primaryRule: filterSortBy === 'custom' ? 'category' : filterSortBy,
      groupByDosageForm: false,
      respectLockedPositions: true,
      overflowSafePagination: false,
      namePrefix: 'Sorted Page',
    });
    applySmartOrganizePlan(plan);
  };

  return (
    <>
      <div
        ref={barRef}
        className="filter-sort-bar no-print"
        data-testid="filter-sort-toolbar"
      >
        {/* Single Streamlined Smart Control Bar */}
        <div className="filter-bar-row smart-bar-main">
          {/* 1. Smart Global Search */}
          <div className="smart-search-wrap">
            <Search size={13} className="smart-search-icon" />
            <input
              type="text"
              className="input smart-search-input"
              dir="auto"
              data-testid="product-search-input"
              placeholder="Search products, active ingredients, dosage forms, alternatives, SKU..."
              value={searchProductQuery}
              onChange={(e) => setSearchProductQuery(e.target.value)}
            />
            {searchProductQuery && (
              <button
                type="button"
                className="smart-search-clear"
                onClick={() => setSearchProductQuery('')}
                title="Clear search"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {/* 2. Smart Dynamic Filter Popover */}
          <div className="toolbar-dropdown-wrap">
            <button
              type="button"
              data-testid="filter-popover-btn"
              className={`btn btn-sm ${
                activeFilterCount > 0 || showFilterPopover ? 'btn-active' : ''
              }`}
              onClick={() => {
                setShowMorePopover(false);
                setShowFilterPopover((prev) => !prev);
              }}
              title="Dynamic dosage form, specialty, and custom field filters"
            >
              <Filter size={12} />
              <span>Filter</span>
              {activeFilterCount > 0 && (
                <span className="smart-badge-count">{activeFilterCount}</span>
              )}
              <ChevronDown size={11} />
            </button>

            {showFilterPopover && (
              <div
                className="smart-popover-panel"
                data-testid="filter-popover-panel"
              >
                <div className="smart-popover-section">
                  <div className="smart-popover-title">
                    <span>Dosage Forms (Auto-Discovered)</span>
                    {filterFormCategory !== 'all' && (
                      <button
                        type="button"
                        className="btn-link-sm"
                        onClick={() => setFilterFormCategory('all')}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="smart-pill-grid">
                    {available.forms.map((form) => (
                      <button
                        key={form.key}
                        type="button"
                        data-testid={`form-filter-${form.key}`}
                        className={`btn btn-sm ${
                          filterFormCategory === form.key ? 'btn-active' : ''
                        }`}
                        style={{ height: 25, padding: '0 8px', fontSize: 11.5 }}
                        onClick={() => setFilterFormCategory(form.key as FormFilterKey)}
                      >
                        {form.label}{' '}
                        <span style={{ opacity: 0.75, fontSize: 10.5 }}>
                          ({form.count})
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="smart-popover-section">
                  <div className="smart-popover-title">
                    <span>Therapeutic Specialty &amp; Group</span>
                    {!showNewCatInput && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ height: 22, padding: '0 7px', fontSize: 10.5 }}
                        onClick={() => setShowNewCatInput(true)}
                      >
                        <FolderPlus size={11} /> + Category
                      </button>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <select
                      className="select"
                      data-testid="specialty-filter-select"
                      style={{ flex: 1, minWidth: 165, height: 28, fontSize: 11.5 }}
                      value={filterTherapeuticCategory}
                      onChange={(e) => setFilterTherapeuticCategory(e.target.value)}
                    >
                      <option value="all">
                        All Categories ({project.products.length})
                      </option>
                      {available.categories.map((cat) => (
                        <option key={cat.name} value={cat.name}>
                          {cat.name} ({cat.count})
                        </option>
                      ))}
                    </select>

                    {selectedCatObj && selectedCatObj.subcategories.length > 0 && (
                      <select
                        className="select"
                        data-testid="subcategory-filter-select"
                        style={{ flex: 1, minWidth: 140, height: 28, fontSize: 11.5 }}
                        value={filterSubcategory}
                        onChange={(e) => setFilterSubcategory(e.target.value)}
                      >
                        <option value="all">All Subcategories</option>
                        {selectedCatObj.subcategories.map((sub) => (
                          <option key={sub} value={sub}>
                            {sub}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {showNewCatInput && (
                    <div style={{ display: 'flex', gap: 5, marginTop: 6 }}>
                      <input
                        className="input"
                        style={{ flex: 1, height: 26, fontSize: 11.5 }}
                        placeholder="New therapeutic category..."
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newCatName.trim()) {
                            addCustomCategory(newCatName.trim());
                            setFilterTherapeuticCategory(newCatName.trim());
                            setNewCatName('');
                            setShowNewCatInput(false);
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        style={{ height: 26 }}
                        onClick={() => {
                          if (newCatName.trim()) {
                            addCustomCategory(newCatName.trim());
                            setFilterTherapeuticCategory(newCatName.trim());
                          }
                          setNewCatName('');
                          setShowNewCatInput(false);
                        }}
                      >
                        Add
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ height: 26 }}
                        onClick={() => setShowNewCatInput(false)}
                      >
                        <X size={11} />
                      </button>
                    </div>
                  )}
                </div>

                {visibleCustomFields.length > 0 && (
                  <div className="smart-popover-section">
                    <div className="smart-popover-title">
                      <span>Filter by Custom Field</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <select
                        className="select"
                        data-testid="custom-field-filter-select"
                        style={{ flex: 1, height: 28, fontSize: 11.5 }}
                        value={filterCustomFieldKey}
                        onChange={(e) => setFilterCustomFieldKey(e.target.value)}
                      >
                        <option value="all">Any Custom Field</option>
                        {visibleCustomFields.map((cf) => (
                          <option key={cf.id} value={cf.key}>
                            {cf.label}
                          </option>
                        ))}
                      </select>
                      {filterCustomFieldKey !== 'all' && (
                        <input
                          className="input"
                          style={{ flex: 1, height: 28, fontSize: 11.5 }}
                          placeholder="Contains value (or blank = populated)..."
                          value={filterCustomFieldValue}
                          onChange={(e) => setFilterCustomFieldValue(e.target.value)}
                        />
                      )}
                    </div>
                  </div>
                )}

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    paddingTop: 6,
                    borderTop: '1px solid var(--border-color)',
                  }}
                >
                  <div
                    style={{
                      display: 'inline-flex',
                      border: '1px solid var(--border-strong)',
                      borderRadius: 6,
                      overflow: 'hidden',
                    }}
                  >
                    <button
                      type="button"
                      data-testid="view-mode-book"
                      className={`btn btn-sm ${viewMode === 'book' ? 'btn-active' : ''}`}
                      style={{ border: 'none', borderRadius: 0, height: 26, fontSize: 11 }}
                      onClick={() => setViewMode('book')}
                    >
                      <BookOpen size={11} /> Book ({project.products.length})
                    </button>
                    <button
                      type="button"
                      data-testid="view-mode-filtered"
                      className={`btn btn-sm ${
                        viewMode === 'filtered' ? 'btn-active' : ''
                      }`}
                      style={{
                        border: 'none',
                        borderLeft: '1px solid var(--border-strong)',
                        borderRadius: 0,
                        height: 26,
                        fontSize: 11,
                      }}
                      onClick={() => setViewMode('filtered')}
                    >
                      <Layers size={11} /> Filtered ({filteredProducts.length})
                    </button>
                  </div>

                  <button
                    type="button"
                    data-testid="reset-filters-btn"
                    className="btn btn-sm"
                    onClick={resetFilters}
                  >
                    <RotateCcw size={11} /> Reset
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 3. Smart Sort Selector */}
          <div className="smart-sort-group">
            <ArrowUpDown size={12} color="#64748b" />
            <select
              className="select smart-sort-select"
              data-testid="product-sort-select"
              value={filterSortBy}
              onChange={(e) => setFilterSortBy(e.target.value as ProductSortKey)}
              title="Choose product sort criterion"
            >
              <option value="custom">Sort: Custom Manual Order</option>
              <option value="dosageForm">Sort: Dosage Form</option>
              <option value="category">Sort: Therapeutic Category</option>
              <option value="group">Sort: Group / Subcategory</option>
              <option value="nameAsc">Sort: Alphabetical (A–Z)</option>
              <option value="nameDesc">Sort: Alphabetical (Z–A)</option>
              <option value="activeIngredient">Sort: Active Ingredient</option>
              <option value="priceAsc">Sort: Price (Low → High)</option>
              <option value="priceDesc">Sort: Price (High → Low)</option>
              {visibleCustomFields.map((cf) => (
                <option key={cf.id} value={`field:${cf.key}`}>
                  Sort: {cf.label}
                </option>
              ))}
              <option value="importOrder">Sort: Original Import Order</option>
            </select>
          </div>

          {/* 4. Apply Sorting */}
          <button
            type="button"
            data-testid="apply-sorting-btn"
            className="btn btn-sm"
            onClick={handleApplySorting}
            title="Apply selected sort criterion across all book pages"
          >
            <Check size={12} color="#15803d" />
            <span>Apply Sorting</span>
          </button>

          {/* 5. Auto Organize */}
          <button
            type="button"
            data-testid="auto-organize-btn"
            className="btn btn-sm smart-auto-btn"
            onClick={() => setShowAutoOrganizeModal(true)}
            title="Open Smart Catalog Organizer preview"
          >
            <Sparkles size={12} />
            <span>Auto Organize</span>
          </button>

          {/* 6. Compact More Actions Menu */}
          <div className="toolbar-dropdown-wrap">
            <button
              type="button"
              data-testid="toolbar-more-actions-btn"
              className="btn btn-sm"
              onClick={() => {
                setShowFilterPopover(false);
                setShowMorePopover((prev) => !prev);
              }}
              title="Additional catalog & custom field actions"
            >
              <MoreHorizontal size={14} />
            </button>

            {showMorePopover && (
              <div className="toolbar-dropdown-menu" style={{ minWidth: 225 }}>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => {
                    setShowMorePopover(false);
                    setShowCustomFieldsModal(true);
                  }}
                >
                  <span>Custom Fields &amp; Columns...</span>
                  <Sliders size={12} />
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => {
                    setShowMorePopover(false);
                    setViewMode(viewMode === 'filtered' ? 'book' : 'filtered');
                  }}
                >
                  <span>
                    {viewMode === 'filtered'
                      ? `Switch to Complete Book (${project.products.length})`
                      : `Preview Filtered (${filteredProducts.length})`}
                  </span>
                  <Layers size={12} />
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  disabled={filteredProducts.length === 0}
                  onClick={() => {
                    setShowMorePopover(false);
                    onOpenExportFiltered();
                  }}
                >
                  <span>Export Filtered Products ({filteredProducts.length})</span>
                  <Download size={12} />
                </button>
                <div className="toolbar-dropdown-sep" />
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => {
                    setShowMorePopover(false);
                    restoreOriginalImportOrder();
                    notify.info('Restored order', 'Products restored to original import order.');
                  }}
                >
                  <span>Restore Original Order</span>
                  <RotateCcw size={12} />
                </button>
                <button
                  type="button"
                  className="toolbar-dropdown-item"
                  onClick={() => {
                    setShowMorePopover(false);
                    resetFilters();
                  }}
                >
                  <span>Reset All Filters</span>
                  <X size={12} />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Active Filter Chips Summary Strip (shown only when filters/filtered mode are active) */}
        {(hasActiveFilters || viewMode === 'filtered') && (
          <div className="filter-chips-strip">
            <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
              Matched {filteredProducts.length} of {project.products.length} products
            </span>
            <button
              type="button"
              className="filter-chip"
              onClick={() =>
                setViewMode(viewMode === 'filtered' ? 'book' : 'filtered')
              }
            >
              Mode: {viewMode === 'filtered' ? 'Filtered View' : 'Complete Book'}
            </button>
            {filterFormCategory !== 'all' && activeFormDef && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => setFilterFormCategory('all')}
              >
                Form: {activeFormDef.label} <X size={10} />
              </button>
            )}
            {filterTherapeuticCategory !== 'all' && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => setFilterTherapeuticCategory('all')}
              >
                Specialty: {filterTherapeuticCategory} <X size={10} />
              </button>
            )}
            {filterSubcategory !== 'all' && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => setFilterSubcategory('all')}
              >
                Group: {filterSubcategory} <X size={10} />
              </button>
            )}
            {filterCustomFieldKey !== 'all' && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => setFilterCustomFieldKey('all')}
              >
                Field: {filterCustomFieldKey}
                {filterCustomFieldValue ? `=${filterCustomFieldValue}` : ''}{' '}
                <X size={10} />
              </button>
            )}
            {searchProductQuery.trim() && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => setSearchProductQuery('')}
              >
                Search: &ldquo;{searchProductQuery}&rdquo; <X size={10} />
              </button>
            )}
            <button
              type="button"
              className="filter-chip"
              onClick={resetFilters}
              style={{ marginLeft: 'auto' }}
            >
              Reset <RotateCcw size={10} />
            </button>
          </div>
        )}
      </div>

      {/* Smart Catalog Organizer Preview Modal */}
      {showAutoOrganizeModal && smartOrganizePreview && (
        <div
          className="modal-backdrop"
          onClick={() => setShowAutoOrganizeModal(false)}
        >
          <div
            className="modal-card"
            data-testid="smart-organize-modal"
            style={{ maxWidth: 740, width: '94vw' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={16} color="#d9242b" />
                <h2 style={{ margin: 0 }}>Smart Catalog Organizer — Preview</h2>
              </div>
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => setShowAutoOrganizeModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div
              className="modal-body"
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              {/* Controls */}
              <div className="field-grid-2">
                <div className="field-row">
                  <label className="field-label">Primary Organization Rule</label>
                  <select
                    className="select"
                    value={autoRule}
                    onChange={(e) => setAutoRule(e.target.value as ProductSortKey)}
                  >
                    <option value="category">Therapeutic Category</option>
                    <option value="dosageForm">Dosage Form</option>
                    <option value="group">Subcategory / Group</option>
                    <option value="nameAsc">Alphabetical Name (A–Z)</option>
                    <option value="activeIngredient">Active Ingredient</option>
                    <option value="priceAsc">Price (Low → High)</option>
                    <option value="priceDesc">Price (High → Low)</option>
                  </select>
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: 5,
                    fontSize: 12,
                  }}
                >
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={groupByFormInAuto}
                      onChange={(e) => setGroupByFormInAuto(e.target.checked)}
                    />
                    Keep same Dosage Form grouped together
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={respectLocked}
                      onChange={(e) => setRespectLocked(e.target.checked)}
                    />
                    Respect locked manual product positions
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={overflowSafePagination}
                      onChange={(e) => setOverflowSafePagination(e.target.checked)}
                    />
                    Auto-split dense rows so products never overflow A4
                  </label>
                </div>
              </div>

              {/* Impact Summary Stats */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                  gap: 8,
                }}
              >
                <div className="prop-section" style={{ padding: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 18, fontWeight: 800 }}>
                    {smartOrganizePreview.totalProducts}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                    Total Products
                  </div>
                </div>
                <div className="prop-section" style={{ padding: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 18, fontWeight: 800 }}>
                    {smartOrganizePreview.pagesBefore} → {smartOrganizePreview.pagesAfter}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                    Pages (Before → After)
                  </div>
                </div>
                <div className="prop-section" style={{ padding: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 18, fontWeight: 800 }}>
                    {smartOrganizePreview.groups.length}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                    Target Groups
                  </div>
                </div>
                <div className="prop-section" style={{ padding: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 18, fontWeight: 800 }}>
                    {smartOrganizePreview.movedProducts.length}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                    Page Moves ({smartOrganizePreview.lockedPreservedCount} locked)
                  </div>
                </div>
              </div>

              {/* New Groupings */}
              <div className="prop-section" style={{ padding: 8 }}>
                <div className="prop-section-title">Resulting Groups</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {smartOrganizePreview.groups.map((g) => (
                    <span
                      key={g.name}
                      style={{
                        fontSize: 11,
                        padding: '2px 8px',
                        borderRadius: 99,
                        background: 'var(--bg-panel)',
                        border: '1px solid var(--border-color)',
                        fontWeight: 600,
                      }}
                    >
                      {g.name} ({g.count})
                    </span>
                  ))}
                </div>
              </div>

              {/* Products Changing Pages + Resulting Page Layout */}
              {smartOrganizePreview.movedProducts.length > 0 && (
                <div
                  style={{
                    maxHeight: 130,
                    overflowY: 'auto',
                    border: '1px solid var(--border-color)',
                    borderRadius: 8,
                    padding: 8,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>
                    Products Moving Between Pages ({smartOrganizePreview.movedProducts.length})
                  </div>
                  {smartOrganizePreview.movedProducts.slice(0, 40).map((mv) => (
                    <div
                      key={mv.productId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: 11.5,
                        padding: '2px 4px',
                      }}
                    >
                      <strong>{mv.productName}</strong>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {mv.fromPage ? `Page ${mv.fromPage}` : 'Unplaced'}
                        <ArrowRight size={11} />
                        <strong>Page {mv.toPage}</strong>
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div
                style={{
                  maxHeight: 190,
                  overflowY: 'auto',
                  border: '1px solid var(--border-color)',
                  borderRadius: 8,
                  padding: 8,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                {smartOrganizePreview.proposedPages
                  .filter((p) => p.pageType !== 'front-cover' && p.pageType !== 'back-cover')
                  .map((pg, idx) => (
                    <div
                      key={pg.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '5px 8px',
                        background: 'var(--bg-subtle)',
                        borderRadius: 6,
                        fontSize: 11.5,
                      }}
                    >
                      <strong style={{ minWidth: 150 }}>
                        Page {idx + 1}: {pg.name.replace(/^Page \d+ - /, '')}
                      </strong>
                      <span style={{ color: 'var(--text-secondary)', flex: 1 }}>
                        {pg.placements.length === 0
                          ? '(Empty Page)'
                          : pg.placements
                              .map(
                                (pl) =>
                                  project.products.find((p) => p.id === pl.productId)
                                    ?.productName || pl.productId
                              )
                              .join(' • ')}
                      </span>
                    </div>
                  ))}
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    restoreOriginalImportOrder();
                    setShowAutoOrganizeModal(false);
                  }}
                >
                  <RotateCcw size={13} /> Restore Original Order
                </button>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setShowAutoOrganizeModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-testid="confirm-auto-organize-btn"
                    className="btn btn-primary"
                    onClick={() => {
                      applySmartOrganizePlan(smartOrganizePreview);
                      setShowAutoOrganizeModal(false);
                    }}
                  >
                    Confirm &amp; Organize (Undoable)
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
