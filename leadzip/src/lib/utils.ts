import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export type DistanceUnit = 'mi' | 'km'

export function formatDistance(distanceMiles: number, unit: DistanceUnit) {
  const distance = unit === 'km' ? distanceMiles * 1.609344 : distanceMiles
  return `${distance.toFixed(1)} ${unit}`
}
