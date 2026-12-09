import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { StudioPage } from './pages/StudioPage';
import { BookPreviewPage } from './pages/BookPreviewPage';
import { PrintRenderPage } from './pages/PrintRenderPage';
import { PrintWorkspacePage } from './pages/PrintWorkspacePage';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<StudioPage />} />
        <Route path="/studio/:projectId?" element={<StudioPage />} />
        <Route path="/preview/:projectId" element={<BookPreviewPage />} />
        <Route path="/print/:projectId" element={<PrintRenderPage />} />
        <Route
          path="/print-workspace/:projectId/:workspaceId"
          element={<PrintWorkspacePage />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
};
