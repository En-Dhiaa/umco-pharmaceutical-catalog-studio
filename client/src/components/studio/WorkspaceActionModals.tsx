import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  EyeOff,
  ImagePlus,
  RotateCcw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { useCatalogStore } from '../../store/catalogStore';
import { normalizeSearchText } from '../../utils/productFiltering';
import { classifyWorkspaceExactForm } from '../../utils/workspaceEngine';

export const WorkspaceActionModals: React.FC = () => {
  const {
    project,
    assets,
    activeWorkspaceId,
    workspaceActionModal,
    setWorkspaceActionModal,
    restoreProductToWorkspace,
    replaceWorkspaceProduct,
    updateWorkspaceCardOverride,
    uploadAssetFile,
  } = useCatalogStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);

  const workspace = useMemo(
    () =>
      (project?.workspaces || []).find((w) => w.id === activeWorkspaceId) || null,
    [project, activeWorkspaceId]
  );

  const excludedProducts = useMemo(() => {
    if (!project || !workspace) return [];
    const excludedSet = new Set(workspace.excludedProductIds || []);
    return project.products.filter((p) => excludedSet.has(p.id));
  }, [project, workspace]);

  const replacementCandidates = useMemo(() => {
    if (!project) return [];
    const q = normalizeSearchText(searchQuery);
    return project.products.filter((p) => {
      if (!q) return true;
      const hay = normalizeSearchText(
        `${p.productName} ${p.productNameArabic} ${p.dosageForm} ${p.therapeuticCategory || ''}`
      );
      return hay.includes(q);
    });
  }, [project, searchQuery]);

  if (!workspaceActionModal || !project || !workspace) return null;

  const closeModal = () => {
    setSearchQuery('');
    setWorkspaceActionModal(null);
  };

  // 1. Excluded Products Recovery Modal
  if (workspaceActionModal.type === 'excluded') {
    return (
      <div className="modal-backdrop" onClick={closeModal}>
        <div
          className="modal-card"
          data-testid="excluded-products-modal"
          style={{ maxWidth: 580, width: '92vw' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="modal-header">
            <div>
              <h2 style={{ margin: 0 }}>
                Excluded Products ({excludedProducts.length})
              </h2>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                Products hidden from &ldquo;{workspace.name}&rdquo; only. Original database
                records remain untouched.
              </p>
            </div>
            <button type="button" className="btn btn-icon" onClick={closeModal}>
              <X size={16} />
            </button>
          </div>
          <div
            className="modal-body"
            style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: '60vh', overflowY: 'auto' }}
          >
            {excludedProducts.length === 0 ? (
              <div
                style={{
                  padding: 24,
                  textAlign: 'center',
                  fontSize: 12.5,
                  color: 'var(--text-muted)',
                }}
              >
                <EyeOff size={20} style={{ marginBottom: 6, opacity: 0.6 }} />
                <div>No products are currently excluded from this Workspace.</div>
              </div>
            ) : (
              excludedProducts.map((prod) => (
                <div
                  key={prod.id}
                  data-testid={`excluded-row-${prod.id}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 6,
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    {prod.productImages[0]?.url && (
                      <img
                        src={prod.productImages[0].url}
                        alt={prod.productName}
                        style={{ width: 28, height: 28, objectFit: 'contain' }}
                      />
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 12.5 }}>
                        {prod.productName}{' '}
                        <span style={{ fontWeight: 500, color: 'var(--text-muted)' }}>
                          ({classifyWorkspaceExactForm(prod)})
                        </span>
                      </div>
                      {prod.productNameArabic && (
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }} dir="rtl">
                          {prod.productNameArabic}
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    data-testid={`restore-excluded-${prod.id}`}
                    onClick={() => restoreProductToWorkspace(workspace.id, prod.id)}
                  >
                    <RotateCcw size={12} /> Restore
                  </button>
                </div>
              ))
            )}
          </div>
          <div className="modal-footer">
            {excludedProducts.length > 0 && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  for (const p of excludedProducts) {
                    restoreProductToWorkspace(workspace.id, p.id);
                  }
                }}
              >
                Restore All
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={closeModal}>
              Done
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Replace Product Modal
  if (workspaceActionModal.type === 'replace') {
    const targetKey = workspaceActionModal.instanceKey || workspaceActionModal.productId || '';
    const currentProd = project.products.find(
      (p) => p.id === (workspaceActionModal.productId || targetKey)
    );

    return (
      <div className="modal-backdrop" onClick={closeModal}>
        <div
          className="modal-card"
          data-testid="replace-product-modal"
          style={{ maxWidth: 560, width: '92vw' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="modal-header">
            <div>
              <h2 style={{ margin: 0 }}>Replace Product in Workspace</h2>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                Replacing <strong>{currentProd?.productName || targetKey}</strong> — original DB
                records remain safe.
              </p>
            </div>
            <button type="button" className="btn btn-icon" onClick={closeModal}>
              <X size={16} />
            </button>
          </div>

          <div
            className="modal-body"
            style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <div style={{ position: 'relative' }}>
              <Search
                size={14}
                style={{ position: 'absolute', left: 9, top: 9, color: '#64748b' }}
              />
              <input
                className="input"
                style={{ paddingLeft: 28 }}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search replacement product by English or Arabic name..."
              />
            </div>

            <div
              style={{
                maxHeight: 340,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
              }}
            >
              {replacementCandidates.map((cand) => (
                <button
                  key={cand.id}
                  type="button"
                  data-testid={`replace-with-${cand.id}`}
                  className="btn"
                  style={{
                    justifyContent: 'space-between',
                    padding: '7px 10px',
                    height: 'auto',
                  }}
                  onClick={() => {
                    replaceWorkspaceProduct(workspace.id, targetKey, cand.id);
                    closeModal();
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {cand.productImages[0]?.url && (
                      <img
                        src={cand.productImages[0].url}
                        alt={cand.productName}
                        style={{ width: 24, height: 24, objectFit: 'contain' }}
                      />
                    )}
                    <span style={{ fontWeight: 700 }}>{cand.productName}</span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {cand.dosageForm}
                    </span>
                  </span>
                  <ArrowLeftRight size={13} />
                </button>
              ))}
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn" onClick={closeModal}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. Change Image (Workspace Only) Modal
  const targetKey = workspaceActionModal.instanceKey || workspaceActionModal.productId || '';
  const targetProd = project.products.find(
    (p) => p.id === (workspaceActionModal.productId || targetKey)
  );
  const currentOvUrl = workspace.cardOverrides?.[targetKey]?.overrideImageUrl || '';

  return (
    <div className="modal-backdrop" onClick={closeModal}>
      <div
        className="modal-card"
        data-testid="workspace-change-image-modal"
        style={{ maxWidth: 560, width: '92vw' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 style={{ margin: 0 }}>
              Change Product Image — {targetProd?.productName || 'Card'}
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
              Applies only to this card in &ldquo;{workspace.name}&rdquo;. Original database
              image is preserved.
            </p>
          </div>
          <button type="button" className="btn btn-icon" onClick={closeModal}>
            <X size={16} />
          </button>
        </div>

        <div
          className="modal-body"
          style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
              <Upload size={14} />
              {uploadingImg ? 'Uploading...' : 'Upload New Image'}
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                hidden
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setUploadingImg(true);
                  try {
                    const asset = await uploadAssetFile(
                      file,
                      'product',
                      `WS ${targetProd?.productName || ''} - ${file.name}`
                    );
                    updateWorkspaceCardOverride(workspace.id, targetKey, {
                      overrideImageUrl: asset.url,
                    });
                    closeModal();
                  } finally {
                    setUploadingImg(false);
                    e.target.value = '';
                  }
                }}
              />
            </label>
            {currentOvUrl && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  updateWorkspaceCardOverride(workspace.id, targetKey, {
                    overrideImageUrl: '',
                  });
                  closeModal();
                }}
              >
                <RotateCcw size={13} /> Revert to Original DB Image
              </button>
            )}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: 8,
              maxHeight: 280,
              overflowY: 'auto',
            }}
          >
            {assets.map((asset) => (
              <button
                key={asset.id}
                type="button"
                className="btn"
                style={{
                  flexDirection: 'column',
                  height: 'auto',
                  padding: 6,
                  borderColor:
                    currentOvUrl === asset.url ? 'var(--umco-red)' : undefined,
                }}
                onClick={() => {
                  updateWorkspaceCardOverride(workspace.id, targetKey, {
                    overrideImageUrl: asset.url,
                  });
                  closeModal();
                }}
              >
                <img
                  src={asset.url}
                  alt={asset.name}
                  style={{ width: '100%', height: 56, objectFit: 'contain' }}
                />
                <span
                  style={{
                    fontSize: 10,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    width: '100%',
                  }}
                >
                  {asset.name}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn" onClick={closeModal}>
            <ImagePlus size={13} /> Close
          </button>
        </div>
      </div>
    </div>
  );
};
