import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  FolderGit2,
  FolderKanban,
  GitBranch,
  HardDrive,
  Pencil,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  PROJECT_CATEGORY_META,
  PROJECT_CATEGORY_ORDER,
  PROJECT_STATUS_META,
  PROJECT_STATUS_ORDER,
  type ProjectCategory,
  type ProjectItem,
  type ProjectStatus,
} from '../types/radar';
import { formatBangkokSheetStamp } from '../utils/datetime';

interface ProjectsTabProps {
  projects: ProjectItem[];
  onUpsert: (project: ProjectItem) => void;
  onDelete: (projectId: string) => void;
}

type CategoryFilter = 'all' | ProjectCategory;
type StatusFilterValue = 'all' | ProjectStatus;

function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function statusBadgeClass(status: ProjectStatus): string {
  switch (status) {
    case 'live':
      return 'bg-forest-soft border-forest/40 text-forest';
    case 'in_progress':
      return 'bg-amber-rust-soft border-amber-rust/50 text-amber-rust-dark';
    case 'complete':
      return 'bg-stone-warm border-ink/35 text-ink';
    case 'planned':
      return 'bg-stone-soft border-divider text-ink-muted';
    case 'paused':
      return 'bg-crimson-soft border-crimson/40 text-crimson';
  }
}

interface ProjectFormState {
  Project_ID: string;
  Name: string;
  Category: ProjectCategory;
  Status: ProjectStatus;
  Summary: string;
  Latest_Task: string;
  Commit_SHA: string;
  Live_URL: string;
  Repo_URL: string;
  Relay_URL: string;
}

const EMPTY_FORM: ProjectFormState = {
  Project_ID: '',
  Name: '',
  Category: 'web',
  Status: 'in_progress',
  Summary: '',
  Latest_Task: '',
  Commit_SHA: '',
  Live_URL: '',
  Repo_URL: '',
  Relay_URL: '',
};

export function ProjectsTab({ projects, onUpsert, onDelete }: ProjectsTabProps) {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProjectFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (modalOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [modalOpen]);

  // Fallback light-dismiss for browsers without native closedby support
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const kpiCounts = useMemo(() => {
    let live = 0;
    let inProgress = 0;
    let completeOrPlanned = 0;
    for (const p of projects) {
      if (p.Status === 'live') live += 1;
      else if (p.Status === 'in_progress') inProgress += 1;
      else if (p.Status === 'complete' || p.Status === 'planned') completeOrPlanned += 1;
    }
    return {
      total: projects.length,
      live,
      inProgress,
      completeOrPlanned,
    };
  }, [projects]);

  const countByCategory = useMemo(() => {
    const map: Record<CategoryFilter, number> = {
      all: projects.length,
      web: 0,
      game: 0,
      content: 0,
      trading: 0,
      iot: 0,
    };
    for (const p of projects) {
      map[p.Category] += 1;
    }
    return map;
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (categoryFilter !== 'all' && p.Category !== categoryFilter) return false;
      if (statusFilter !== 'all' && p.Status !== statusFilter) return false;
      if (q) {
        const haystack = [
          p.Project_ID,
          p.Name,
          p.Summary,
          p.Latest_Task,
          p.Commit_SHA,
          PROJECT_CATEGORY_META[p.Category].label,
          PROJECT_STATUS_META[p.Status].badgeLabel,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [projects, categoryFilter, statusFilter, searchQuery]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setConfirmDelete(false);
    setModalOpen(true);
  };

  const openEditModal = (project: ProjectItem) => {
    setEditingId(project.Project_ID);
    setForm({
      Project_ID: project.Project_ID,
      Name: project.Name,
      Category: project.Category,
      Status: project.Status,
      Summary: project.Summary,
      Latest_Task: project.Latest_Task,
      Commit_SHA: project.Commit_SHA,
      Live_URL: project.Live_URL,
      Repo_URL: project.Repo_URL,
      Relay_URL: project.Relay_URL,
    });
    setFormError('');
    setConfirmDelete(false);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = form.Name.trim();
    if (!cleanName) {
      setFormError('กรุณาระบุชื่อโปรเจค');
      return;
    }

    const urlChecks: Array<[string, string]> = [
      ['Live URL', form.Live_URL.trim()],
      ['GitHub URL', form.Repo_URL.trim()],
      ['Drive Relay URL', form.Relay_URL.trim()],
    ];
    for (const [label, value] of urlChecks) {
      if (value && !isSafeHttpUrl(value)) {
        setFormError(`${label} ต้องขึ้นต้นด้วย https:// หรือ http://`);
        return;
      }
    }

    const projectId =
      editingId ||
      `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    const record: ProjectItem = {
      Project_ID: projectId,
      Name: cleanName,
      Category: form.Category,
      Status: form.Status,
      Summary: form.Summary.trim(),
      Latest_Task: form.Latest_Task.trim(),
      Commit_SHA: form.Commit_SHA.trim(),
      Live_URL: form.Live_URL.trim(),
      Repo_URL: form.Repo_URL.trim(),
      Relay_URL: form.Relay_URL.trim(),
      Updated_At: formatBangkokSheetStamp(),
    };

    onUpsert(record);
    setModalOpen(false);
  };

  const handleDeleteCurrent = () => {
    if (!editingId) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    onDelete(editingId);
    setConfirmDelete(false);
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header & KPI Row */}
      <section className="bg-stone-soft border border-divider p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-rust flex items-center gap-1.5">
              <FolderKanban className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Projects_Index · ศูนย์รวมทุกโปรเจคในที่เดียว</span>
            </p>
            <h2 className="editorial-serif text-2xl font-bold text-ink mt-1">
              คลังโปรเจค (Projects Hub)
            </h2>
            <p className="text-sm text-ink-muted mt-1 leading-relaxed">
              รวมสถานะล่าสุด ลิงก์เว็บจริง GitHub และโฟลเดอร์ Drive Relay ของทุกโปรเจค บันทึกลงเครื่องทันทีและซิงก์แท็บ <code className="bg-stone-warm px-1 text-ink">Projects_Index</code> ใน Google Sheets
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="touch-target px-4 py-2.5 bg-amber-rust text-paper hover:bg-amber-rust-dark text-sm font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <span>+ เพิ่มโปรเจค</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="bg-paper border border-divider p-3.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle block">
              ทั้งหมด
            </span>
            <span className="editorial-serif text-2xl font-bold text-ink tabular-nums mt-0.5 block">
              {kpiCounts.total}
            </span>
          </div>

          <div className="bg-paper border border-divider p-3.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-forest block">
              LIVE
            </span>
            <span className="editorial-serif text-2xl font-bold text-forest tabular-nums mt-0.5 block">
              {kpiCounts.live}
            </span>
          </div>

          <div className="bg-paper border border-divider p-3.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-rust-dark block">
              IN PROGRESS
            </span>
            <span className="editorial-serif text-2xl font-bold text-amber-rust-dark tabular-nums mt-0.5 block">
              {kpiCounts.inProgress}
            </span>
          </div>

          <div className="bg-paper border border-divider p-3.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
              COMPLETE / PLANNED
            </span>
            <span className="editorial-serif text-2xl font-bold text-ink tabular-nums mt-0.5 block">
              {kpiCounts.completeOrPlanned}
            </span>
          </div>
        </div>
      </section>

      {/* Filters & Live Search Bar */}
      <section
        aria-label="กรองและค้นหาโปรเจค"
        className="bg-paper border border-divider p-4 space-y-3"
      >
        <div className="pill-scroll flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`touch-target px-3 py-1.5 text-xs font-semibold border shrink-0 transition-colors cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-ink text-paper border-ink'
                : 'bg-stone-soft text-ink-muted border-divider hover:text-ink hover:bg-stone-warm'
            }`}
          >
            ทั้งหมด <span className="tabular-nums opacity-80">({countByCategory.all})</span>
          </button>
          {PROJECT_CATEGORY_ORDER.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`touch-target px-3 py-1.5 text-xs font-semibold border shrink-0 transition-colors cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-ink text-paper border-ink'
                  : 'bg-stone-soft text-ink-muted border-divider hover:text-ink hover:bg-stone-warm'
              }`}
            >
              {PROJECT_CATEGORY_META[cat].label}{' '}
              <span className="tabular-nums opacity-80">({countByCategory[cat]})</span>
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search
              className="size-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาชื่อโปรเจค, Task, Commit SHA หรือคำอธิบาย..."
              aria-label="ค้นหาโปรเจค"
              className="w-full min-h-[44px] pl-9 pr-3 py-2 bg-stone-soft border border-divider text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-amber-rust focus:bg-paper"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilterValue)}
            aria-label="กรองตามสถานะโปรเจค"
            className="min-h-[44px] px-3 py-2 bg-stone-soft border border-divider text-sm text-ink focus:outline-none focus:border-amber-rust sm:w-56 shrink-0"
          >
            <option value="all">ทุกสถานะ</option>
            {PROJECT_STATUS_ORDER.map((st) => (
              <option key={st} value={st}>
                {PROJECT_STATUS_META[st].label}
              </option>
            ))}
          </select>
        </div>

        <p className="text-xs text-ink-subtle">
          แสดง <strong className="text-ink tabular-nums">{filteredProjects.length}</strong> จาก{' '}
          <span className="tabular-nums">{projects.length}</span> โปรเจค
        </p>
      </section>

      {/* Responsive Broadsheet Cards Grid */}
      {filteredProjects.length === 0 ? (
        <div className="py-14 px-4 text-center border border-dashed border-divider bg-stone-soft/50">
          <FolderKanban className="size-8 text-ink-subtle mx-auto mb-3" aria-hidden="true" />
          <h3 className="editorial-serif text-xl font-bold text-ink">
            ไม่พบโปรเจคตามเงื่อนไขที่เลือก
          </h3>
          <p className="text-sm text-ink-muted mt-1">
            ลองล้างคำค้นหา เปลี่ยนหมวดหมู่ หรือเลือก &ldquo;ทุกสถานะ&rdquo;
          </p>
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('all');
              setStatusFilter('all');
              setSearchQuery('');
            }}
            className="mt-4 touch-target px-4 py-2 bg-ink text-paper hover:bg-amber-rust text-sm font-medium cursor-pointer"
          >
            แสดงโปรเจคทั้งหมด
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProjects.map((project) => {
            const hasLive = isSafeHttpUrl(project.Live_URL);
            const hasRepo = isSafeHttpUrl(project.Repo_URL);
            const hasRelay = isSafeHttpUrl(project.Relay_URL);
            const hasAnyLink = hasLive || hasRepo || hasRelay;

            return (
              <article
                key={project.Project_ID}
                className="bg-paper border border-divider p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-ink/50 transition-colors min-w-0"
              >
                <div className="space-y-3 min-w-0">
                  {/* Top Badges Row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span
                        className={`px-2 py-0.5 border text-[11px] font-bold tracking-wide uppercase shrink-0 ${statusBadgeClass(project.Status)}`}
                      >
                        {PROJECT_STATUS_META[project.Status].badgeLabel}
                      </span>
                      <span className="px-2 py-0.5 border border-divider bg-stone-soft text-ink-muted text-[11px] font-semibold shrink-0">
                        {PROJECT_CATEGORY_META[project.Category].shortLabel}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditModal(project)}
                      aria-label={`แก้ไขโปรเจค ${project.Name}`}
                      className="touch-target -mt-1.5 -mr-1.5 inline-flex items-center justify-center border border-transparent hover:border-divider hover:bg-stone-soft text-ink-muted hover:text-ink shrink-0 cursor-pointer"
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Title */}
                  <h3 className="editorial-serif text-lg sm:text-xl font-bold text-ink leading-snug">
                    {project.Name}
                  </h3>

                  {/* Latest Task & Commit Badge */}
                  {(project.Latest_Task || project.Commit_SHA) && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {project.Latest_Task && (
                        <span className="px-2 py-0.5 bg-stone-warm border border-divider text-ink font-medium">
                          {project.Latest_Task}
                        </span>
                      )}
                      {project.Commit_SHA && (
                        <span className="px-2 py-0.5 bg-stone-soft border border-divider text-amber-rust-dark font-mono inline-flex items-center gap-1">
                          <GitBranch className="size-3 shrink-0" aria-hidden="true" />
                          <span>{project.Commit_SHA}</span>
                        </span>
                      )}
                    </div>
                  )}

                  {/* Summary */}
                  {project.Summary && (
                    <p className="text-sm text-ink-muted leading-relaxed">
                      {project.Summary}
                    </p>
                  )}
                </div>

                {/* Action Links Footer */}
                <div className="pt-3 border-t border-divider/80 space-y-2">
                  {hasAnyLink && (
                    <div className="flex flex-wrap items-center gap-2">
                      {hasLive && (
                        <a
                          href={project.Live_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="touch-target px-3 py-1.5 bg-ink text-paper hover:bg-amber-rust text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
                          <span>เปิดเว็บ</span>
                        </a>
                      )}
                      {hasRepo && (
                        <a
                          href={project.Repo_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="touch-target px-3 py-1.5 border border-divider bg-stone-soft text-ink hover:bg-stone-warm text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <FolderGit2 className="size-3.5 shrink-0" aria-hidden="true" />
                          <span>GitHub</span>
                        </a>
                      )}
                      {hasRelay && (
                        <a
                          href={project.Relay_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="touch-target px-3 py-1.5 border border-amber-rust/50 bg-amber-rust-soft/40 text-amber-rust-dark hover:bg-amber-rust-soft text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <HardDrive className="size-3.5 shrink-0" aria-hidden="true" />
                          <span>Drive Relay</span>
                        </a>
                      )}
                    </div>
                  )}

                  {project.Updated_At && (
                    <p className="text-[11px] text-ink-subtle tabular-nums">
                      อัปเดต: {project.Updated_At}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Native <dialog> Modal for Add / Edit / Delete Project */}
      <dialog
        ref={dialogRef}
        {...({ closedby: 'any' } as Record<string, string>)}
        aria-labelledby="project-modal-title"
        onClose={() => {
          if (dialogRef.current) dialogRef.current.returnValue = '';
          setModalOpen(false);
          setConfirmDelete(false);
        }}
      >
        <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-5">
          <div className="flex items-start justify-between gap-4 pb-3 border-b border-divider">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-rust">
                {editingId ? 'Edit Project' : 'New Project'}
              </p>
              <h1
                id="project-modal-title"
                className="editorial-serif text-xl sm:text-2xl font-bold text-ink mt-0.5 flex items-center gap-2"
              >
                <FolderKanban className="size-5 text-amber-rust shrink-0" aria-hidden="true" />
                <span>{editingId ? 'แก้ไขโปรเจค' : 'เพิ่มโปรเจคใหม่'}</span>
              </h1>
            </div>

            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="ปิดหน้าต่างจัดการโปรเจค"
              className="touch-target inline-flex items-center justify-center border border-divider bg-stone-soft text-ink hover:bg-stone-warm cursor-pointer"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="proj-name" className="block text-sm font-semibold text-ink mb-1">
                ชื่อโปรเจค <span className="text-crimson">*</span>
              </label>
              <input
                id="proj-name"
                type="text"
                required
                autoFocus
                value={form.Name}
                onChange={(e) => setForm((prev) => ({ ...prev, Name: e.target.value }))}
                placeholder="เช่น The Daily Radar"
                className="w-full min-h-[44px] px-3 py-2 bg-stone-soft border border-divider text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-amber-rust focus:bg-paper"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="proj-category" className="block text-sm font-semibold text-ink mb-1">
                  หมวดหมู่
                </label>
                <select
                  id="proj-category"
                  value={form.Category}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      Category: e.target.value as ProjectCategory,
                    }))
                  }
                  className="w-full min-h-[44px] px-3 py-2 bg-stone-soft border border-divider text-sm text-ink focus:outline-none focus:border-amber-rust"
                >
                  {PROJECT_CATEGORY_ORDER.map((cat) => (
                    <option key={cat} value={cat}>
                      {PROJECT_CATEGORY_META[cat].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="proj-status" className="block text-sm font-semibold text-ink mb-1">
                  สถานะ
                </label>
                <select
                  id="proj-status"
                  value={form.Status}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      Status: e.target.value as ProjectStatus,
                    }))
                  }
                  className="w-full min-h-[44px] px-3 py-2 bg-stone-soft border border-divider text-sm text-ink focus:outline-none focus:border-amber-rust"
                >
                  {PROJECT_STATUS_ORDER.map((st) => (
                    <option key={st} value={st}>
                      {PROJECT_STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="proj-task" className="block text-sm font-semibold text-ink mb-1">
                  Task ล่าสุด / Milestone
                </label>
                <input
                  id="proj-task"
                  type="text"
                  value={form.Latest_Task}
                  onChange={(e) => setForm((prev) => ({ ...prev, Latest_Task: e.target.value }))}
                  placeholder="เช่น TASK-005 PASS"
                  className="w-full min-h-[44px] px-3 py-2 bg-stone-soft border border-divider text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-amber-rust focus:bg-paper"
                />
              </div>

              <div>
                <label htmlFor="proj-sha" className="block text-sm font-semibold text-ink mb-1">
                  Commit SHA (ถ้ามี)
                </label>
                <input
                  id="proj-sha"
                  type="text"
                  value={form.Commit_SHA}
                  onChange={(e) => setForm((prev) => ({ ...prev, Commit_SHA: e.target.value }))}
                  placeholder="เช่น 4a645b2"
                  className="w-full min-h-[44px] px-3 py-2 bg-stone-soft border border-divider text-sm text-ink font-mono placeholder:text-ink-subtle focus:outline-none focus:border-amber-rust focus:bg-paper"
                />
              </div>
            </div>

            <div>
              <label htmlFor="proj-summary" className="block text-sm font-semibold text-ink mb-1">
                คำอธิบายสั้นๆ / โน้ต
              </label>
              <textarea
                id="proj-summary"
                rows={3}
                value={form.Summary}
                onChange={(e) => setForm((prev) => ({ ...prev, Summary: e.target.value }))}
                placeholder="อธิบายจุดเด่นหรือขั้นตอนถัดไปของโปรเจค..."
                className="w-full px-3 py-2 bg-stone-soft border border-divider text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-amber-rust focus:bg-paper resize-y"
              />
            </div>

            <div className="space-y-3 pt-1">
              <div>
                <label htmlFor="proj-live-url" className="block text-xs font-semibold text-ink mb-1">
                  Live URL (ลิงก์เว็บจริง)
                </label>
                <input
                  id="proj-live-url"
                  type="url"
                  value={form.Live_URL}
                  onChange={(e) => setForm((prev) => ({ ...prev, Live_URL: e.target.value }))}
                  placeholder="https://example.vercel.app"
                  className="w-full min-h-[44px] px-3 py-2 bg-stone-soft border border-divider text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-amber-rust focus:bg-paper"
                />
              </div>

              <div>
                <label htmlFor="proj-repo-url" className="block text-xs font-semibold text-ink mb-1">
                  GitHub Repository URL
                </label>
                <input
                  id="proj-repo-url"
                  type="url"
                  value={form.Repo_URL}
                  onChange={(e) => setForm((prev) => ({ ...prev, Repo_URL: e.target.value }))}
                  placeholder="https://github.com/sxnisalways/..."
                  className="w-full min-h-[44px] px-3 py-2 bg-stone-soft border border-divider text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-amber-rust focus:bg-paper"
                />
              </div>

              <div>
                <label htmlFor="proj-relay-url" className="block text-xs font-semibold text-ink mb-1">
                  Google Drive Relay URL
                </label>
                <input
                  id="proj-relay-url"
                  type="url"
                  value={form.Relay_URL}
                  onChange={(e) => setForm((prev) => ({ ...prev, Relay_URL: e.target.value }))}
                  placeholder="https://drive.google.com/drive/folders/..."
                  className="w-full min-h-[44px] px-3 py-2 bg-stone-soft border border-divider text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-amber-rust focus:bg-paper"
                />
              </div>
            </div>

            {formError && (
              <p
                role="alert"
                className="p-3 border border-crimson bg-crimson-soft text-crimson text-xs sm:text-sm"
              >
                {formError}
              </p>
            )}
          </div>

          <div className="pt-3 border-t border-divider flex flex-wrap items-center justify-between gap-3">
            <div>
              {editingId && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDeleteCurrent}
                    className={`touch-target px-3.5 py-2 border text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      confirmDelete
                        ? 'bg-crimson text-paper border-crimson'
                        : 'bg-paper text-crimson border-crimson/50 hover:bg-crimson-soft'
                    }`}
                  >
                    <Trash2 className="size-4 shrink-0" aria-hidden="true" />
                    <span>{confirmDelete ? 'ยืนยันลบโปรเจค' : 'ลบโปรเจค'}</span>
                  </button>
                  {confirmDelete && (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="touch-target px-3 py-2 border border-divider bg-stone-soft text-ink text-xs font-medium cursor-pointer"
                    >
                      ไม่ลบ
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="touch-target px-4 py-2 border border-divider bg-paper text-ink hover:bg-stone-soft text-sm font-medium cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="touch-target px-5 py-2 bg-amber-rust text-paper hover:bg-amber-rust-dark text-sm font-semibold cursor-pointer"
              >
                {editingId ? 'บันทึกการแก้ไข' : 'เพิ่มโปรเจค'}
              </button>
            </div>
          </div>
        </form>
      </dialog>
    </div>
  );
}
