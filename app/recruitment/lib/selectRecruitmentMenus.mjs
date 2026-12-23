// Only select nodes already returned by the permission-filtered portal API.
export function selectRecruitmentMenus(systems) {
  return systems.flatMap((system) => {
    const isRecruitment = [system.system_code, system.module_code].some(
      (code) => /^recruit(ment)?$/i.test(code?.trim())
    );
    if (isRecruitment) return [system];

    // Legacy systems may use a custom code and contain routes for several modules.
    return selectRecruitmentRoutes(system);
  });
}

function selectRecruitmentRoutes(node) {
  if (node.children?.length) {
    const children = node.children.flatMap(selectRecruitmentRoutes);
    return children.length ? [{ ...node, children }] : [];
  }
  return /^\/recruitment(?:[/?#]|$)/.test(node.href) ? [node] : [];
}
