/** The id of a sidebar group's section on the docs index, for breadcrumbs. */
export const sectionId = (group: string): string =>
  group
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '');
