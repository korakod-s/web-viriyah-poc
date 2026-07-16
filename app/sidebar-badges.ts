export const SIDEBAR_BADGES_REFRESH_EVENT = "viriyah:sidebar-badges-refresh";

export function refreshSidebarBadges() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(SIDEBAR_BADGES_REFRESH_EVENT));
  }
}
