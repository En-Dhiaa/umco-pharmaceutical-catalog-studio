import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  FileUp,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  PdfAlternativesImportMeta,
  PdfImportComparisonRow,
  PdfMatchStatus,
  UnmatchedPdfAlternative,
} from '@shared/types';
import { api } from '../../api/client';
import { useCatalogStore } from '../../store/catalogStore';

interface PdfAlternativesModalProps {
  open: boolean;
  onClose: () => void;
}

const STATUS_BADGE: Record<
  PdfMatchStatus,
  { label: string; bg: string; color: string }
> = {
  matched: { label: 'Matched', bg: '#dcfce7', color: '#166534' },
  new_alternative: { label: 'New Alternative', bg: '#dbeafe', color: '#1d4ed8' },
  duplicate: { label: 'Duplicate', bg: '#e2e8f0', color: '#475569' },
  needs_review: { label: 'Needs Review', bg: '#fef3c7', color: '#92400e' },
  unmatched: { label: 'Unmatched', bg: '#fee2e2', color: '#991b1b' },
};

export const PdfAlternativesModal: React.FC<PdfAlternativesModalProps> = ({
  open,
  onClose,
}) => {
  const { project, applyPdfAlternativesResult, assignUnmatchedPdfAlternative } =
    useCatalogStore();

  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [exclusivePdfMode, setExclusivePdfMode] = useState(true);
  const [manualOverrides, setManualOverrides] = useState<
    Record<string, string | null>
  >({});
  const [statusFilter, setStatusFilter] = useState<'all' | PdfMatchStatus>('all');
  const [activeTab, setActiveTab] = useState<'comparison' | 'unmatched'>(
    'comparison'
  );

  const [uploadedPdfBase64, setUploadedPdfBase64] = useState<string | undefined>();
  const [uploadedPdfName, setUploadedPdfName] = useState<string | undefined>();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [previewData, setPreviewData] = useState<{
    sourcePdfFile: string;
    importDate: string;
    summary: PdfAlternativesImportMeta;
    comparisonRows: PdfImportComparisonRow[];
    unmatchedPdfAlternatives: UnmatchedPdfAlternative[];
  } | null>(null);

  const runPreview = async (
    overrides = manualOverrides,
    base64 = uploadedPdfBase64,
    fileName = uploadedPdfName,
    exclusive = exclusivePdfMode
  ) => {
    if (!project) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.previewPdfAlternatives({
        projectId: project.id,
        pdfBase64: base64,
        pdfFileName: fileName,
        manualOverrides: overrides,
        exclusivePdfMode: exclusive,
      });
      setPreviewData({
        sourcePdfFile: res.sourcePdfFile,
        importDate: res.importDate,
        summary: res.summary,
        comparisonRows: res.comparisonRows,
        unmatchedPdfAlternatives: res.unmatchedPdfAlternatives,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to preview PDF alternatives'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && project) {
      setSuccessMsg(null);
      void runPreview();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, project?.id]);

  const filteredRows = useMemo(() => {
    if (!previewData) return [];
    if (statusFilter === 'all') return previewData.comparisonRows;
    return previewData.comparisonRows.filter(
      (r) => r.matchStatus === statusFilter
    );
  }, [previewData, statusFilter]);

  if (!open || !project) return null;

  const handleFilePick = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      setUploadedPdfBase64(base64);
      setUploadedPdfName(file.name);
      void runPreview(manualOverrides, base64, file.name, exclusivePdfMode);
    };
    reader.readAsDataURL(file);
  };

  const handleApplyToCatalog = async () => {
    setApplying(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await api.applyPdfAlternatives({
        projectId: project.id,
        pdfBase64: uploadedPdfBase64,
        pdfFileName: uploadedPdfName,
        manualOverrides,
        exclusivePdfMode,
      });
      applyPdfAlternativesResult(res.project);
      setPreviewData({
        sourcePdfFile: res.preview.sourcePdfFile,
        importDate: res.preview.importDate,
        summary: res.preview.summary,
        comparisonRows: res.preview.comparisonRows,
        unmatchedPdfAlternatives: res.preview.unmatchedPdfAlternatives,
      });
      setSuccessMsg(
        `Applied ${res.preview.summary.newAlternativeEntries} PDF alternatives across ${res.preview.summary.matchedRows} catalog products (${res.preview.summary.duplicateEntries} duplicates prevented, ${res.preview.summary.unmatchedCount} held in Unmatched Alternatives).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to apply PDF alternatives'
      );
    } finally {
      setApplying(false);
    }
  };

  const savedUnmatched = project.unmatchedPdfAlternatives || [];
  const displayedUnmatched =
    previewData?.unmatchedPdfAlternatives || savedUnmatched;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 1080, width: '96vw', maxHeight: '92vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileSpreadsheet size={18} color="#d9242b" />
            <h2 style={{ margin: 0 }}>
              Official PDF Alternatives Importer & Review
            </h2>
          </div>
          <button type="button" className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div
          className="modal-body"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            overflowY: 'auto',
          }}
        >
          {/* Top Source & Controls Bar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              padding: 10,
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 8,
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700 }}>
                <ShieldCheck size={15} color="#15803d" />
                <span>
                  Exclusive Source:{' '}
                  {previewData?.sourcePdfFile ||
                    uploadedPdfName ||
                    project.pdfAlternativesMeta?.sourcePdfFile ||
                    'ترميز يمكو للصناعات الطبية 2026 للطباعة.pdf'}
                </span>
              </div>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 11.5,
                  color: '#475569',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={exclusivePdfMode}
                  onChange={(e) => {
                    setExclusivePdfMode(e.target.checked);
                    void runPreview(
                      manualOverrides,
                      uploadedPdfBase64,
                      uploadedPdfName,
                      e.target.checked
                    );
                  }}
                />
                Replace previous alternatives exclusively with PDF entries (never invent external brands)
              </label>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                style={{ display: 'none' }}
                onChange={(e) => handleFilePick(e.target.files?.[0])}
              />
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <FileUp size={13} /> Upload Another PDF
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={loading}
                onClick={() => void runPreview()}
              >
                {loading ? (
                  <Loader2 size={13} className="spin" />
                ) : (
                  <RefreshCw size={13} />
                )}{' '}
                Re-Evaluate Preview
              </button>
              <button
                type="button"
                data-testid="apply-pdf-alternatives-btn"
                className="btn btn-primary"
                disabled={applying || loading || !previewData}
                onClick={() => void handleApplyToCatalog()}
              >
                {applying ? (
                  <Loader2 size={14} className="spin" />
                ) : (
                  <CheckCircle2 size={14} />
                )}{' '}
                Apply PDF Alternatives to Catalog
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#991b1b',
                padding: 10,
                borderRadius: 6,
                fontSize: 12.5,
              }}
            >
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div
              style={{
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                color: '#166534',
                padding: 10,
                borderRadius: 6,
                fontSize: 12.5,
                fontWeight: 600,
              }}
            >
              {successMsg}
            </div>
          )}

          {/* KPI Summary Strip */}
          {previewData && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
                gap: 8,
              }}
            >
              {[
                ['PDF Rows Extracted', previewData.summary.totalPdfRows, '#0f172a'],
                ['Matched Rows', previewData.summary.matchedRows, '#166534'],
                [
                  'New Alternatives',
                  previewData.summary.newAlternativeEntries,
                  '#1d4ed8',
                ],
                [
                  'Duplicates Prevented',
                  previewData.summary.duplicateEntries,
                  '#475569',
                ],
                ['Needs Review', previewData.summary.needsReviewCount, '#92400e'],
                ['Unmatched PDF Rows', previewData.summary.unmatchedCount, '#991b1b'],
              ].map(([label, val, color]) => (
                <div
                  key={String(label)}
                  style={{
                    background: '#fff',
                    border: '1px solid #e2e8f0',
                    borderRadius: 8,
                    padding: '8px 10px',
                  }}
                >
                  <div style={{ fontSize: 11, color: '#64748b' }}>{label}</div>
                  <div
                    style={{
                      fontSize: 19,
                      fontWeight: 800,
                      color: String(color),
                    }}
                  >
                    {val}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* View Tabs + Status Filter Pills */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={`btn btn-sm ${activeTab === 'comparison' ? 'btn-active' : ''}`}
                onClick={() => setActiveTab('comparison')}
              >
                PDF Import Review ({previewData?.comparisonRows.length || 0})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${activeTab === 'unmatched' ? 'btn-active' : ''}`}
                onClick={() => setActiveTab('unmatched')}
              >
                Unmatched Alternatives ({displayedUnmatched.length})
              </button>
            </div>

            {activeTab === 'comparison' && (
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {(
                  [
                    ['all', 'All'],
                    ['matched', 'Matched'],
                    ['new_alternative', 'New Alternative'],
                    ['duplicate', 'Duplicate'],
                    ['needs_review', 'Needs Review'],
                    ['unmatched', 'Unmatched'],
                  ] as const
                ).map(([st, lbl]) => (
                  <button
                    key={st}
                    type="button"
                    className={`btn btn-sm ${statusFilter === st ? 'btn-active' : ''}`}
                    style={{ height: 24, fontSize: 11 }}
                    onClick={() => setStatusFilter(st)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Comparison Table */}
          {activeTab === 'comparison' && (
            <div
              style={{
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                overflow: 'auto',
                maxHeight: 430,
              }}
            >
              <table className="review-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Original Product (Catalog)</th>
                    <th>PDF Row &amp; Trade Name</th>
                    <th>PDF Alternative Names</th>
                    <th>Match Status</th>
                    <th>Action / Manual Relationship</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((row) => {
                    const badge = STATUS_BADGE[row.matchStatus];
                    const selectedOverride =
                      manualOverrides[row.id] !== undefined
                        ? manualOverrides[row.id] || '__unmatched__'
                        : row.originalProductId || '__unmatched__';

                    return (
                      <tr key={row.id}>
                        <td style={{ whiteSpace: 'nowrap', fontWeight: 700 }}>
                          {row.pdfRowNumber ?? '—'}
                        </td>
                        <td>
                          {row.originalProductId ? (
                            <div>
                              <div style={{ fontWeight: 700 }}>
                                {row.originalProductName}
                              </div>
                              <div style={{ fontSize: 11, color: '#64748b' }}>
                                {row.originalProductDosageForm}
                              </div>
                            </div>
                          ) : (
                            <span style={{ color: '#991b1b', fontSize: 11.5 }}>
                              Not in UMCO 48 Catalog
                            </span>
                          )}
                        </td>
                        <td dir="rtl">
                          <div style={{ fontWeight: 700 }}>
                            {row.extractedProductName}
                          </div>
                          <div style={{ fontSize: 11, color: '#64748b' }}>
                            {row.dosageForm} {row.packSize} • p.{row.pdfPageNumber}
                          </div>
                        </td>
                        <td dir="rtl">
                          <div style={{ fontWeight: 600 }}>
                            {row.alternativeNames.join(' ، ')}
                          </div>
                          {row.duplicateAlternativeNames.length > 0 && (
                            <div style={{ fontSize: 10.5, color: '#64748b' }}>
                              Duplicates skipped:{' '}
                              {row.duplicateAlternativeNames.join(' ، ')}
                            </div>
                          )}
                          {row.reason && (
                            <div
                              dir="ltr"
                              style={{
                                fontSize: 10.5,
                                color: '#92400e',
                                marginTop: 2,
                                display: 'flex',
                                alignItems: 'center',
                                gap: 4,
                              }}
                            >
                              <AlertTriangle size={11} />
                              <span>{row.reason}</span>
                            </div>
                          )}
                        </td>
                        <td>
                          <span
                            style={{
                              background: badge.bg,
                              color: badge.color,
                              padding: '2px 7px',
                              borderRadius: 999,
                              fontSize: 11,
                              fontWeight: 700,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <span style={{ fontSize: 11, color: '#334155' }}>
                              {row.action}
                            </span>
                            <select
                              className="select"
                              style={{ fontSize: 11, height: 25, padding: '1px 6px' }}
                              value={selectedOverride}
                              onChange={(e) => {
                                const val = e.target.value;
                                const next = {
                                  ...manualOverrides,
                                  [row.id]: val === '__unmatched__' ? null : val,
                                };
                                setManualOverrides(next);
                                void runPreview(next);
                              }}
                            >
                              <option value="__unmatched__">
                                Keep Unmatched (PDF-only section)
                              </option>
                              {project.products.map((prod) => (
                                <option key={prod.id} value={prod.id}>
                                  {prod.productName} ({prod.dosageForm})
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Unmatched Alternatives Section */}
          {activeTab === 'unmatched' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: 6,
                  padding: 8,
                  fontSize: 12,
                  color: '#334155',
                }}
              >
                PDF products that do not match an Original UMCO Catalog Product are
                stored cleanly here and are never automatically turned into original
                catalog entries. Assign any item below manually if needed.
              </div>
              <div
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  overflow: 'auto',
                  maxHeight: 400,
                }}
              >
                <table className="review-table">
                  <thead>
                    <tr>
                      <th>PDF #</th>
                      <th>PDF Product Name</th>
                      <th>PDF Alternatives</th>
                      <th>Form / Size</th>
                      <th>Reason / Status</th>
                      <th>Assign to Catalog Product</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedUnmatched.map((item) => (
                      <tr key={item.id}>
                        <td>{item.pdfRowNumber ?? '—'}</td>
                        <td dir="rtl" style={{ fontWeight: 700 }}>
                          {item.extractedProductName}
                        </td>
                        <td dir="rtl">{item.alternativeNames.join(' ، ')}</td>
                        <td>
                          {item.dosageForm} {item.packSize}
                        </td>
                        <td style={{ fontSize: 11.5, color: '#64748b' }}>
                          {item.reason}
                        </td>
                        <td>
                          <select
                            className="select"
                            style={{ fontSize: 11, height: 26, padding: '1px 6px' }}
                            value={item.assignedProductId || '__none__'}
                            onChange={(e) => {
                              const pid =
                                e.target.value === '__none__'
                                  ? null
                                  : e.target.value;
                              assignUnmatchedPdfAlternative(item.id, pid);
                              const rowKey = `pdf-row-${item.pdfRowNumber ?? ''}`;
                              const next = { ...manualOverrides, [rowKey]: pid };
                              setManualOverrides(next);
                            }}
                          >
                            <option value="__none__">— Keep in Unmatched —</option>
                            {project.products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.productName} ({p.dosageForm})
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
