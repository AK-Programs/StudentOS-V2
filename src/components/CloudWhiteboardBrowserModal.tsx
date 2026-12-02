/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * StudentOS Whiteboard File Browser
 * Separates On This Device (durable IndexedDB local auto-saved drafts, scoped per user/school)
 * from Cloud Files (server/Supabase synced whiteboards), supporting Open, Rename, Sync to Cloud, and Delete.
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Cloud,
  FileText,
  Clock,
  Trash2,
  FolderOpen,
  RefreshCw,
  Search,
  AlertCircle,
  HardDrive,
  UploadCloud,
  Pencil,
  Check
} from 'lucide-react';
import {
  CloudWhiteboardSummary,
  listCloudWhiteboards,
  loadCloudWhiteboard,
  deleteCloudWhiteboard,
  saveWhiteboardToCloud,
  Slide
} from '../lib/whiteboardFileManager';
import {
  LocalWhiteboardRecord,
  listLocalWhiteboards,
  renameLocalWhiteboard,
  deleteLocalWhiteboard
} from '../lib/whiteboardLocalStore';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSelectDocument: (slides: Slide[], title: string, meta?: { id: string; updatedAt?: string; revision?: number }) => void;
  onSelectLocalDocument?: (record: LocalWhiteboardRecord) => void;
  onPromotedLocalToCloud?: (localId: string, cloudDoc: { id: string; fileName: string; updatedAt?: string; revision?: number; slides: Slide[] }) => void;
  currentUser?: {
    id?: string;
    name?: string;
    role?: string;
    school_id?: string;
  };
}

export const CloudWhiteboardBrowserModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onSelectDocument,
  onSelectLocalDocument,
  onPromotedLocalToCloud,
  currentUser
}) => {
  const [localDocs, setLocalDocs] = useState<LocalWhiteboardRecord[]>([]);
  const [documents, setDocuments] = useState<CloudWhiteboardSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [syncingLocalId, setSyncingLocalId] = useState<string | null>(null);
  const [editingLocalId, setEditingLocalId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchDocs = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [localList, cloudList] = await Promise.all([
        listLocalWhiteboards(currentUser).catch(() => []),
        listCloudWhiteboards(currentUser).catch((err: any) => {
          setErrorMsg(err?.message || 'Could not load cloud documents.');
          return [];
        })
      ]);
      setLocalDocs(localList);
      setDocuments(cloudList);
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not load whiteboard documents.');
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    if (isOpen) {
      setConfirmDeleteId(null);
      setEditingLocalId(null);
      void fetchDocs();
    }
  }, [isOpen, fetchDocs]);

  if (!isOpen) return null;

  const q = search.trim().toLowerCase();
  const filteredLocal = localDocs.filter(d =>
    !q || d.title.toLowerCase().includes(q)
  );
  const filteredCloud = documents.filter(d =>
    !q || d.fileName.toLowerCase().includes(q) || d.userName.toLowerCase().includes(q)
  );

  const handleOpenCloudDoc = async (doc: CloudWhiteboardSummary) => {
    setOpeningId(doc.id);
    setErrorMsg(null);
    try {
      const res = await loadCloudWhiteboard(doc.id);
      if (res.success && res.document?.slides) {
        onSelectDocument(res.document.slides, res.document.fileName, {
          id: res.document.id || doc.id,
          updatedAt: res.document.updatedAt || doc.updatedAt,
          revision: res.document.revision
        });
        onClose();
      } else {
        setErrorMsg(res.error || 'Failed to open this whiteboard document.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error loading document from cloud.');
    } finally {
      setOpeningId(null);
    }
  };

  const handleOpenLocalDoc = (rec: LocalWhiteboardRecord) => {
    if (editingLocalId === rec.id) return;
    if (onSelectLocalDocument) {
      onSelectLocalDocument(rec);
    } else {
      onSelectDocument(rec.slides, rec.title);
    }
    onClose();
  };

  const handleDeleteCloud = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setConfirmDeleteId(null);
    setDeletingId(id);
    try {
      await deleteCloudWhiteboard(id);
      setDocuments(prev => prev.filter(d => d.id !== id));
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not delete document.');
    }
    setDeletingId(null);
  };

  const handleDeleteLocal = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setConfirmDeleteId(null);
    setDeletingId(id);
    try {
      await deleteLocalWhiteboard(id, currentUser);
      setLocalDocs(prev => prev.filter(d => d.id !== id));
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not delete local draft.');
    }
    setDeletingId(null);
  };

  const handleSaveRenameLocal = async (e: React.SyntheticEvent, rec: LocalWhiteboardRecord) => {
    e.stopPropagation();
    e.preventDefault();
    const clean = editingTitle.trim() || 'Untitled Whiteboard';
    try {
      const result = await renameLocalWhiteboard(rec.id, clean, currentUser);
      if (result.success && result.record) {
        const nextRecord = result.record;
        setLocalDocs(prev => prev.map(d => (d.id === rec.id ? nextRecord : d)));
        setEditingLocalId(null);
      } else {
        setErrorMsg(result.error || 'Could not rename local board.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not rename local board.');
    }
  };

  const handleSyncLocalToCloud = async (e: React.MouseEvent, rec: LocalWhiteboardRecord) => {
    e.stopPropagation();
    setSyncingLocalId(rec.id);
    setErrorMsg(null);
    try {
      const res = await saveWhiteboardToCloud(rec.title, rec.slides, currentUser);
      if (!res.success || !res.document?.id) {
        setErrorMsg(res.error || 'Failed to sync board to cloud.');
        setSyncingLocalId(null);
        return;
      }
      // Remove local-only draft after verified cloud save so no duplicate entry remains
      await deleteLocalWhiteboard(rec.id, currentUser).catch(() => {});
      setLocalDocs(prev => prev.filter(d => d.id !== rec.id));
      onPromotedLocalToCloud?.(rec.id, {
        id: res.document.id,
        fileName: res.document.fileName || rec.title,
        updatedAt: res.document.updatedAt,
        revision: res.document.revision,
        slides: rec.slides
      });
      await fetchDocs();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error syncing local board to cloud.');
    } finally {
      setSyncingLocalId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-slate-900 border border-indigo-500/35 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 animate-scaleUp text-slate-100 flex flex-col max-h-[86vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <Cloud className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white uppercase tracking-wider font-display flex items-center gap-2">
                <span>StudentOS Whiteboard Files</span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-mono tabular-nums">
                  {localDocs.length} Local
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-mono tabular-nums">
                  {documents.length} Cloud
                </span>
              </h3>
              <p className="text-[11px] text-slate-400 font-sans">
                Open local drafts stored on this device or synced cloud whiteboards.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => void fetchDocs()}
              disabled={loading}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors text-sm cursor-pointer"
              title="Refresh List"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors text-sm cursor-pointer"
              title="Close Dialog"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search local drafts and cloud boards by name or author..."
            className="w-full pl-10 pr-4 py-2 rounded-2xl bg-slate-950 border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 shadow-inner"
          />
        </div>

        {errorMsg && (
          <div className="p-3 rounded-2xl bg-red-950/40 border border-red-500/30 flex items-center gap-2 text-xs text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Separated Sections: On This Device + Cloud Files */}
        <div className="flex-1 overflow-y-auto space-y-5 pr-1 custom-scrollbar min-h-[240px]">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-48 space-y-2 text-slate-500">
              <RefreshCw className="w-6 h-6 animate-spin text-indigo-400" />
              <span className="text-xs font-mono">Loading Whiteboard Files...</span>
            </div>
          ) : (
            <>
              {/* Section 1: On This Device */}
              <section className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>On This Device (Local Only — Not in Cloud)</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {filteredLocal.length} draft{filteredLocal.length === 1 ? '' : 's'}
                  </span>
                </div>

                {filteredLocal.length === 0 ? (
                  <div className="p-3 rounded-2xl bg-slate-950/50 border border-slate-800/80 text-[11px] text-slate-500 text-center">
                    No unsaved local whiteboards stored on this device.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredLocal.map((rec) => {
                      const isDeleting = deletingId === rec.id;
                      const isConfirming = confirmDeleteId === rec.id;
                      const isSyncing = syncingLocalId === rec.id;
                      const isEditing = editingLocalId === rec.id;
                      return (
                        <div
                          key={rec.id}
                          onClick={() => handleOpenLocalDoc(rec)}
                          className="p-3 rounded-2xl bg-slate-950/85 hover:bg-slate-800/80 border border-amber-500/20 hover:border-amber-400/45 transition-all cursor-pointer flex items-center justify-between gap-2 group"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                              <HardDrive className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              {isEditing ? (
                                <form
                                  onSubmit={(e) => void handleSaveRenameLocal(e, rec)}
                                  onClick={(e) => e.stopPropagation()}
                                  className="flex items-center gap-1.5"
                                >
                                  <input
                                    type="text"
                                    autoFocus
                                    value={editingTitle}
                                    onChange={(e) => setEditingTitle(e.target.value)}
                                    className="px-2 py-1 rounded-lg bg-slate-900 border border-amber-500/60 text-xs text-white focus:outline-none w-full max-w-[220px]"
                                  />
                                  <button
                                    type="submit"
                                    className="p-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-500"
                                    title="Save Name"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                </form>
                              ) : (
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <h4 className="text-xs font-black text-white group-hover:text-amber-200 transition-colors truncate">
                                    {rec.title}
                                  </h4>
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[9px] font-mono font-bold shrink-0">
                                    Local Only
                                  </span>
                                </div>
                              )}
                              <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                                <span className="font-mono tabular-nums text-amber-300/90">
                                  {rec.slides.length} slide{rec.slides.length === 1 ? '' : 's'}
                                </span>
                                <span>•</span>
                                <span className="flex items-center gap-1 font-mono tabular-nums text-slate-500">
                                  <Clock className="w-3 h-3" />
                                  {new Date(rec.updatedAt).toLocaleString()}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingLocalId(rec.id);
                                setEditingTitle(rec.title);
                              }}
                              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-700/70 transition-colors cursor-pointer"
                              title="Rename local board"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => void handleSyncLocalToCloud(e, rec)}
                              disabled={isSyncing}
                              className="px-2.5 py-1.5 rounded-xl bg-emerald-600/85 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="Upload and sync to Cloud Files"
                            >
                              {isSyncing ? (
                                <RefreshCw className="w-3 h-3 animate-spin" />
                              ) : (
                                <UploadCloud className="w-3 h-3" />
                              )}
                              <span className="hidden sm:inline">Sync</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => void handleDeleteLocal(e, rec.id)}
                              disabled={isDeleting}
                              className={`px-2 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                                isConfirming
                                  ? 'bg-red-600 text-white'
                                  : 'text-slate-500 hover:text-red-400 hover:bg-red-500/10'
                              }`}
                              title={isConfirming ? 'Click again to confirm deletion' : 'Delete from this device'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {isConfirming && <span>Confirm</span>}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenLocalDoc(rec);
                              }}
                              className="px-2.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <FolderOpen className="w-3 h-3" />
                              <span>Open</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Section 2: Cloud Files */}
              <section className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                    <Cloud className="w-3.5 h-3.5" />
                    <span>Cloud Files</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {filteredCloud.length} synced
                  </span>
                </div>

                {filteredCloud.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 space-y-2 text-slate-500 text-center p-4 bg-slate-950/40 rounded-2xl border border-slate-800/70">
                    <Cloud className="w-7 h-7 text-slate-600" />
                    <p className="text-xs font-medium text-slate-400">No cloud whiteboard documents found.</p>
                    <p className="text-[11px] text-slate-500 max-w-xs">
                      Click "Save" on any whiteboard or "Sync" on a local draft to store it in the cloud.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredCloud.map((doc) => {
                      const isOpening = openingId === doc.id;
                      const isDeleting = deletingId === doc.id;
                      const isConfirming = confirmDeleteId === doc.id;
                      return (
                        <div
                          key={doc.id}
                          onClick={() => !isOpening && void handleOpenCloudDoc(doc)}
                          className="p-3 rounded-2xl bg-slate-950/80 hover:bg-slate-800/80 border border-white/5 hover:border-indigo-500/30 transition-all cursor-pointer flex items-center justify-between group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-400 shrink-0">
                              <FileText className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <h4 className="text-xs font-black text-white group-hover:text-indigo-300 transition-colors truncate">
                                {doc.fileName}
                              </h4>
                              <div className="flex items-center gap-2.5 text-[10px] text-slate-400 mt-0.5">
                                <span className="font-mono tabular-nums text-indigo-400/90">
                                  {doc.slideCount} slide{doc.slideCount === 1 ? '' : 's'}
                                </span>
                                <span>•</span>
                                <span className="truncate">{doc.userName}</span>
                                <span>•</span>
                                <span className="flex items-center gap-1 font-mono tabular-nums text-slate-500">
                                  <Clock className="w-3 h-3" />
                                  {new Date(doc.updatedAt || doc.createdAt).toLocaleDateString()}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => void handleDeleteCloud(e, doc.id)}
                              disabled={isDeleting}
                              className={`px-2 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                                isConfirming
                                  ? 'bg-red-600 text-white'
                                  : 'text-slate-500 hover:text-red-400 hover:bg-red-500/10'
                              }`}
                              title={isConfirming ? 'Click again to confirm deletion' : 'Delete from Cloud'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {isConfirming && <span>Confirm</span>}
                            </button>
                            <button
                              type="button"
                              disabled={isOpening}
                              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                            >
                              {isOpening ? (
                                <RefreshCw className="w-3 h-3 animate-spin" />
                              ) : (
                                <FolderOpen className="w-3 h-3" />
                              )}
                              <span>Open</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
