/** The tools of the workbench in the order of the bar; the server keeps the last one. */
export const TOOLS = ['templates', 'text', 'shapes', 'images', 'photos', 'brand', 'table', 'draw', 'layers'] as const
export type Tool = (typeof TOOLS)[number]
