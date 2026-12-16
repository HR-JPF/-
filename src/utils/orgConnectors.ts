import { ConnectorSide } from '../types/org';

export interface RectBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

export interface ConnectorGeometry {
  side: ConnectorSide;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  d: string;
}

export const CONNECTOR_SIDE_LABELS: Record<ConnectorSide, string> = {
  bottom: 'من الأسفل (قياسي)',
  right: 'من اليمين (تفرع جانبي يمين)',
  left: 'من اليسار (تفرع جانبي يسار)',
};

export const CONNECTOR_SIDE_SHORT_LABELS: Record<ConnectorSide, string> = {
  bottom: 'أسفل',
  right: 'يمين',
  left: 'يسار',
};

export function normalizeConnectorSide(value: unknown): ConnectorSide {
  if (value === 'right' || value === 'left' || value === 'bottom') {
    return value;
  }
  return 'bottom';
}

export function nextConnectorSide(current?: ConnectorSide): ConnectorSide {
  const normalized = normalizeConnectorSide(current);
  if (normalized === 'bottom') return 'right';
  if (normalized === 'right') return 'left';
  return 'bottom';
}

/**
 * Computes exact SVG wire start/end anchor ports and smooth cubic Bezier path
 * between a parent card and a child card based on the child's chosen connectorSide.
 *
 * - 'bottom': Exits parent bottom-center -> enters child top-center.
 * - 'right': Exits parent right-middle -> enters child left-middle (or top if dragged strictly below).
 * - 'left': Exits parent left-middle -> enters child right-middle (or top if dragged strictly below).
 */
export function buildConnectorGeometry(params: {
  parentRect: RectBox;
  childRect: RectBox;
  stageRect: { left: number; top: number };
  scale: number;
  side?: ConnectorSide;
}): ConnectorGeometry {
  const { parentRect, childRect, stageRect, scale } = params;
  const safeScale = scale > 0 ? scale : 1;
  const side = normalizeConnectorSide(params.side);

  const toStageX = (clientX: number) => (clientX - stageRect.left) / safeScale;
  const toStageY = (clientY: number) => (clientY - stageRect.top) / safeScale;

  if (side === 'right') {
    const startX = toStageX(parentRect.right);
    const startY = toStageY(parentRect.top + parentRect.height / 2);
    // Enter child's left edge if child sits to the right, otherwise nearest horizontal edge
    const childIsOnRight = childRect.left >= parentRect.left + parentRect.width / 2;
    const endX = childIsOnRight ? toStageX(childRect.left) : toStageX(childRect.right);
    const endY = toStageY(childRect.top + childRect.height / 2);

    const horizontalGap = Math.max(28, Math.abs(endX - startX) * 0.5);
    const cp1X = startX + horizontalGap;
    const cp2X = childIsOnRight ? endX - horizontalGap : endX + horizontalGap;

    return {
      side,
      startX,
      startY,
      endX,
      endY,
      d: `M ${startX} ${startY} C ${cp1X} ${startY}, ${cp2X} ${endY}, ${endX} ${endY}`,
    };
  }

  if (side === 'left') {
    const startX = toStageX(parentRect.left);
    const startY = toStageY(parentRect.top + parentRect.height / 2);
    // Enter child's right edge if child sits to the left, otherwise nearest horizontal edge
    const childIsOnLeft = childRect.right <= parentRect.left + parentRect.width / 2;
    const endX = childIsOnLeft ? toStageX(childRect.right) : toStageX(childRect.left);
    const endY = toStageY(childRect.top + childRect.height / 2);

    const horizontalGap = Math.max(28, Math.abs(endX - startX) * 0.5);
    const cp1X = startX - horizontalGap;
    const cp2X = childIsOnLeft ? endX + horizontalGap : endX - horizontalGap;

    return {
      side,
      startX,
      startY,
      endX,
      endY,
      d: `M ${startX} ${startY} C ${cp1X} ${startY}, ${cp2X} ${endY}, ${endX} ${endY}`,
    };
  }

  // Standard top-to-bottom connector
  const startX = toStageX(parentRect.left + parentRect.width / 2);
  const startY = toStageY(parentRect.bottom);
  const endX = toStageX(childRect.left + childRect.width / 2);
  const endY = toStageY(childRect.top);
  const midY = (startY + endY) / 2;

  return {
    side: 'bottom',
    startX,
    startY,
    endX,
    endY,
    d: `M ${startX} ${startY} C ${startX} ${midY}, ${endX} ${midY}, ${endX} ${endY}`,
  };
}
