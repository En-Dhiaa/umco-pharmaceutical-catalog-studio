import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FileSearch,
  FolderUp,
  Layers,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { api } from '../../api/client';
import { useCatalogStore } from '../../store/catalogStore';
import type { Product } from '@shared/types';

interface BulkImportModalProps {
  open: boolean;
  onClose: () => void;
}

type ReviewFilter =
  | 'all'
  | 'ready'
  | 'missing_image'
  | 'missing_details'
  | 'needs_classification'
  | 'pending_alternatives'
  | 'unmatched_images';

export const BulkImportModal: React.FC<BulkImportModalProps> = ({
  open,
  onClose,
}) => {
  const { project, loadProject, refreshLists } = useCatalogStore();

  const [imagesDir, setImagesDir] = useState('');
  const [docxPath, setDocxPath] = useState('');
  const [docxPassword, setDocxPassword] = useState('A1A');
  const [scanning, setScanning] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [scanResult, setScanResult] = useState<Awaited<
    ReturnType<typeof api.scanImportSources>
  > | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [overwriteExisting, setOverwriteExisting] = useState(false);

  const products: Product[] = project?.products || [];

  const stats = useMemo(() => {
    const matchedImages = products.filter(
      (p) => p.productImages.length > 0 && p.imageMatch?.status !== 'missing'
    ).length;
    const missingImages = products.filter(
      (p) => p.productImages.length === 0 || p.imageMatch?.status === 'missing'
    ).length;
    const missingDetails = products.filter(
      (p) =>
        p.activeIngredients.length === 0 ||
        !p.dosageForm.trim() ||
        p.importStatus === 'missing_details'
    ).length;
    const needsClassification = products.filter(
      (p) =>
        !p.therapeuticCategory ||
        p.therapeuticCategory === 'Needs Classification Review' ||
        p.classificationStatus === 'needs_review'
    ).length;
    const totalAlts = products.reduce(
      (sum, p) => sum + p.alternatives.filter((a) => a.status !== 'rejected').length,
      0
    );
    const pendingAlts = products.reduce(
      (sum, p) =>
        sum +
        p.alternatives.filter((a) => (a.status || 'pending_review') === 'pending_review')
          .length,
      0
    );
    const categories = Array.from(
      new Set(products.map((p) => p.therapeuticCategory || 'Needs Classification Review'))
    );
    return {
      totalProducts: products.length,
      totalImages: scanResult?.scan.images.length ?? matchedImages,
      matchedImages,
      unmatchedImages: scanResult?.unmatchedImages.length ?? 0,
      missingImages,
      missingDetails,
      needsClassification,
      totalAlts,
      pendingAlts,
      categories,
      pagesCount: project?.pages.length ?? 0,
    };
  }, [products, scanResult, project?.pages.length]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (categoryFilter !== 'all') {
        const cat = p.therapeuticCategory || 'Needs Classification Review';
        if (cat !== categoryFilter) return false;
      }
      if (filter === 'ready') {
        if (p.productImages.length === 0 || p.activeIngredients.length === 0) return false;
      } else if (filter === 'missing_image') {
        if (p.productImages.length > 0 && p.imageMatch?.status !== 'missing') return false;
      } else if (filter === 'missing_details') {
        if (p.activeIngredients.length > 0 && p.dosageForm.trim()) return false;
      } else if (filter === 'needs_classification') {
        if (
          p.therapeuticCategory &&
          p.therapeuticCategory !== 'Needs Classification Review' &&
          p.classificationStatus !== 'needs_review'
        ) {
          return false;
        }
      } else if (filter === 'pending_alternatives') {
        if (!p.alternatives.some((a) => (a.status || 'pending_review') === 'pending_review')) {
          return false;
        }
      }

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          p.productName.toLowerCase().includes(q) ||
          p.dosageForm.toLowerCase().includes(q) ||
          (p.therapeuticCategory || '').toLowerCase().includes(q) ||
          p.activeIngredients.some((i) => i.name.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [products, filter, categoryFilter, searchQuery]);

  if (!open || !project) return null;

  const handleScan = async () => {
    setScanning(true);
    setErrorMsg(null);
    try {
      const res = await api.scanImportSources({
        imagesDir: imagesDir.trim() || undefined,
        docxPath: docxPath.trim() || undefined,
        docxPassword: docxPassword.trim() || 'A1A',
        projectId: project.id,
      });
      setScanResult(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Scan failed');
    } finally {
      setScanning(false);
    }
  };

  const handleReorganizeFourPerPage = async () => {
    setCommitting(true);
    setErrorMsg(null);
    try {
      const res = await api.commitBulkImport({
        targetProjectId: project.id,
        overwriteExisting: true,
        perPage: 4,
        products: project.products,
      });
      await refreshLists();
      await loadProject(res.project.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Reorganization failed');
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 980 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FolderUp size={18} color="#d9242b" />
            <h2>Bulk Product Import & Review Dashboard</h2>
          </div>
          <button className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div
          className="modal-body"
          style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          {/* Step 1-3: Source Scanner */}
          <div className="prop-section">
            <div className="prop-section-title">
              <span>Source Folders & Word Extraction</span>
              <button
                className="btn btn-primary btn-sm"
                disabled={scanning}
                onClick={() => void handleScan()}
              >
                {scanning ? (
                  <>
                    <Loader2 size={12} /> Scanning Sources...
                  </>
                ) : (
                  <>
                    <FileSearch size={12} /> Scan Workspace Sources
                  </>
                )}
              </button>
            </div>

            <div className="field-grid-3">
              <div className="field-row">
                <label className="field-label">Transparent Images Folder (Optional override)</label>
                <input
                  className="input"
                  placeholder="Default: workspace/الصور المفرغة"
                  value={imagesDir}
                  onChange={(e) => setImagesDir(e.target.value)}
                />
              </div>
              <div className="field-row">
                <label className="field-label">Word Document Path (Optional override)</label>
                <input
                  className="input"
                  placeholder="Default: قائمة الاصناف ... 2026.docx"
                  value={docxPath}
                  onChange={(e) => setDocxPath(e.target.value)}
                />
              </div>
              <div className="field-row">
                <label className="field-label">DOCX Password</label>
                <input
                  className="input"
                  type="password"
                  value={docxPassword}
                  onChange={(e) => setDocxPassword(e.target.value)}
                />
              </div>
            </div>

            {scanResult && (
              <div
                style={{
                  marginTop: 6,
                  padding: 10,
                  borderRadius: 6,
                  background:
                    scanResult.scan.docx.status === 'extracted'
                      ? '#ecfdf5'
                      : '#fffbeb',
                  border: `1px solid ${
                    scanResult.scan.docx.status === 'extracted'
                      ? '#a7f3d0'
                      : '#fcd34d'
                  }`,
                  fontSize: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div>
                  <strong>Word Document:</strong> {scanResult.scan.docx.message}
                </div>
                <div>
                  <strong>Scanned Images:</strong> {scanResult.scan.images.length}{' '}
                  files in <code>{scanResult.scan.imagesDir}</code> |{' '}
                  <strong>Unmatched vs current catalog:</strong>{' '}
                  {scanResult.unmatchedImages.length}
                </div>
              </div>
            )}
          </div>

          {/* Summary KPI Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
              gap: 8,
            }}
          >
            {[
              ['Total Products', stats.totalProducts, '#0f172a'],
              ['Matched Images', stats.matchedImages, '#047857'],
              ['Missing Images', stats.missingImages, '#b45309'],
              ['Therapeutic Categories', stats.categories.length, '#1d4ed8'],
              ['Researched Alternatives', stats.totalAlts, '#0f172a'],
              ['Pending Approval', stats.pendingAlts, '#b45309'],
              ['Catalog Pages (4/pg)', stats.pagesCount, '#d9242b'],
              ['Needs Classification', stats.needsClassification, '#991b1b'],
            ].map(([label, val, color]) => (
              <div
                key={String(label)}
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  padding: '8px 10px',
                  background: '#f8fafc',
                }}
              >
                <div style={{ fontSize: 10.5, color: '#64748b', fontWeight: 600 }}>
                  {label}
                </div>
                <div
                  style={{
                    fontSize: 18,
                    fontWeight: 800,
                    color: String(color),
                    marginTop: 2,
                  }}
                >
                  {val}
                </div>
              </div>
            ))}
          </div>

          {/* Filters */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {(
              [
                ['all', 'All Products'],
                ['ready', 'Ready for Import'],
                ['missing_image', 'Missing Image'],
                ['missing_details', 'Missing Details'],
                ['needs_classification', 'Needs Classification'],
                ['pending_alternatives', 'Pending Alternatives'],
                ['unmatched_images', `Unmatched Images (${stats.unmatchedImages})`],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                className={`btn btn-sm ${filter === k ? 'btn-active' : ''}`}
                onClick={() => setFilter(k)}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
              <Search
                size={13}
                style={{ position: 'absolute', left: 8, top: 9, color: '#94a3b8' }}
              />
              <input
                className="input"
                style={{ paddingLeft: 26 }}
                placeholder="Filter by product, ingredient, category..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <select
              className="select"
              style={{ width: 220 }}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="all">All Categories</option>
              {stats.categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {filter === 'unmatched_images' ? (
            <div className="prop-section">
              <div className="prop-section-title">Unmatched Source Images</div>
              {!scanResult ? (
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  Click "Scan Workspace Sources" above to inspect unmatched files.
                </div>
              ) : scanResult.unmatchedImages.length === 0 ? (
                <div style={{ fontSize: 12, color: '#047857' }}>
                  All scanned images match products in the active catalog.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {scanResult.unmatchedImages.map((img) => (
                    <div
                      key={img.fileName}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: 12,
                        padding: '6px 8px',
                        border: '1px solid #e2e8f0',
                        borderRadius: 6,
                      }}
                    >
                      <span>{img.fileName}</span>
                      <span style={{ color: '#64748b' }}>
                        {img.width}×{img.height} {img.hasAlpha ? 'RGBA' : 'RGB'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div
              style={{
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                overflow: 'auto',
                maxHeight: 320,
              }}
            >
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: 12,
                }}
              >
                <thead style={{ background: '#f8fafc', position: 'sticky', top: 0 }}>
                  <tr>
                    <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #e2e8f0' }}>
                      Product
                    </th>
                    <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #e2e8f0' }}>
                      Category / Subcategory
                    </th>
                    <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #e2e8f0' }}>
                      Ingredients
                    </th>
                    <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #e2e8f0' }}>
                      Image
                    </th>
                    <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #e2e8f0' }}>
                      Alternatives
                    </th>
                    <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #e2e8f0' }}>
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((p) => {
                    const hasImg =
                      p.productImages.length > 0 &&
                      p.imageMatch?.status !== 'missing';
                    return (
                      <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '7px 8px', fontWeight: 700 }}>
                          {p.productName}
                          <div style={{ fontSize: 10.5, fontWeight: 500, color: '#64748b' }}>
                            {p.dosageForm}
                          </div>
                        </td>
                        <td style={{ padding: '7px 8px' }}>
                          <div>{p.therapeuticCategory || 'Needs Review'}</div>
                          <div style={{ fontSize: 10.5, color: '#64748b' }}>
                            {p.subcategory}
                          </div>
                        </td>
                        <td style={{ padding: '7px 8px' }}>
                          {p.activeIngredients
                            .map((i) => `${i.name} ${i.amount}${i.unit}`)
                            .join(', ') || '—'}
                        </td>
                        <td style={{ padding: '7px 8px' }}>
                          {hasImg ? (
                            <span style={{ color: '#047857', fontWeight: 600 }}>
                              {p.imageMatch?.fileName || 'Matched'}
                            </span>
                          ) : (
                            <span style={{ color: '#b45309', fontWeight: 600 }}>
                              Missing
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '7px 8px' }}>
                          {p.alternatives.filter((a) => a.status !== 'rejected').length}
                        </td>
                        <td style={{ padding: '7px 8px' }}>
                          {hasImg && p.activeIngredients.length > 0 ? (
                            <span style={{ color: '#047857', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <CheckCircle2 size={12} /> Ready
                            </span>
                          ) : (
                            <span style={{ color: '#b45309', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <AlertTriangle size={12} /> Review
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {errorMsg && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#991b1b',
                padding: 8,
                borderRadius: 6,
                fontSize: 12,
              }}
            >
              {errorMsg}
            </div>
          )}
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <input
              type="checkbox"
              checked={overwriteExisting}
              onChange={(e) => setOverwriteExisting(e.target.checked)}
            />
            Confirm re-organizing all pages by therapeutic category (4 products per page)
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" onClick={onClose}>
              Close
            </button>
            <button
              className="btn btn-primary"
              disabled={committing || !overwriteExisting}
              onClick={() => void handleReorganizeFourPerPage()}
            >
              <Layers size={13} />{' '}
              {committing ? 'Organizing...' : 'Organize Catalog (4 / Page)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
