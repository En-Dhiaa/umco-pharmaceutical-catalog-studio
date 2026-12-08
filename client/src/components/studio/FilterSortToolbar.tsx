import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BookOpen,
  Download,
  Filter,
  FolderPlus,
  Layers,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useCatalogStore } from '../../store/catalogStore';
import {
  buildPagesFromOrderedProducts,
  filterProducts,
  FORM_CATEGORY_DEFS,
  getAvailableFilters,
  sortProducts,
  type FormFilterKey,
  type ProductSortKey,
} from '../../utils/productFiltering';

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
    filterSortBy,
    viewMode,
    customCategories,
    setSearchProductQuery,
    setFilterFormCategory,
    setFilterTherapeuticCategory,
    setFilterSubcategory,
    setFilterSortBy,
    setViewMode,
    resetFilters,
    addCustomCategory,
    applyProductOrderingToBook,
    restoreOriginalImportOrder,
  } = useCatalogStore();

  const [showAutoOrganizeModal, setShowAutoOrganizeModal] = useState(false);
  const [groupByFormInAuto, setGroupByFormInAuto] = useState(false);
  const [showNewCatInput, setShowNewCatInput] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const available = useMemo(
    () => getAvailableFilters(project?.products || [], customCategories),
    [project?.products, customCategories]
  );

  const filteredProducts = useMemo(() => {
    if (!project) return [];
    const matched = filterProducts(project.products, {
      query: searchProductQuery,
      formCategory: filterFormCategory,
      therapeuticCategory: filterTherapeuticCategory,
      subcategory: filterSubcategory,
    });
    return sortProducts(matched, filterSortBy, project);
  }, [
    project,
    searchProductQuery,
    filterFormCategory,
    filterTherapeuticCategory,
    filterSubcategory,
    filterSortBy,
  ]);

  const autoOrganizedPreview = useMemo(() => {
    if (!project) return [];
    const ordered = sortProducts(
      project.products,
      'category',
      project,
      groupByFormInAuto
    );
    return buildPagesFromOrderedProducts(ordered, [], 4, 'Organized Page');
  }, [project, groupByFormInAuto]);

  if (!project || previewMode) return null;

  const hasActiveFilters =
    Boolean(searchProductQuery.trim()) ||
    filterFormCategory !== 'all' ||
    filterTherapeuticCategory !== 'all' ||
    filterSubcategory !== 'all';

  const selectedCatObj = available.categories.find(
    (c) => c.name === filterTherapeuticCategory
  );

  const activeFormDef = FORM_CATEGORY_DEFS.find(
    (f) => f.key === filterFormCategory
  );

  const handleSaveCurrentSortToBook = () => {
    const orderedAll = sortProducts(project.products, filterSortBy, project);
    const labelMap: Record<ProductSortKey, string> = {
      custom: 'Catalog Page',
      category: 'Specialty Page',
      dosageForm: 'Dosage Form Page',
      nameAsc: 'Sorted A-Z Page',
      nameDesc: 'Sorted Z-A Page',
      importOrder: 'Imported Order Page',
    };
    applyProductOrderingToBook(orderedAll, labelMap[filterSortBy]);
  };

  return (
    <>
      <div className="filter-sort-bar no-print" data-testid="filter-sort-toolbar">
        {/* Row 1: Search + Form Quick Filter Pills */}
        <div className="filter-bar-row">
          <div style={{ position: 'relative', minWidth: 230, flex: '0 1 280px' }}>
            <Search
              size={13}
              style={{
                position: 'absolute',
                left: 8,
                top: 8,
                color: '#64748b',
                pointerEvents: 'none',
              }}
            />
            <input
              type="text"
              className="input"
              dir="auto"
              data-testid="product-search-input"
              style={{ paddingLeft: 26, paddingRight: searchProductQuery ? 24 : 8, height: 29, fontSize: 12 }}
              placeholder="Search name, Arabic, ingredient, form, alternative..."
              value={searchProductQuery}
              onChange={(e) => setSearchProductQuery(e.target.value)}
            />
            {searchProductQuery && (
              <button
                type="button"
                onClick={() => setSearchProductQuery('')}
                title="Clear search"
                style={{
                  position: 'absolute',
                  right: 5,
                  top: 5,
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  color: '#64748b',
                  padding: 2,
                }}
              >
                <X size={12} />
              </button>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              flexWrap: 'wrap',
              flex: 1,
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 11,
                fontWeight: 700,
                color: '#475569',
                marginRight: 2,
              }}
            >
              <Filter size={12} /> Form:
            </span>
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

        {/* Row 2: Specialty Filter + Sorting + Viewing Modes + Catalog Organization */}
        <div className="filter-bar-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <label style={{ fontSize: 11, fontWeight: 700, color: '#475569' }}>
              Specialty:
            </label>
            <select
              className="select"
              data-testid="specialty-filter-select"
              style={{ width: 'auto', minWidth: 175, height: 27, fontSize: 11.5, padding: '2px 8px' }}
              value={filterTherapeuticCategory}
              onChange={(e) => setFilterTherapeuticCategory(e.target.value)}
            >
              <option value="all">
                All Therapeutic Categories ({project.products.length})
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
                style={{ width: 'auto', minWidth: 145, height: 27, fontSize: 11.5, padding: '2px 8px' }}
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

            {!showNewCatInput ? (
              <button
                type="button"
                className="btn btn-sm"
                style={{ height: 26, padding: '0 7px', fontSize: 11 }}
                title="Add new therapeutic category to workspace"
                onClick={() => setShowNewCatInput(true)}
              >
                <FolderPlus size={12} /> + Category
              </button>
            ) : (
              <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                <input
                  className="input"
                  style={{ width: 140, height: 26, fontSize: 11.5, padding: '2px 6px' }}
                  placeholder="New category..."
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
                  style={{ height: 26, padding: '0 7px' }}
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
                  style={{ height: 26, padding: '0 6px' }}
                  onClick={() => setShowNewCatInput(false)}
                >
                  <X size={11} />
                </button>
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginLeft: 'auto' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: '#475569' }}>
              <ArrowUpDown size={12} /> Sort:
            </span>
            <select
              className="select"
              data-testid="product-sort-select"
              style={{ width: 'auto', minWidth: 165, height: 27, fontSize: 11.5, padding: '2px 8px' }}
              value={filterSortBy}
              onChange={(e) => setFilterSortBy(e.target.value as ProductSortKey)}
            >
              <option value="custom">Custom Manual Order</option>
              <option value="category">Therapeutic Category</option>
              <option value="dosageForm">Dosage Form</option>
              <option value="nameAsc">Product Name A–Z</option>
              <option value="nameDesc">Product Name Z–A</option>
              <option value="importOrder">Original Import Order</option>
            </select>

            {filterSortBy !== 'custom' && (
              <button
                type="button"
                className="btn btn-sm"
                style={{ height: 26, padding: '0 8px', fontSize: 11 }}
                title="Apply current sort order across saved 4-per-page book pages"
                onClick={handleSaveCurrentSortToBook}
              >
                Save Order to Book
              </button>
            )}

            <div
              style={{
                display: 'inline-flex',
                border: '1px solid #cbd5e1',
                borderRadius: 6,
                overflow: 'hidden',
              }}
            >
              <button
                type="button"
                data-testid="view-mode-book"
                className={`btn btn-sm ${viewMode === 'book' ? 'btn-active' : ''}`}
                style={{
                  border: 'none',
                  borderRadius: 0,
                  height: 26,
                  padding: '0 8px',
                  fontSize: 11,
                }}
                onClick={() => setViewMode('book')}
              >
                <BookOpen size={11} /> Complete Book ({project.products.length})
              </button>
              <button
                type="button"
                data-testid="view-mode-filtered"
                className={`btn btn-sm ${viewMode === 'filtered' ? 'btn-active' : ''}`}
                style={{
                  border: 'none',
                  borderLeft: '1px solid #cbd5e1',
                  borderRadius: 0,
                  height: 26,
                  padding: '0 8px',
                  fontSize: 11,
                }}
                onClick={() => setViewMode('filtered')}
              >
                <Layers size={11} /> Filtered View ({filteredProducts.length})
              </button>
            </div>

            <button
              type="button"
              data-testid="auto-organize-btn"
              className="btn btn-sm"
              style={{
                height: 26,
                padding: '0 8px',
                fontSize: 11,
                background: '#fff7ed',
                borderColor: '#fdba74',
                color: '#9a3412',
              }}
              onClick={() => setShowAutoOrganizeModal(true)}
            >
              <Sparkles size={11} /> Auto Organize Catalog
            </button>

            {(hasActiveFilters || viewMode === 'filtered') && (
              <button
                type="button"
                data-testid="export-filtered-btn"
                className="btn btn-sm btn-primary"
                style={{ height: 26, padding: '0 8px', fontSize: 11 }}
                disabled={filteredProducts.length === 0}
                onClick={onOpenExportFiltered}
              >
                <Download size={11} /> Export Filtered ({filteredProducts.length})
              </button>
            )}

            {(hasActiveFilters || filterSortBy !== 'custom' || viewMode === 'filtered') && (
              <button
                type="button"
                data-testid="reset-filters-btn"
                className="btn btn-sm"
                style={{ height: 26, padding: '0 8px', fontSize: 11 }}
                onClick={resetFilters}
              >
                <RotateCcw size={11} /> Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* Row 3: Active Filter Chips & Summary */}
        {(hasActiveFilters || viewMode === 'filtered') && (
          <div className="filter-chips-strip">
            <span style={{ fontWeight: 700, color: '#0f172a' }}>
              Matched {filteredProducts.length} of {project.products.length} products
              {' '}({Math.max(1, Math.ceil(filteredProducts.length / 4))} preview{' '}
              {Math.ceil(filteredProducts.length / 4) === 1 ? 'page' : 'pages'} at 4/page)
            </span>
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
                Subcategory: {filterSubcategory} <X size={10} />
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
            <span style={{ color: '#64748b', marginLeft: 'auto', fontSize: 10.5 }}>
              Complete Catalog Book ({project.pages.length} saved pages) remains safe & unmodified.
            </span>
          </div>
        )}
      </div>

      {/* Confirmation Modal for Auto Organize Catalog */}
      {showAutoOrganizeModal && (
        <div
          className="modal-backdrop"
          onClick={() => setShowAutoOrganizeModal(false)}
        >
          <div
            className="modal-card"
            style={{ maxWidth: 680 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2>Auto Organize Catalog — Confirmation Preview</h2>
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
              <div
                style={{
                  background: '#fffbeb',
                  border: '1px solid #fde68a',
                  borderRadius: 8,
                  padding: 10,
                  fontSize: 12.5,
                  color: '#92400e',
                }}
              >
                Reorganizing pages will arrange all{' '}
                <strong>{project.products.length}</strong> catalog products by
                Therapeutic Specialty &rarr; Subcategory into{' '}
                <strong>{autoOrganizedPreview.length}</strong> pages with{' '}
                <strong>4 products per full page</strong>, while keeping Undo (Ctrl+Z)
                and Restore Original Import Order available.
              </div>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={groupByFormInAuto}
                  onChange={(e) => setGroupByFormInAuto(e.target.checked)}
                />
                Also group by Dosage Form (Cream / Gel / Ointment / Spray / Solution) within each specialty
              </label>

              <div
                style={{
                  maxHeight: 260,
                  overflowY: 'auto',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  padding: 8,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                {autoOrganizedPreview.map((pg, idx) => (
                  <div
                    key={pg.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '6px 8px',
                      background: '#f8fafc',
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                  >
                    <strong style={{ minWidth: 160 }}>
                      Page {idx + 1}: {pg.name.replace(/^Page \d+ - /, '')}
                    </strong>
                    <span style={{ color: '#334155', flex: 1 }}>
                      {pg.placements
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
                  marginTop: 4,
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
                  <RotateCcw size={13} /> Restore Original Import Order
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
                      const ordered = sortProducts(
                        project.products,
                        'category',
                        project,
                        groupByFormInAuto
                      );
                      applyProductOrderingToBook(ordered, 'Organized Page');
                      setShowAutoOrganizeModal(false);
                    }}
                  >
                    Confirm & Organize Pages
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
