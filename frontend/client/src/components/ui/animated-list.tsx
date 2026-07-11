"use client";

import React, { ReactElement, ReactNode, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

export interface AnimatedListProps {
  className?: string;
  children: React.ReactNode;
  delay?: number;
  /** Set to true when wrapping table rows (<tr>) to avoid invalid DOM nesting */
  asFragment?: boolean;
}

export const AnimatedList = React.memo(
  ({ className, children, delay = 200, asFragment = false }: AnimatedListProps) => {
    const [index, setIndex] = useState(0);
    const childrenArray = React.Children.toArray(children).filter(
      (child) => React.isValidElement(child)
    );

    // Build a stable key list: prefer element.key, fallback to index-based fallback
    const childKeys = useMemo(
      () => childrenArray.map((c, i) => {
        const el = c as ReactElement;
        return el?.key != null ? String(el.key) : `__animated_fallback_${i}`;
      }),
      [childrenArray]
    );

    // Reset the index (restart reveal) when the children change (keys signature)
    const prevSignatureRef = React.useRef<string | null>(null);
    useEffect(() => {
      const signature = childKeys.join("|");
      if (prevSignatureRef.current !== signature) {
        prevSignatureRef.current = signature;
        setIndex(0);
      }
    }, [childKeys]);

    useEffect(() => {
      if (index < childrenArray.length) {
        const timeout = setTimeout(() => {
          setIndex((prevIndex) => prevIndex + 1);
        }, delay);

        return () => clearTimeout(timeout);
      }
    }, [index, delay, childrenArray.length]);

    const itemsToShow = useMemo(() => childrenArray.slice(0, index), [index, childrenArray]);

    const content = (
      <AnimatePresence>
        {itemsToShow.map((item, idx) => (
          <AnimatedListItem key={childKeys[idx] || idx} asTableRow={asFragment}>
            {item}
          </AnimatedListItem>
        ))}
      </AnimatePresence>
    );

    // When used in tables, render as fragment to avoid invalid DOM nesting
    if (asFragment) {
      return content;
    }

    return (
      <div className={className}>
        {content}
      </div>
    );
  }
);

AnimatedList.displayName = "AnimatedList";

export function AnimatedListItem({ children, asTableRow = false }: { children: ReactNode; asTableRow?: boolean }) {
  const animations = {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
    transition: { type: "spring" as const, stiffness: 200, damping: 25, mass: 0.8 },
  };

  // For table rows, we need to clone the element and apply motion props
  // We can't wrap <tr> in <motion.div> as that's invalid HTML
  if (asTableRow && React.isValidElement(children)) {
    const child = children as ReactElement<{ className?: string }>;
    // Return the child directly with opacity animation via CSS
    return React.cloneElement(child, {
      ...child.props,
      className: `${child.props.className || ''} animate-fade-in`.trim(),
    });
  }

  return (
    <motion.div {...animations}>
      {children}
    </motion.div>
  );
}
