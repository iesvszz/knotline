import React from 'react';
import { IoArrowUp } from 'react-icons/io5';
import { motion } from 'framer-motion';

export default function ExploreButton({ onClick, className }: { onClick?: () => void; className?: string }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      className={`explore-glass pointer-events-auto inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-medium ${className ?? ''}`}
    >
      <span aria-hidden="true" className="relative z-10 flex items-center justify-center">
        <IoArrowUp />
      </span>
      <span className="relative z-10">Explore Archive</span>
    </motion.button>
  );
}
