// Asset module declarations for Vite's static import handling.
// This file MUST remain free of any top-level `import` or `export` statements
// so TypeScript treats it as an ambient script (global scope), not an ES module.
// If it became a module, `declare module '*.png'` would be locally scoped and
// would NOT resolve imports in other files.

declare module '*.png' {
  /** Vite transforms PNG imports into a data-URI or hashed URL string. */
  const src: string;
  export default src;
}

declare module '*.jpg' {
  const src: string;
  export default src;
}

declare module '*.jpeg' {
  const src: string;
  export default src;
}

declare module '*.svg' {
  const src: string;
  export default src;
}

declare module '*.webp' {
  const src: string;
  export default src;
}
