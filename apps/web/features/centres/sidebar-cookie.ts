// Remembers whether the sidebar is folded into an icon rail. Read by the
// server layout and written by the sidebar: kept out of the client module so
// the server gets the real string (a "use client" export is only a reference).
export const SIDEBAR_COOKIE = "kozo_sidebar";
