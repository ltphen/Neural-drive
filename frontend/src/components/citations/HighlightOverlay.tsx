'use client';

import { useEffect, useRef, useState } from 'react';
import type { BoundingBox } from './CitationCard';

interface HighlightOverlayProps {
  boxes: BoundingBox[];
  pageWidth: number;
  pageHeight: number;
  currentPage: number;
  containerWidth: number;
  containerHeight: number;
  color?: string;
  opacity?: number;
}

export function HighlightOverlay({
  boxes,
  pageWidth,
  pageHeight,
  currentPage,
  containerWidth,
  containerHeight,
  color = '#6366F1',
  opacity = 0.3,
}: HighlightOverlayProps) {
  const overlayRef = useRef<SVGSVGElement>(null);
  const [animatedBoxes, setAnimatedBoxes] = useState<BoundingBox[]>([]);

  // Filter boxes for current page
  const currentPageBoxes = boxes.filter((box) => box.page === currentPage);

  // Calculate scale factor
  const scaleX = containerWidth / pageWidth;
  const scaleY = containerHeight / pageHeight;

  // Use uniform scaling to maintain aspect ratio
  const scale = Math.min(scaleX, scaleY);

  // Calculate offset to center the page
  const offsetX = (containerWidth - pageWidth * scale) / 2;
  const offsetY = (containerHeight - pageHeight * scale) / 2;

  // Animate boxes appearing
  useEffect(() => {
    setAnimatedBoxes([]);
    const timeouts: NodeJS.Timeout[] = [];

    currentPageBoxes.forEach((box, index) => {
      const timeout = setTimeout(() => {
        setAnimatedBoxes((prev) => [...prev, box]);
      }, index * 100);
      timeouts.push(timeout);
    });

    return () => timeouts.forEach(clearTimeout);
  }, [currentPage, JSON.stringify(currentPageBoxes)]);

  if (currentPageBoxes.length === 0) {
    return null;
  }

  return (
    <svg
      ref={overlayRef}
      className="absolute inset-0 pointer-events-none z-10"
      width={containerWidth}
      height={containerHeight}
    >
      <defs>
        {/* Glow filter for highlighting */}
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2" result="coloredBlur" />
          <feMerge>
            <feMergeNode in="coloredBlur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {animatedBoxes.map((box, index) => {
        const x = offsetX + box.x * scale;
        const y = offsetY + box.y * scale;
        const width = box.width * scale;
        const height = box.height * scale;

        return (
          <g key={`${box.x}-${box.y}-${index}`}>
            {/* Background highlight */}
            <rect
              x={x}
              y={y}
              width={width}
              height={height}
              fill={color}
              fillOpacity={opacity}
              rx={2}
              className="animate-fade-in"
              style={{
                animation: 'fadeIn 0.3s ease-out',
              }}
            />
            {/* Border */}
            <rect
              x={x}
              y={y}
              width={width}
              height={height}
              fill="none"
              stroke={color}
              strokeWidth={2}
              rx={2}
              filter="url(#glow)"
              className="animate-fade-in"
              style={{
                animation: 'fadeIn 0.3s ease-out',
              }}
            />
            {/* Citation number badge */}
            {index === 0 && (
              <g>
                <circle
                  cx={x - 8}
                  cy={y - 8}
                  r={10}
                  fill={color}
                />
                <text
                  x={x - 8}
                  y={y - 4}
                  textAnchor="middle"
                  fill="white"
                  fontSize={10}
                  fontWeight="bold"
                >
                  {index + 1}
                </text>
              </g>
            )}
          </g>
        );
      })}

      <style>{`
        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: scale(0.95);
          }
          to {
            opacity: 1;
            transform: scale(1);
          }
        }
      `}</style>
    </svg>
  );
}

interface MultiPageHighlightProps {
  boxes: BoundingBox[];
  pageWidth: number;
  pageHeight: number;
  containerRef: React.RefObject<HTMLDivElement>;
  color?: string;
}

export function MultiPageHighlight({
  boxes,
  pageWidth,
  pageHeight,
  containerRef,
  color = '#6366F1',
}: MultiPageHighlightProps) {
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    if (!containerRef.current) return;

    const updateSize = () => {
      if (containerRef.current) {
        setContainerSize({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
      }
    };

    updateSize();

    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(containerRef.current);

    return () => resizeObserver.disconnect();
  }, [containerRef]);

  // Detect current page from scroll position
  useEffect(() => {
    if (!containerRef.current) return;

    const handleScroll = () => {
      if (!containerRef.current) return;
      const scrollTop = containerRef.current.scrollTop;
      const pageHeight = containerRef.current.scrollHeight / Math.max(...boxes.map(b => b.page), 1);
      const newPage = Math.floor(scrollTop / pageHeight) + 1;
      setCurrentPage(newPage);
    };

    containerRef.current.addEventListener('scroll', handleScroll);
    return () => containerRef.current?.removeEventListener('scroll', handleScroll);
  }, [containerRef, boxes]);

  if (containerSize.width === 0) return null;

  return (
    <HighlightOverlay
      boxes={boxes}
      pageWidth={pageWidth}
      pageHeight={pageHeight}
      currentPage={currentPage}
      containerWidth={containerSize.width}
      containerHeight={containerSize.height}
      color={color}
    />
  );
}
