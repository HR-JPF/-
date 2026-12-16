import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CardOffset, ConnectorSide, DepartmentRecord, DisplayMode, PositionRecord } from '../types/org';
import { resolvePositionDepartments } from '../utils/orgCatalogs';
import {
  buildConnectorGeometry,
  CONNECTOR_SIDE_SHORT_LABELS,
  normalizeConnectorSide,
} from '../utils/orgConnectors';
import {
  ORG_LEVEL_META,
  PositionHierarchyInfo,
  sortPositionsTopDown,
} from '../utils/orgHierarchy';

interface OrgChartCanvasProps {
  displayMode: DisplayMode;
  focusDepartment: string;
  departments: string[];
  entityDepartments: DepartmentRecord[];
  allActiveCountInDept: number;
  onChangeFocusDepartment: (dept: string) => void;
  onExitDeptFocus: () => void;
  filteredPositions: PositionRecord[];
  hierarchyMap: Map<string, PositionHierarchyInfo>;
  collapsedIds: Set<string>;
  onToggleCollapse: (posId: string) => void;
  cardOffsets: Record<string, CardOffset>;
  onUpdateCardOffset: (posId: string, offset: CardOffset) => void;
  onResetLayout: () => void;
  onDropReparent: (draggedId: string, targetId: string) => void;
  onEditPosition: (posId: string) => void;
  onClonePosition: (posId: string) => void;
  onAddSubordinate: (parentPosId: string) => void;
  onChangeConnectorSide: (posId: string, side: ConnectorSide) => void;
  onOpenDepartmentTree: (deptName: string) => void;
  getPersonName: (personId: string | null) => string | null;
  getPersonPositions: (personId: string) => PositionRecord[];
  resetSignal: number;
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
}

interface EdgePair {
  parentId: string;
  childId: string;
  side: ConnectorSide;
}

interface SvgCurve {
  id: string;
  d: string;
  side: ConnectorSide;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export const OrgChartCanvas: React.FC<OrgChartCanvasProps> = ({
  displayMode,
  focusDepartment,
  departments,
  entityDepartments,
  allActiveCountInDept,
  onChangeFocusDepartment,
  onExitDeptFocus,
  filteredPositions,
  hierarchyMap,
  collapsedIds,
  onToggleCollapse,
  cardOffsets,
  onUpdateCardOffset,
  onResetLayout,
  onDropReparent,
  onEditPosition,
  onClonePosition,
  onAddSubordinate,
  onChangeConnectorSide,
  onOpenDepartmentTree,
  getPersonName,
  getPersonPositions,
  resetSignal,
  hasActiveFilters = false,
  onClearFilters,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const treeRootRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Map<string, HTMLElement>>(new Map());

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [svgSize, setSvgSize] = useState({ width: 0, height: 0 });
  const [curves, setCurves] = useState<SvgCurve[]>([]);

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panRef = useRef(pan);
  panRef.current = pan;
  const cardOffsetsRef = useRef(cardOffsets);
  cardOffsetsRef.current = cardOffsets;

  // Build tree structure and edge list in strict top-down hierarchical order
  const { roots, childrenMap, edges, visibleIds } = useMemo(() => {
    const ordered = sortPositionsTopDown(filteredPositions, hierarchyMap);
    const idSet = new Set(ordered.map((p) => p.id));
    const map = new Map<string, PositionRecord[]>();
    ordered.forEach((p) => {
      const pid = p.parentPositionId && idSet.has(p.parentPositionId) ? p.parentPositionId : '__ROOT__';
      const arr = map.get(pid) || [];
      arr.push(p);
      map.set(pid, arr);
    });

    const edgeList: EdgePair[] = [];
    const collectEdges = (pos: PositionRecord) => {
      const children = map.get(pos.id) || [];
      if (children.length > 0 && !collapsedIds.has(pos.id)) {
        children.forEach((child) => {
          edgeList.push({
            parentId: pos.id,
            childId: child.id,
            side: normalizeConnectorSide(child.connectorSide),
          });
          collectEdges(child);
        });
      }
    };
    const rootNodes = map.get('__ROOT__') || [];
    rootNodes.forEach(collectEdges);

    return { roots: rootNodes, childrenMap: map, edges: edgeList, visibleIds: idSet };
  }, [filteredPositions, hierarchyMap, collapsedIds]);

  const computeConnectors = useCallback(() => {
    const stage = stageRef.current;
    const treeRoot = treeRootRef.current;
    if (!stage || !treeRoot) return;
    const stageRect = stage.getBoundingClientRect();
    const scale = zoomRef.current || 1;

    setSvgSize({
      width: treeRoot.offsetWidth + 96,
      height: treeRoot.offsetHeight + 96,
    });

    const nextCurves: SvgCurve[] = [];
    edges.forEach(({ parentId, childId, side }) => {
      const parentEl = cardRefs.current.get(parentId);
      const childEl = cardRefs.current.get(childId);
      if (!parentEl || !childEl) return;

      const pRect = parentEl.getBoundingClientRect();
      const cRect = childEl.getBoundingClientRect();

      const geo = buildConnectorGeometry({
        parentRect: pRect,
        childRect: cRect,
        stageRect,
        scale,
        side,
      });

      nextCurves.push({
        id: `${parentId}->${childId}`,
        d: geo.d,
        side: geo.side,
        startX: geo.startX,
        startY: geo.startY,
        endX: geo.endX,
        endY: geo.endY,
      });
    });

    setCurves(nextCurves);
  }, [edges]);

  useLayoutEffect(() => {
    const raf = requestAnimationFrame(computeConnectors);
    return () => cancelAnimationFrame(raf);
  }, [computeConnectors, cardOffsets, zoom, filteredPositions, collapsedIds]);

  useEffect(() => {
    const handleResize = () => computeConnectors();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [computeConnectors]);

  const fitToScreen = useCallback(() => {
    const viewport = viewportRef.current;
    const treeRoot = treeRootRef.current;
    if (!viewport || !treeRoot) return;
    const contentWidth = treeRoot.offsetWidth + 96;
    const contentHeight = treeRoot.offsetHeight + 96;
    if (contentWidth === 0 || contentHeight === 0) return;
    const vw = viewport.clientWidth - 48;
    const vh = viewport.clientHeight - 48;
    const scaleX = vw / contentWidth;
    const scaleY = vh / contentHeight;
    const nextZoom = Math.max(0.35, Math.min(1, Math.min(scaleX, scaleY)));
    setZoom(nextZoom);
    setPan({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    const timer = setTimeout(fitToScreen, 45);
    return () => clearTimeout(timer);
  }, [resetSignal, displayMode, fitToScreen]);

  // Viewport panning & wheel zoom
  const panStateRef = useRef<{ dragging: boolean; startX: number; startY: number }>({
    dragging: false,
    startX: 0,
    startY: 0,
  });

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, select, input, article')) return;
    panStateRef.current = {
      dragging: true,
      startX: e.clientX - panRef.current.x,
      startY: e.clientY - panRef.current.y,
    };
    setIsPanning(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!panStateRef.current.dragging) return;
    setPan({
      x: e.clientX - panStateRef.current.startX,
      y: e.clientY - panStateRef.current.startY,
    });
  };

  const handleViewportPointerUp = () => {
    if (!panStateRef.current.dragging) return;
    panStateRef.current.dragging = false;
    setIsPanning(false);
  };

  const handleViewportWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    setZoom((z) => Math.max(0.3, Math.min(1.8, z + delta)));
  };

  // Card drag & drop re-parenting
  const cardDragRef = useRef<{
    pos: PositionRecord | null;
    hasMoved: boolean;
    startPointerX: number;
    startPointerY: number;
    baseOffsetX: number;
    baseOffsetY: number;
    dropId: string | null;
  }>({
    pos: null,
    hasMoved: false,
    startPointerX: 0,
    startPointerY: 0,
    baseOffsetX: 0,
    baseOffsetY: 0,
    dropId: null,
  });

  const handleCardPointerDown = (
    e: React.PointerEvent<HTMLElement>,
    pos: PositionRecord
  ) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, select, input, [data-dept-link]')) return;
    e.stopPropagation();

    const existing = cardOffsetsRef.current[pos.id] || { x: 0, y: 0 };
    cardDragRef.current = {
      pos,
      hasMoved: false,
      startPointerX: e.clientX,
      startPointerY: e.clientY,
      baseOffsetX: existing.x,
      baseOffsetY: existing.y,
      dropId: null,
    };
    setDraggingCardId(pos.id);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = cardDragRef.current;
    if (!drag.pos) return;
    const scale = zoomRef.current || 1;
    const dx = (e.clientX - drag.startPointerX) / scale;
    const dy = (e.clientY - drag.startPointerY) / scale;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) drag.hasMoved = true;

    const nextOffset = {
      x: drag.baseOffsetX + dx,
      y: drag.baseOffsetY + dy,
    };
    onUpdateCardOffset(drag.pos.id, nextOffset);

    // Hit-test drop target card beneath pointer
    const el = e.currentTarget;
    el.style.pointerEvents = 'none';
    const elemBelow = document.elementFromPoint(e.clientX, e.clientY);
    el.style.pointerEvents = '';
    const targetCard = elemBelow ? (elemBelow.closest('.org-card') as HTMLElement | null) : null;
    const targetPosId = targetCard?.dataset.posId || null;

    if (
      targetPosId &&
      targetPosId !== drag.pos.id &&
      targetPosId !== drag.pos.parentPositionId
    ) {
      drag.dropId = targetPosId;
      setDropTargetId(targetPosId);
    } else {
      drag.dropId = null;
      setDropTargetId(null);
    }
  };

  const handleCardPointerUp = () => {
    const drag = cardDragRef.current;
    if (!drag.pos) return;
    const draggedPos = drag.pos;
    const targetId = drag.dropId;
    const moved = drag.hasMoved;

    cardDragRef.current.pos = null;
    cardDragRef.current.dropId = null;
    setDraggingCardId(null);
    setDropTargetId(null);

    if (moved && targetId && targetId !== draggedPos.id) {
      onDropReparent(draggedPos.id, targetId);
    }
  };

  const renderCard = (pos: PositionRecord, hasChildren: boolean, childCount: number) => {
    const personName = getPersonName(pos.personId);
    const isActing = pos.employmentStatus === 'acting' || pos.assignmentType === 'acting';
    const isVacant = pos.employmentStatus === 'vacant';
    const isUnconfirmed =
      pos.employmentStatus === 'unconfirmed' || pos.sourceStatus === 'needs_confirmation';
    const heldPositions = pos.personId ? getPersonPositions(pos.personId) : [];
    const savedOffset = cardOffsets[pos.id];
    const isDragging = draggingCardId === pos.id;
    const isDropTarget = dropTargetId === pos.id;
    const isCollapsed = collapsedIds.has(pos.id);
    const hierarchyInfo = hierarchyMap.get(pos.id);
    const effectiveLevel = hierarchyInfo?.effectiveLevel ?? 1;
    const levelMeta = ORG_LEVEL_META[effectiveLevel];
    const connectorSide = normalizeConnectorSide(pos.connectorSide);
    const hasVisibleParent = Boolean(pos.parentPositionId && visibleIds.has(pos.parentPositionId));

    // Status surface priority: vacant = soft red, acting = soft orange, otherwise official level palette
    const cardSurfaceClass = isVacant
      ? 'bg-[#FEF2F2] border-[#EF4444] border-2'
      : isActing
      ? 'bg-[#FFF4E5] border-[#F59E0B] border-2'
      : `${levelMeta.cardTintClass} ${levelMeta.cardBorderClass}`;

    return (
      <article
        key={pos.id}
        ref={(el) => {
          if (el) cardRefs.current.set(pos.id, el);
          else cardRefs.current.delete(pos.id);
        }}
        data-pos-id={pos.id}
        data-org-level={effectiveLevel}
        data-connector-side={connectorSide}
        data-card-status={isVacant ? 'vacant' : isActing ? 'acting' : pos.employmentStatus}
        onPointerDown={(e) => handleCardPointerDown(e, pos)}
        onPointerMove={handleCardPointerMove}
        onPointerUp={handleCardPointerUp}
        style={
          savedOffset
            ? { transform: `translate(${savedOffset.x}px, ${savedOffset.y}px)` }
            : undefined
        }
        className={[
          'org-card min-w-[232px] max-w-[266px] border rounded-lg pt-[14px] px-gutter-md pb-gutter-md shadow-sm transition-shadow duration-150 hover:shadow-md relative text-right',
          cardSurfaceClass,
          isDragging ? 'is-card-dragging' : '',
          isDropTarget ? 'is-drop-target' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {/* Top Level Color Stripe (Purple L1/L2, Olive-Teal L3, White/Border L4, Slate L5/L6) */}
        <div
          aria-hidden="true"
          className={`absolute inset-x-0 top-0 h-[6px] rounded-t-[7px] ${levelMeta.topBarClass}`}
        />

        {/* Header row: Drag Handle + Level Badge + Status Badges + Quick Actions (+, Copy, Edit) */}
        <div className="flex flex-wrap items-center justify-between gap-1 mb-gutter-sm">
          <div className="flex flex-wrap items-center gap-1">
            <span
              className="material-symbols-outlined text-title-md text-on-surface-variant/60 cursor-grab"
              aria-hidden="true"
              title="اسحب لتغيير مكان البطاقة أو إفلاتها على منصب آخر لتغيير التبعية"
            >
              drag_indicator
            </span>

            <span
              title={levelMeta.label}
              className={`inline-flex items-center px-1.5 py-0.5 rounded-[5px] font-label text-label-sm tabular-nums ${levelMeta.badgeClass}`}
            >
              {levelMeta.shortLabel}
            </span>

            {isActing && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FFEDD5] text-[#9A3412] border border-[#FDBA74] font-label text-label-sm">
                مكلف
              </span>
            )}
            {isVacant ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5] font-label text-label-sm">
                شاغر
              </span>
            ) : pos.employmentStatus === 'active' ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-success-surface text-on-success-surface font-label text-label-sm">
                نشط
              </span>
            ) : pos.employmentStatus === 'temporarily_suspended' ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant font-label text-label-sm">
                معلق مؤقتاً
              </span>
            ) : isUnconfirmed && !isActing ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-unconfirmed-surface text-on-unconfirmed-surface font-label text-label-sm">
                بحاجة لتأكيد
              </span>
            ) : null}

            {heldPositions.length > 1 && (
              <span
                className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container font-label text-label-sm tabular-nums"
                title={heldPositions.map((h) => `${h.jobTitle} (${h.entityId})`).join(' | ')}
              >
                {heldPositions.length} مناصب
              </span>
            )}
          </div>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              data-add-subordinate={pos.id}
              title="إضافة منصب تابع تحت هذا الشخص"
              aria-label={`إضافة منصب تابع تحت ${pos.jobTitle}`}
              onClick={(e) => {
                e.stopPropagation();
                onAddSubordinate(pos.id);
              }}
              className="w-7 h-7 inline-flex items-center justify-center rounded bg-secondary/10 text-secondary hover:bg-secondary hover:text-on-secondary transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                add
              </span>
            </button>
            <button
              type="button"
              title="نسخ البطاقة الوظيفية"
              aria-label={`نسخ بطاقة ${pos.jobTitle}`}
              onClick={(e) => {
                e.stopPropagation();
                onClonePosition(pos.id);
              }}
              className="w-7 h-7 inline-flex items-center justify-center rounded hover:bg-surface-container text-on-surface-variant hover:text-secondary cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                content_copy
              </span>
            </button>
            <button
              type="button"
              title="تعديل المنصب"
              aria-label={`تعديل المنصب ${pos.jobTitle}`}
              onClick={(e) => {
                e.stopPropagation();
                onEditPosition(pos.id);
              }}
              className="w-7 h-7 inline-flex items-center justify-center rounded hover:bg-surface-container text-on-surface-variant hover:text-primary cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                edit
              </span>
            </button>
          </div>
        </div>

        {/* Employee Name */}
        <h3
          className={[
            'font-title text-title-md mb-0.5',
            personName
              ? 'text-on-surface'
              : isVacant
              ? 'text-on-vacant-surface'
              : 'text-on-surface-variant',
          ].join(' ')}
        >
          {personName ? personName : isVacant ? 'شاغر' : 'الاسم غير محدد'}
        </h3>

        {/* Job Title */}
        <p className="font-body text-body-sm text-on-surface-variant mb-1">
          {pos.jobTitle}
        </p>

        {/* Quiet Employment Affiliation Metadata (zero-pill discipline) */}
        {pos.employmentAffiliation ? (
          <p className="font-label text-label-sm text-secondary mb-gutter-sm flex items-center gap-1">
            <span className="material-symbols-outlined text-body-sm shrink-0" aria-hidden="true">
              badge
            </span>
            <span className="truncate">{pos.employmentAffiliation}</span>
          </p>
        ) : (
          <div className="mb-gutter-xs" />
        )}

        {/* Footer: Department + Connector Wire Side Switcher + ID */}
        {(() => {
          const resolvedDept = resolvePositionDepartments(pos, entityDepartments);
          const deptChipLabel = resolvedDept.subDepartment
            ? `${resolvedDept.mainDepartment} / ${resolvedDept.subDepartment}`
            : resolvedDept.mainDepartment || pos.department;
          const wireSides: { side: ConnectorSide; icon: string; title: string }[] = [
            { side: 'right', icon: 'arrow_forward', title: 'خروج السلك من يمين البطاقة الأم' },
            { side: 'bottom', icon: 'arrow_downward', title: 'خروج السلك من أسفل البطاقة الأم (قياسي)' },
            { side: 'left', icon: 'arrow_back', title: 'خروج السلك من يسار البطاقة الأم' },
          ];
          return (
            <div className="pt-gutter-sm border-t border-border-subtle space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  data-dept-link="true"
                  title="اضغط لفتح شجرة هذه الإدارة فقط"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenDepartmentTree(resolvedDept.mainDepartment || pos.department);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-secondary-container/60 text-on-secondary-container hover:bg-secondary hover:text-on-secondary font-label text-label-sm transition-colors cursor-pointer max-w-[160px] truncate"
                >
                  <span className="material-symbols-outlined text-body-sm shrink-0" aria-hidden="true">
                    account_tree
                  </span>
                  <span className="truncate">{deptChipLabel}</span>
                </button>
                <span className="font-mono text-mono-sm text-on-surface-variant shrink-0">
                  {pos.id}
                </span>
              </div>

              {hasVisibleParent && (
                <div className="flex items-center justify-between gap-1 pt-1 border-t border-border-subtle/50">
                  <span className="font-label text-[11px] text-on-surface-variant">
                    مخرج السلك: <strong className="text-on-surface">{CONNECTOR_SIDE_SHORT_LABELS[connectorSide]}</strong>
                  </span>
                  <div
                    role="group"
                    aria-label={`اتجاه السلك لمنصب ${pos.jobTitle}`}
                    className="inline-flex items-center rounded-[6px] border border-border-subtle bg-surface-container-low p-0.5 gap-0.5"
                  >
                    {wireSides.map((item) => {
                      const isActive = connectorSide === item.side;
                      return (
                        <button
                          key={item.side}
                          type="button"
                          data-wire-toggle={`${pos.id}:${item.side}`}
                          title={item.title}
                          aria-label={`${item.title} — ${pos.jobTitle}`}
                          aria-pressed={isActive}
                          onClick={(e) => {
                            e.stopPropagation();
                            onChangeConnectorSide(pos.id, item.side);
                          }}
                          className={
                            isActive
                              ? 'w-5 h-5 inline-flex items-center justify-center rounded-[4px] bg-secondary text-on-secondary cursor-pointer'
                              : 'w-5 h-5 inline-flex items-center justify-center rounded-[4px] text-on-surface-variant hover:bg-surface-container-high hover:text-primary cursor-pointer'
                          }
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            {item.icon}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* Expand/Collapse Branch Button */}
        {hasChildren && (
          <button
            type="button"
            aria-label={isCollapsed ? 'توسيع الفرع' : 'طي الفرع'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleCollapse(pos.id);
            }}
            className="absolute -bottom-3.5 left-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-surface-container-lowest border border-secondary text-secondary shadow-sm flex items-center justify-center font-label text-label-sm hover:bg-secondary hover:text-on-secondary transition-colors z-20 tabular-nums cursor-pointer"
          >
            {isCollapsed ? `+${childCount}` : '−'}
          </button>
        )}
      </article>
    );
  };

  const renderSubtree = (pos: PositionRecord): React.ReactNode => {
    const children = childrenMap.get(pos.id) || [];
    const hasChildren = children.length > 0;
    const isCollapsed = collapsedIds.has(pos.id);

    const rightChildren = children.filter(
      (c) => normalizeConnectorSide(c.connectorSide) === 'right'
    );
    const leftChildren = children.filter(
      (c) => normalizeConnectorSide(c.connectorSide) === 'left'
    );
    const bottomChildren = children.filter(
      (c) => normalizeConnectorSide(c.connectorSide) === 'bottom'
    );

    const hasSideChildren = (rightChildren.length > 0 || leftChildren.length > 0) && !isCollapsed;

    return (
      <div key={pos.id} className="flex flex-col items-center gap-12">
        {hasSideChildren ? (
          // In dir="rtl", column 1 sits on the RIGHT, column 2 is centered directly above bottomChildren, column 3 sits on the LEFT
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-x-10">
            <div className="flex flex-col items-end gap-5">
              {rightChildren.map((child) => renderSubtree(child))}
            </div>
            <div className="shrink-0">{renderCard(pos, hasChildren, children.length)}</div>
            <div className="flex flex-col items-start gap-5">
              {leftChildren.map((child) => renderSubtree(child))}
            </div>
          </div>
        ) : (
          renderCard(pos, hasChildren, children.length)
        )}

        {bottomChildren.length > 0 && !isCollapsed && (
          <div className="flex flex-row items-start justify-center gap-6">
            {bottomChildren.map((child) => renderSubtree(child))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div id="chart-view-container" className="flex-1 min-h-0 relative overflow-hidden flex flex-col">
      {/* Department Focus Banner */}
      {displayMode === 'department-focus' && (
        <div
          id="dept-focus-banner"
          className="shrink-0 bg-secondary-container text-on-secondary-container px-gutter-lg md:px-page-margin py-gutter-sm border-b border-border-subtle flex flex-wrap items-center justify-between gap-gutter-sm"
        >
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              apartment
            </span>
            <span className="font-label text-label-lg">شجرة الإدارة:</span>
            <select
              id="dept-focus-select"
              aria-label="اختر الإدارة للتركيز"
              value={focusDepartment}
              onChange={(e) => onChangeFocusDepartment(e.target.value)}
              className="rounded-[8px] border border-secondary/30 bg-surface-container-lowest text-on-surface font-label text-label-sm py-1 pr-3 pl-8 cursor-pointer"
            >
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <span className="font-body text-body-sm text-on-secondary-container tabular-nums">
              ({allActiveCountInDept} مناصب في هذه الإدارة)
            </span>
          </div>
          <button
            type="button"
            onClick={onExitDeptFocus}
            className="inline-flex items-center gap-1 px-gutter-md py-1.5 rounded-[8px] bg-surface-container-lowest text-secondary border border-secondary/30 font-label text-label-sm hover:bg-surface-container cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_forward
            </span>
            <span>العودة للهيكل الكامل</span>
          </button>
        </div>
      )}

      {/* Pan & Zoom Viewport */}
      <div
        id="chart-viewport"
        ref={viewportRef}
        tabIndex={0}
        aria-label="مساحة المخطط التنظيمي الهرمي من الأعلى إلى الأسفل"
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onWheel={handleViewportWheel}
        className={[
          'chart-viewport-bg flex-1 min-h-0 relative overflow-hidden flex justify-center focus:outline-none',
          isPanning ? 'is-panning' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div
          id="chart-stage"
          ref={stageRef}
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          }}
          className="chart-stage-transform inline-block p-12 relative min-w-max"
        >
          {/* SVG Connectors Layer */}
          <svg
            id="chart-connectors"
            width={svgSize.width}
            height={svgSize.height}
            className="absolute inset-0 pointer-events-none overflow-visible"
            aria-hidden="true"
          >
            {curves.map((curve) => {
              const isSide = curve.side === 'right' || curve.side === 'left';
              const strokeColor = isSide ? '#4C2A85' : '#167D78';
              return (
                <g key={curve.id} data-curve-side={curve.side}>
                  <path
                    d={curve.d}
                    fill="none"
                    stroke={strokeColor}
                    strokeOpacity={isSide ? 0.72 : 0.55}
                    strokeWidth={2}
                    strokeLinecap="round"
                  />
                  <circle
                    cx={curve.startX}
                    cy={curve.startY}
                    r={3}
                    fill={strokeColor}
                    fillOpacity={0.85}
                  />
                  <circle
                    cx={curve.endX}
                    cy={curve.endY}
                    r={3}
                    fill={strokeColor}
                    fillOpacity={0.85}
                  />
                </g>
              );
            })}
          </svg>

          {/* Tree Nodes Layer */}
          <div
            id="chart-tree-root"
            ref={treeRootRef}
            className="relative z-10 flex flex-col gap-12 items-center"
          >
            {filteredPositions.length === 0 ? (
              <div className="p-8 bg-surface-container-lowest border border-border-subtle rounded-xl text-center space-y-3">
                <p className="text-on-surface-variant font-body text-body-md">
                  لا توجد مناصب مطابقة لمعايير البحث أو التصفية الحالية.
                </p>
                {hasActiveFilters && onClearFilters && (
                  <button
                    type="button"
                    onClick={onClearFilters}
                    className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded-[8px] bg-primary text-on-primary hover:bg-secondary font-label text-label-sm transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      filter_alt_off
                    </span>
                    <span>عرض جميع المناصب</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-row items-start justify-center gap-10">
                {roots.map((root) => renderSubtree(root))}
              </div>
            )}
          </div>
        </div>

        {/* Floating Zoom & Navigation Controls */}
        <div
          id="zoom-controls"
          className="fixed bottom-5 left-5 z-20 flex flex-wrap items-center gap-1 bg-surface-container-lowest border border-border-subtle rounded-lg p-1.5 shadow-md"
        >
          <button
            type="button"
            title="تكبير (+)"
            aria-label="تكبير"
            onClick={() => setZoom((z) => Math.min(1.8, z + 0.12))}
            className="w-8 h-8 inline-flex items-center justify-center rounded hover:bg-surface-container text-on-surface cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              zoom_in
            </span>
          </button>
          <span className="px-2 font-mono text-mono-sm text-on-surface-variant tabular-nums min-w-[48px] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            title="تصغير (-)"
            aria-label="تصغير"
            onClick={() => setZoom((z) => Math.max(0.3, z - 0.12))}
            className="w-8 h-8 inline-flex items-center justify-center rounded hover:bg-surface-container text-on-surface cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              zoom_out
            </span>
          </button>
          <div className="w-px h-5 bg-border-subtle mx-0.5" />
          <button
            type="button"
            title="ملاءمة الشاشة"
            aria-label="ملاءمة الشاشة"
            onClick={fitToScreen}
            className="px-2 h-8 inline-flex items-center gap-1 rounded hover:bg-surface-container text-on-surface font-label text-label-sm cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              fit_screen
            </span>
            <span className="hidden sm:inline">ملاءمة</span>
          </button>
          <button
            type="button"
            title="إعادة ضبط العرض (0)"
            aria-label="إعادة ضبط العرض"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="px-2 h-8 inline-flex items-center gap-1 rounded hover:bg-surface-container text-on-surface font-label text-label-sm cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              restart_alt
            </span>
            <span className="hidden sm:inline">إعادة ضبط</span>
          </button>
          <button
            type="button"
            title="إعادة ترتيب البطاقات تلقائياً"
            aria-label="إعادة ترتيب البطاقات تلقائياً"
            onClick={() => {
              onResetLayout();
              setTimeout(fitToScreen, 40);
            }}
            className="px-2 h-8 inline-flex items-center gap-1 rounded hover:bg-surface-container text-secondary font-label text-label-sm cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              grid_view
            </span>
            <span className="hidden sm:inline">إعادة ترتيب</span>
          </button>
        </div>

        {/* Legend: Levels (1-6) + Status Highlights (Acting Orange / Vacant Red) */}
        <div className="absolute bottom-5 right-5 z-10 hidden lg:flex flex-wrap items-center gap-x-3 gap-y-1 bg-surface-container-lowest/95 border border-border-subtle rounded-lg px-gutter-md py-gutter-sm shadow-sm">
          <div className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[#361D5C]" />
            <span className="font-label text-label-sm text-on-surface-variant">م1/م2 موف</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[#0E6B74]" />
            <span className="font-label text-label-sm text-on-surface-variant">م3 زيتي</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-[3px] bg-white border border-[#94A3B8]" />
            <span className="font-label text-label-sm text-on-surface-variant">م4 أبيض</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[#64748B]" />
            <span className="font-label text-label-sm text-on-surface-variant">م5–م6</span>
          </div>
          <div className="w-px h-3.5 bg-border-subtle" />
          <div className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-sm bg-[#FFF4E5] border-2 border-[#F59E0B]" />
            <span className="font-label text-label-sm text-[#9A3412]">مكلف</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-sm bg-[#FEF2F2] border-2 border-[#EF4444]" />
            <span className="font-label text-label-sm text-[#991B1B]">شاغر</span>
          </div>
        </div>
      </div>
    </div>
  );
};
