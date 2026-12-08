import React, { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Search, X } from 'lucide-react';
import { api } from '../../api/client';
import { useCatalogStore } from '../../store/catalogStore';

interface ResearchReportModalProps {
  open: boolean;
  onClose: () => void;
}

export const ResearchReportModal: React.FC<ResearchReportModalProps> = ({
  open,
  onClose,
}) => {
  const { project } = useCatalogStore();
  const [rows, setRows] = useState<
    Awaited<ReturnType<typeof api.getResearchReport>>['rows']
  >([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open || !project) return;
    setLoading(true);
    api
      .getResearchReport(project.id)
      .then((res) => setRows(res.rows))
      .finally(() => setLoading(false));
  }, [open, project]);

  if (!open || !project) return null;

  const filtered = rows.filter((r) => {
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return (
      r.productName.toLowerCase().includes(q) ||
      r.therapeuticCategory.toLowerCase().includes(q) ||
      r.activeIngredients.toLowerCase().includes(q) ||
      r.alternatives.toLowerCase().includes(q)
    );
  });

  const downloadJson = () => {
    const blob = new Blob([JSON.stringify({ projectName: project.name, rows }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name}-research-report.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 1050 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileSpreadsheet size={18} color="#d9242b" />
            <h2>Internal Pharmaceutical Research & Traceability Report</h2>
          </div>
          <button className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search
                size={13}
                style={{ position: 'absolute', left: 8, top: 9, color: '#94a3b8' }}
              />
              <input
                className="input"
                style={{ paddingLeft: 26 }}
                placeholder="Search products, ingredients, alternatives, categories..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <a
              className="btn btn-primary btn-sm"
              href={`/api/import/report/${encodeURIComponent(project.id)}?format=csv`}
              style={{ textDecoration: 'none' }}
            >
              <Download size={12} /> Export CSV
            </a>
            <button className="btn btn-sm" onClick={downloadJson}>
              <Download size={12} /> Export JSON
            </button>
          </div>

          {loading ? (
            <div style={{ padding: 24, textAlign: 'center' }}>Loading report...</div>
          ) : (
            <div
              style={{
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                overflow: 'auto',
                maxHeight: '58vh',
              }}
            >
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: 11.5,
                }}
              >
                <thead style={{ background: '#f8fafc', position: 'sticky', top: 0 }}>
                  <tr>
                    <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #e2e8f0' }}>Page / #</th>
                    <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #e2e8f0' }}>Product</th>
                    <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #e2e8f0' }}>Category</th>
                    <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #e2e8f0' }}>Ingredients</th>
                    <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #e2e8f0' }}>Image</th>
                    <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #e2e8f0' }}>Alternatives</th>
                    <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #e2e8f0' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.productId} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '6px 8px', whiteSpace: 'nowrap', fontWeight: 700 }}>
                        P.{r.pageNumber} #{r.rowOrder}
                      </td>
                      <td style={{ padding: '6px 8px', fontWeight: 700 }}>
                        {r.productName}
                        <div style={{ fontSize: 10, color: '#64748b', fontWeight: 500 }}>
                          {r.dosageForm}
                        </div>
                      </td>
                      <td style={{ padding: '6px 8px' }}>
                        <div>{r.therapeuticCategory}</div>
                        <div style={{ fontSize: 10, color: '#64748b' }}>{r.subcategory}</div>
                      </td>
                      <td style={{ padding: '6px 8px' }}>{r.activeIngredients || '—'}</td>
                      <td style={{ padding: '6px 8px' }}>
                        {r.matchedImage} ({r.imageStatus})
                      </td>
                      <td style={{ padding: '6px 8px' }}>{r.alternatives || 'None'}</td>
                      <td style={{ padding: '6px 8px', whiteSpace: 'nowrap' }}>
                        {r.researchStatus}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
