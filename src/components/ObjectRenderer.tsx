import type { ShearObject } from '../types/shear';

interface ObjectRendererProps {
  obj: ShearObject;
  selected: boolean;
  /** Pixel-space drag offset, in inches, applied to the whole object group. */
  dx?: number;
  dy?: number;
}

/**
 * Renders one object as a true SVG path. The object model stores the path in
 * local inches with its bbox starting at (0,0); x/y place the unrotated bbox,
 * scale multiplies from the local origin, and rotation is about the bbox center.
 */
export function ObjectRenderer({ obj, selected, dx = 0, dy = 0 }: ObjectRendererProps) {
  const isDraw = obj.operation === 'draw' || obj.operation === 'score';
  const dragTransform = dx || dy ? `translate(${dx} ${dy})` : undefined;
  const transform =
    `translate(${obj.x} ${obj.y}) ` +
    `scale(${obj.scaleX} ${obj.scaleY}) ` +
    `rotate(${obj.rotation} ${obj.width / 2} ${obj.height / 2})`;

  return (
    <g
      data-object-id={obj.id}
      transform={dragTransform}
      opacity={obj.visible ? 1 : 0.12}
      style={{ pointerEvents: obj.visible ? 'auto' : 'none' }}
    >
      <title>
        {obj.name}
        {obj.locked ? ' (locked)' : ''}
        {' — '}
        {obj.operation}
      </title>
      <g transform={transform}>
        <path
          d={obj.pathData}
          fill={isDraw ? 'none' : obj.color}
          stroke={isDraw ? obj.color : 'none'}
          strokeWidth={isDraw ? 0.015 : 0}
          strokeDasharray={obj.operation === 'score' ? '0.08 0.06' : undefined}
        />
        {selected && (
          <path
            d={obj.pathData}
            fill="none"
            stroke="#22c55e"
            strokeWidth={1.5}
            strokeDasharray="0.08 0.06"
            vectorEffect="non-scaling-stroke"
            style={{ pointerEvents: 'none' }}
          />
        )}
      </g>
    </g>
  );
}