'use client';

import { memo } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  type EdgeProps,
} from 'reactflow';

interface ConditionalEdgeData {
  label?: string;
  condition?: string;
}

export const ConditionalEdge = memo(function ConditionalEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  style,
  markerEnd,
  sourceHandleId,
}: EdgeProps<ConditionalEdgeData>) {
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  // Determine edge color based on source handle (true/false branches)
  const getEdgeColor = () => {
    if (sourceHandleId === 'true') return '#22c55e'; // green-500
    if (sourceHandleId === 'false') return '#ef4444'; // red-500
    return '#6b7280'; // gray-500
  };

  const label = data?.label || (sourceHandleId === 'true' ? 'Yes' : sourceHandleId === 'false' ? 'No' : null);

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          ...style,
          stroke: getEdgeColor(),
          strokeWidth: 2,
        }}
        markerEnd={markerEnd}
      />
      {label && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            className="px-2 py-0.5 bg-background border rounded text-xs font-medium"
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

export default ConditionalEdge;
