const flattenNavItems = (navItems, parentGroup) => {
  let flattenedItems = [];

  navItems.forEach((navItem) => {
    const currentGroup = parentGroup ? `${parentGroup}-${navItem.title}` : navItem.title;
    const groupArray = currentGroup.split('-');

    flattenedItems.push({
      title: navItem.title,
      path: navItem.path,
      group: groupArray.length > 2 ? `${groupArray[0]}.${groupArray[1]}` : groupArray[0],
    });

    if (navItem.children) {
      flattenedItems = flattenedItems.concat(flattenNavItems(navItem.children, currentGroup));
    }
  });
  return flattenedItems;
};

export function flattenNavSections(navSections) {
  return navSections.flatMap((navSection) =>
    flattenNavItems(navSection.items, navSection.subheader)
  );
}

// ----------------------------------------------------------------------

// Saring data navigasi dengan aturan yang sama dengan NavSection (port dari HIBRO):
// - section: checkPermissions(allowedRoles, permissionKey)
// - item/children: checkPermissions(allowedRoles, permissionKey, permissionKeys)
// Dipakai untuk live search (⌘K) agar hanya menu yang boleh diakses user.
export function filterNavSectionsByPermissions(navSections, checkPermissions) {
  if (!checkPermissions || !Array.isArray(navSections)) return navSections ?? [];

  const filterItems = (items) =>
    items
      .filter(
        (item) => !checkPermissions(item.allowedRoles, item.permissionKey, item.permissionKeys)
      )
      .map((item) => (item.children ? { ...item, children: filterItems(item.children) } : item));

  return navSections
    .filter((section) => !checkPermissions(section.allowedRoles, section.permissionKey))
    .map((section) => ({ ...section, items: filterItems(section.items ?? []) }))
    .filter((section) => section.items.length > 0);
}

// ----------------------------------------------------------------------

export function applyFilter({ inputData, query }) {
  if (!query) return inputData;

  return inputData.filter(({ title, path, group }) =>
    [title, path, group].some((field) => field?.toLowerCase().includes(query.toLowerCase()))
  );
}
