import type { ReactNode, PointerEventHandler } from 'react';
import { g as MotionG } from 'motion/react-m';

interface AnimatedFabricPieceProps {
  className: string;
  isDragging: boolean;
  isPendingDelete: boolean;
  isEntering: boolean;
  enterOrder: number;
  reduceMotion: boolean;
  onPointerDown: PointerEventHandler<SVGGElement>;
  children: ReactNode;
}

export function AnimatedFabricPiece({
  className,
  isDragging,
  isPendingDelete,
  isEntering,
  enterOrder,
  reduceMotion,
  onPointerDown,
  children,
}: AnimatedFabricPieceProps) {
  const spring = reduceMotion
    ? { duration:0 }
    : { type:'spring' as const, stiffness:420, damping:21, mass:0.62 };

  return (
    <MotionG
      className={className}
      initial={isEntering && !reduceMotion ? { opacity:0, scale:0.9, y:-10 } : false}
      animate={{
        opacity:isPendingDelete ? 0.48 : 1,
        scale:isDragging && !reduceMotion ? 1.05 : 1,
        y:0,
        filter:isDragging && !reduceMotion
          ? 'drop-shadow(0px 12px 14px rgba(20, 24, 45, 0.44))'
          : 'drop-shadow(0px 0px 0px rgba(20, 24, 45, 0))',
      }}
      whileHover={!reduceMotion && !isDragging ? { scale:1.012 } : undefined}
      transition={{
        scale:spring,
        y:reduceMotion ? { duration:0 } : {
          ...spring,
          delay:isEntering ? Math.min(enterOrder, 12) * 0.045 : 0,
        },
        opacity:reduceMotion ? { duration:0 } : { duration:0.18 },
        filter:reduceMotion ? { duration:0 } : { duration:isDragging ? 0.14 : 0.22 },
      }}
      style={{ transformBox:'fill-box', transformOrigin:'center' }}
      onPointerDown={onPointerDown}
    >
      {children}
    </MotionG>
  );
}
