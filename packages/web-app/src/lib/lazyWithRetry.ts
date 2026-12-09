import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import { importWithChunkRetry } from "./chunkLoad";

/**
 * React.lazy wrapper that reloads the page once when a route/chunk import fails
 * (typical after a deploy when hashed assets rotated).
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
): LazyExoticComponent<T> {
  return lazy(() => importWithChunkRetry(factory));
}
