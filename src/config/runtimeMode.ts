// ระบุโหมดของ build: true เมื่อ build เป็นเว็บ static (เช่น GitHub Pages)
export const IS_STATIC_HOSTING = import.meta.env.VITE_STATIC_MODE === 'true';
