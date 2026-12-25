// MUI theme built from the host (DSH) design tokens. The shell exposes its palette as
// CSS custom properties on <body>, so reading them at runtime keeps the plugin in sync
// with the light/dark appearance switch of the app.
import { createTheme, alpha } from "@mui/material/styles";
import { useEffect, useMemo, useState } from "react";

const LIGHT = {
  "bg-base": "#ffffff",
  "bg-layer-1": "#ffffff",
  "bg-layer-2": "#ffffff",
  "bg-layer-3": "#ffffff",
  "bg-module-platform": "#f9fafb",
  "bg-overlay": "#e9ecf2",
  "label-primary": "#0f1115",
  "label-secondary": "#61666b",
  "label-tertiary": "#81858c",
  "label-caption": "#adb2b8",
  "label-dimmed": "#e1e5ee",
  "border-l1": "#0000000a",
  "border-l2": "#0000001a",
  "border-l3": "#0000001f",
  "border-l4": "#00000029",
  "state-business-primary": "#4176e6",
  "state-success-primary": "#22c55e",
  "state-warn-primary": "#f59e0b",
  "state-error-primary": "#ec1313",
  "state-warn-tertiary": "#fef5e7",
  "state-success-tertiary": "#e6faed",
  link: "#4176e6",
  "interactive-bg-hover": "#2631480f",
  "interactive-bg-active": "#2631481a",
  "button-primary-fill": "#0f1115",
  "button-primary-hover": "#43454a",
  "bg-mask-1": "#0000003d",
  "tooltip-bg": "#2c2c2e",
  "toast-bg": "#353638",
};

const DARK = {
  "bg-base": "#151517",
  "bg-layer-1": "#232324",
  "bg-layer-2": "#2c2c2e",
  "bg-layer-3": "#353638",
  "bg-module-platform": "#353638",
  "bg-overlay": "#61666b",
  "label-primary": "#f9fafb",
  "label-secondary": "#cfd3d6",
  "label-tertiary": "#adb2b8",
  "label-caption": "#81858c",
  "label-dimmed": "#43454a",
  "border-l1": "#ffffff0f",
  "border-l2": "#ffffff1f",
  "border-l3": "#ffffff29",
  "border-l4": "#ffffff33",
  "state-business-primary": "#7aaaff",
  "state-success-primary": "#22c55e",
  "state-warn-primary": "#f59e0b",
  "state-error-primary": "#f25a5a",
  "state-warn-tertiary": "#27241f",
  "state-success-tertiary": "#233c2c",
  link: "#7aaaff",
  "interactive-bg-hover": "#ffffff14",
  "interactive-bg-active": "#ffffff24",
  "button-primary-fill": "#f9fafb",
  "button-primary-hover": "#ebeef2",
  "bg-mask-1": "#00000080",
  "tooltip-bg": "#43454a",
  "toast-bg": "#43454a",
};

const STYLE_TAG_ID = "amadeus-notes-mui-tokens";

/** Injects a tiny stylesheet that mirrors the host tokens as plain variables MUI can use
 *  even when the page is rendered outside the shell (tests, previews). */
function ensureTokenStyles() {
  if (typeof document === "undefined" || !document.head) return;
  if (document.getElementById(STYLE_TAG_ID)) return;
  const light = Object.keys(LIGHT).map((k) => `--an-${k}:${LIGHT[k]};`).join("");
  const dark = Object.keys(DARK).map((k) => `--an-${k}:${DARK[k]};`).join("");
  const tag = document.createElement("style");
  tag.id = STYLE_TAG_ID;
  tag.textContent = `:root{${light}}:root[data-an-dark="true"]{${dark}}`;
  document.head.appendChild(tag);
}

export function readDarkMode() {
  try {
    if (typeof document === "undefined") return false;
    const body = document.body;
    if (body && body.hasAttribute && body.hasAttribute("data-ds-dark-theme")) return true;
    const html = document.documentElement;
    if (html && html.getAttribute) {
      const dt = html.getAttribute("data-theme") || html.getAttribute("data-color-scheme") || "";
      if (/dark/i.test(dt)) return true;
    }
    if (body && typeof getComputedStyle === "function") {
      const bg = String(getComputedStyle(body).backgroundColor || "");
      const m = bg.match(/rgba?\(([^)]+)\)/);
      if (m) {
        const parts = m[1].split(",").map((v) => parseFloat(v));
        if (parts.length >= 3 && parts[3] !== 0) {
          if (parts[0] * 0.299 + parts[1] * 0.587 + parts[2] * 0.114 < 110) return true;
        }
      }
    }
  } catch (e) {}
  return false;
}

function readToken(name, fallback) {
  try {
    if (typeof document === "undefined" || typeof getComputedStyle !== "function") return fallback;
    const v = getComputedStyle(document.body).getPropertyValue("--dsw-alias-" + name).trim();
    return v || fallback;
  } catch (e) {
    return fallback;
  }
}

export function buildTheme(mode) {
  const dark = mode === "dark" || mode === true;
  const paletteMode = dark ? "dark" : "light";
  const F = dark ? DARK : LIGHT;
  const t = (name) => readToken(name, F[name]);

  const primary = t("state-business-primary");
  const success = t("state-success-primary");
  const warning = t("state-warn-primary");
  const error = t("state-error-primary");
  const bgBase = t("bg-base");
  const paper = dark ? t("bg-layer-1") : "#ffffff";
  const inkPrimary = t("label-primary");
  const inkSecondary = t("label-secondary");
  const inkTertiary = t("label-tertiary");
  const inkCaption = t("label-caption");
  const border = t("border-l3");
  const borderStrong = t("border-l4");
  const hover = t("interactive-bg-hover");
  const mask = t("bg-mask-1");

  const custom = {
    dark,
    panel: dark ? "#1f2023" : "#f4f5f7",
    panelRaised: dark ? "#242529" : "#ffffff",
    panelBorder: dark ? "rgba(255,255,255,0.09)" : "rgba(9,30,66,0.14)",
    columnBg: dark ? "#1a1b1e" : "#eef0f3",
    cardShadow: dark ? "0 1px 2px rgba(0,0,0,0.35)" : "0 1px 2px rgba(9,30,66,0.10)",
    cardShadowHover: dark ? "0 6px 16px rgba(0,0,0,0.5)" : "0 4px 12px rgba(9,30,66,0.16)",
    border,
    borderStrong: dark ? "rgba(255,255,255,0.22)" : "rgba(9,30,66,0.25)",
    hover,
    inkPrimary,
    inkSecondary,
    inkTertiary,
    inkCaption,
    mask,
    statusTodo: dark ? "#9aa3b2" : "#6b778c",
    statusInProgress: primary,
    statusReview: warning,
    statusDone: success,
    typeTask: primary,
    typeStory: success,
    typeBug: error,
    priority: {
      lowest: dark ? "#94a3b8" : "#64748b",
      low: dark ? "#38bdf8" : "#0ea5e9",
      medium: warning,
      high: dark ? "#fb923c" : "#f97316",
      highest: error,
    },
    gradient: dark
      ? `linear-gradient(135deg, ${primary}, #8b7cf6)`
      : `linear-gradient(135deg, ${primary}, #6d5df6)`,
    danger: error,
  };

  const theme = createTheme({
    palette: {
      mode: paletteMode,
      primary: { main: primary, contrastText: dark ? "#101114" : "#ffffff" },
      secondary: { main: dark ? "#f9fafb" : "#0f1115", contrastText: dark ? "#101114" : "#ffffff" },
      success: { main: success },
      warning: { main: warning },
      error: { main: error },
      info: { main: primary },
      background: { default: bgBase, paper },
      text: { primary: inkPrimary, secondary: inkSecondary, disabled: inkCaption },
      divider: border,
      action: { hover, selected: t("interactive-bg-active"), active: t("interactive-bg-active") },
      custom,
    },
    shape: { borderRadius: 10 },
    typography: {
      fontFamily: "inherit",
      fontSize: 14,
      h1: { fontSize: 26, fontWeight: 700, lineHeight: 1.25, letterSpacing: "-0.01em" },
      h2: { fontSize: 21, fontWeight: 700, lineHeight: 1.3, letterSpacing: "-0.01em" },
      h3: { fontSize: 17, fontWeight: 650, lineHeight: 1.35 },
      h4: { fontSize: 15, fontWeight: 650, lineHeight: 1.4 },
      h5: { fontSize: 14, fontWeight: 650, lineHeight: 1.4 },
      h6: { fontSize: 13, fontWeight: 650, lineHeight: 1.4 },
      subtitle1: { fontSize: 14, fontWeight: 600, lineHeight: 1.45 },
      subtitle2: { fontSize: 13, fontWeight: 600, lineHeight: 1.4 },
      body1: { fontSize: 14, lineHeight: 1.5 },
      body2: { fontSize: 13, lineHeight: 1.5 },
      caption: { fontSize: 11.5, lineHeight: 1.45 },
      overline: { fontSize: 10.5, fontWeight: 700, letterSpacing: "0.06em", lineHeight: 1.4 },
      button: { textTransform: "none", fontWeight: 600, fontSize: 13 },
    },
    components: {
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: { root: { backgroundImage: "none" } },
      },
      MuiCard: { defaultProps: { elevation: 0 } },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: { borderRadius: 8, whiteSpace: "nowrap", paddingInline: 14 },
          sizeSmall: { paddingInline: 10, fontSize: 12.5, minHeight: 32 },
          containedPrimary: { boxShadow: "0 2px 8px " + alpha(primary, 0.28) },
          outlined: { borderColor: borderStrong },
        },
      },
      MuiIconButton: {
        styleOverrides: { root: { borderRadius: 8 }, sizeSmall: { padding: 6 } },
      },
      MuiTextField: { defaultProps: { size: "small" } },
      MuiFormControl: { defaultProps: { size: "small" } },
      MuiInputBase: {
        styleOverrides: { root: { fontSize: 13 }, input: { "&::placeholder": { color: inkCaption, opacity: 1 } } },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: { borderRadius: 8, backgroundColor: dark ? "rgba(255,255,255,0.02)" : "#ffffff" },
          sizeSmall: { "& .MuiOutlinedInput-input": { paddingTop: 7, paddingBottom: 7 } },
        },
      },
      MuiInputLabel: { styleOverrides: { root: { fontSize: 13 } } },
      MuiSelect: { styleOverrides: { select: { fontSize: 13 } } },
      MuiChip: {
        defaultProps: { size: "small" },
        styleOverrides: {
          root: { borderRadius: 6, fontWeight: 500, fontSize: 11.5, height: 22 },
          label: { paddingInline: 7 },
          outlined: { borderColor: borderStrong },
        },
      },
      MuiTooltip: {
        defaultProps: { arrow: true },
        styleOverrides: {
          tooltip: { fontSize: 11.5, fontWeight: 500, padding: "5px 8px", borderRadius: 7, backgroundColor: t("tooltip-bg") },
        },
      },
      MuiTabs: { styleOverrides: { root: { minHeight: 36 } } },
      MuiTab: {
        styleOverrides: {
          root: {
            minHeight: 36,
            minWidth: 0,
            padding: "6px 14px",
            borderRadius: 9,
            fontWeight: 600,
            fontSize: 13,
            textTransform: "none",
            color: inkSecondary,
            "&.Mui-selected": { color: inkPrimary },
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: { borderRadius: 14, border: "1px solid " + border, boxShadow: "0 24px 64px rgba(0,0,0,.38)" },
        },
      },
      MuiDialogTitle: { styleOverrides: { root: { padding: "14px 20px 10px" } } },
      MuiDialogContent: { styleOverrides: { root: { padding: "8px 20px 8px" } } },
      MuiDialogActions: { styleOverrides: { root: { padding: "10px 20px 14px", gap: 8 } } },
      MuiMenu: {
        styleOverrides: {
          paper: {
            borderRadius: 12,
            border: "1px solid " + border,
            boxShadow: "0 14px 40px rgba(0,0,0,.32)",
            marginTop: 4,
            minWidth: 208,
          },
          list: { padding: 6 },
        },
      },
      MuiMenuItem: {
        styleOverrides: {
          root: {
            borderRadius: 7,
            minHeight: 34,
            fontSize: 13,
            padding: "6px 10px",
            gap: 8,
            "& .MuiSvgIcon-root": { fontSize: 17, color: inkTertiary },
          },
        },
      },
      MuiPopover: { styleOverrides: { paper: { borderRadius: 12, border: "1px solid " + border } } },
      MuiLinearProgress: {
        styleOverrides: { root: { height: 5, borderRadius: 999, backgroundColor: hover }, bar: { borderRadius: 999 } },
      },
      MuiCheckbox: { defaultProps: { size: "small" } },
      MuiTableContainer: { styleOverrides: { root: { overflowX: "auto" } } },
      MuiTable: { defaultProps: { size: "small" } },
      MuiTableCell: {
        styleOverrides: {
          root: { borderColor: border, padding: "8px 10px" },
          sizeSmall: { padding: "8px 10px" },
          head: {
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: "0.045em",
            textTransform: "uppercase",
            color: inkTertiary,
            borderColor: border,
            backgroundColor: dark ? "#1d1e21" : "#f4f5f7",
            whiteSpace: "nowrap",
          },
          body: { fontSize: 13 },
        },
      },
      MuiTableRow: {
        styleOverrides: {
          root: { "&.MuiTableRow-hover:hover": { backgroundColor: hover } },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: { borderRadius: 10, fontSize: 12.5, alignItems: "center", padding: "4px 12px" },
          message: { padding: "6px 0" },
          icon: { fontSize: 18, marginRight: 8, padding: 0 },
        },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            borderColor: borderStrong,
            fontSize: 12.5,
            fontWeight: 600,
            textTransform: "none",
            color: inkSecondary,
            padding: "4px 10px",
            "&.Mui-selected": {
              color: primary,
              backgroundColor: alpha(primary, 0.12),
              borderColor: alpha(primary, 0.4) + " !important",
              "&:hover": { backgroundColor: alpha(primary, 0.18) },
            },
          },
        },
      },
      MuiToggleButtonGroup: {
        styleOverrides: { root: { backgroundColor: dark ? "rgba(255,255,255,0.03)" : "#f4f5f7", borderRadius: 8 } },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: { borderRadius: 10, padding: "8px 10px", "&.Mui-selected": { backgroundColor: alpha(primary, 0.1) } },
        },
      },
      MuiAvatar: {
        styleOverrides: { root: { fontSize: 11, fontWeight: 700, width: 24, height: 24 } },
      },
      MuiSwitch: { defaultProps: { size: "small" } },
      MuiBadge: { styleOverrides: { badge: { fontWeight: 700, fontSize: 10, minWidth: 16, height: 16, padding: "0 4px" } } },
      MuiDivider: { styleOverrides: { root: { borderColor: border } } },
      MuiBackdrop: { styleOverrides: { root: { backgroundColor: mask } } },
      MuiAccordion: { styleOverrides: { root: { backgroundImage: "none", border: "1px solid " + border, borderRadius: "12px !important", "&::before": { display: "none" } } } },
    },
  });

  return theme;
}

/** Subscribes to the shell's appearance switch and returns the matching MUI theme. */
export function useAppTheme() {
  const [mode, setMode] = useState(readDarkMode);
  useEffect(() => {
    ensureTokenStyles();
    if (typeof document === "undefined") return undefined;
    if (document.documentElement) document.documentElement.setAttribute("data-an-dark", readDarkMode() ? "true" : "false");
    setMode(readDarkMode());
    if (!document.body || typeof MutationObserver === "undefined") return undefined;
    const obs = new MutationObserver(() => {
      const next = readDarkMode();
      if (document.documentElement) document.documentElement.setAttribute("data-an-dark", next ? "true" : "false");
      setMode((prev) => (prev === next ? prev : next));
    });
    obs.observe(document.body, { attributes: true, attributeFilter: ["data-ds-dark-theme", "class", "style"] });
    return () => obs.disconnect();
  }, []);
  const theme = useMemo(() => buildTheme(mode), [mode]);
  return theme;
}
