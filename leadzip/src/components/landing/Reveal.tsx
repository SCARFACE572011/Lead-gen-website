'use client'

import { motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Scroll-triggered reveal with spring physics (natural, weighted entrance —
 * not a linear fade). Content is always in the DOM for SEO; motion only
 * affects opacity/transform.
 *
 * Keep the initial markup identical when the browser prefers reduced motion.
 * CSS shows the content immediately, and Motion disables the spring.
 */
export function Reveal({
  children,
  delay = 0,
  y = 24,
  className,
}: {
  children: ReactNode
  delay?: number
  y?: number
  className?: string
}) {
  const reduceMotion = useReducedMotion()
  return (
    <motion.div
      className={cn('motion-reduce:opacity-100! motion-reduce:transform-none!', className)}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-70px' }}
      transition={
        reduceMotion
          ? { duration: 0 }
          : { type: 'spring', mass: 1, stiffness: 120, damping: 18, delay }
      }
    >
      {children}
    </motion.div>
  )
}
