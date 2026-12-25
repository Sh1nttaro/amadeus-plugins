// «С телефоном» dialog: toggles the LAN mobile bridge (lib/mobile.js) and shows
// the token link with a QR code. The phone opens the very same page (mobile/
// shell + this bundle), so all it needs is any address from the list.
import { useEffect, useMemo, useState } from "react";
import { alpha, useTheme } from "@mui/material/styles";
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  IconButton, LinearProgress, Paper, Switch, TextField, Tooltip, Typography,
} from "@mui/material";
import PhoneAndroidRounded from "@mui/icons-material/PhoneAndroidRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import ContentCopyRounded from "@mui/icons-material/ContentCopyRounded";
import CheckRounded from "@mui/icons-material/CheckRounded";
import RefreshRounded from "@mui/icons-material/RefreshRounded";
import WifiRounded from "@mui/icons-material/WifiRounded";
import PublicRounded from "@mui/icons-material/PublicRounded";
import qrcode from "qrcode-generator";
import { API_MOBILE } from "./constants.js";
import { getJson, post, errorText } from "./api.js";

function QrCode({ text }) {
  const modules = useMemo(() => {
    try {
      const qr = qrcode(0, "M");
      qr.addData(text);
      qr.make();
      const count = qr.getModuleCount();
      const cells = [];
      for (let row = 0; row < count; row += 1) {
        for (let col = 0; col < count; col += 1) {
          if (qr.isDark(row, col)) cells.push([col, row]);
        }
      }
      return { count, cells };
    } catch (e) {
      return null;
    }
  }, [text]);
  if (!modules) return null;
  return (
    <Box
      component="svg"
      role="img"
      aria-label="QR-код для подключения телефона"
      viewBox={"0 0 " + modules.count + " " + modules.count}
      sx={{
        width: 168,
        height: 168,
        display: "block",
        flex: "none",
        borderRadius: "10px",
        bgcolor: "#fff",
        p: "8px",
        boxSizing: "content-box",
        border: "1px solid",
        borderColor: "custom.panelBorder",
      }}
    >
      {modules.cells.map(([col, row]) => (
        <rect key={col + ":" + row} x={col} y={row} width="1" height="1" fill="#0f1115" />
      ))}
    </Box>
  );
}

function copyText(value) {
  if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(value);
  }
  return Promise.resolve().then(() => {
    const area = document.createElement("textarea");
    area.value = value;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try { if (document.execCommand) document.execCommand("copy"); } catch (e) { /* ignore */ }
    document.body.removeChild(area);
  });
}

function CopyLinkButton({ url }) {
  const [copied, setCopied] = useState(false);
  function copy() {
    copyText(url).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }).catch(() => {});
  }
  return (
    <Tooltip title={copied ? "Скопировано" : "Скопировать ссылку"}>
      <IconButton
        size="small"
        aria-label="Скопировать ссылку"
        onClick={copy}
        sx={{ color: copied ? "success.main" : "text.secondary", flex: "none" }}
      >
        {copied ? <CheckRounded sx={{ fontSize: 17 }} /> : <ContentCopyRounded sx={{ fontSize: 17 }} />}
      </IconButton>
    </Tooltip>
  );
}

function AddressRow({ item }) {
  const isTailscale = item.label === "Tailscale";
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: "6px", minWidth: 0 }}>
      <Box
        component="span"
        sx={{
          display: "inline-flex",
          alignItems: "center",
          gap: "4px",
          flex: "none",
          height: 20,
          px: "6px",
          borderRadius: "5px",
          bgcolor: "custom.hover",
          color: "text.secondary",
          fontSize: 10.5,
          fontWeight: 700,
        }}
      >
        {isTailscale ? <PublicRounded sx={{ fontSize: 12 }} /> : <WifiRounded sx={{ fontSize: 12 }} />}
        {item.label}
      </Box>
      <Box
        component="span"
        title={item.url}
        sx={{
          flex: 1,
          minWidth: 0,
          wordBreak: "break-all",
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
          fontSize: 11,
          lineHeight: 1.35,
          color: "text.primary",
        }}
      >
        {item.url}
      </Box>
      <CopyLinkButton url={item.url} />
    </Box>
  );
}

function BridgeDetails({ status, busy, port, setPort, onOp, onApplyPort }) {
  const urls = status.urls || [];
  const activeUrl = urls.length ? urls[0].url : "";
  const portDirty = port.trim() !== String(status.port);
  return (
    <>
      <Box sx={{ display: "flex", gap: "14px", alignItems: "center", flexWrap: { xs: "wrap", sm: "nowrap" } }}>
        <QrCode text={activeUrl} />
        <Typography sx={{ fontSize: 12, color: "text.secondary", lineHeight: 1.5, minWidth: 0, flex: "1 1 140px" }}>
          Наведи камеру телефона или открой ссылку в его браузере — страницу можно добавить на главный экран.
        </Typography>
      </Box>

      {urls.length ? (
        <Box sx={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          {urls.map((item) => <AddressRow key={item.ip} item={item} />)}
        </Box>
      ) : (
        <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
          Сетевых адресов не найдено — подключи Wi‑Fi или Tailscale на ПК.
        </Typography>
      )}

      <Box sx={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
        <TextField
          size="small"
          label="Порт"
          value={port}
          onChange={(e) => setPort(e.target.value.replace(/[^0-9]/g, "").slice(0, 5))}
          onKeyDown={(e) => { if (e.key === "Enter") onApplyPort(); }}
          slotProps={{ htmlInput: { "aria-label": "Порт мобильного доступа", inputMode: "numeric" } }}
          sx={{ width: 104, "& .MuiInputBase-input": { fontSize: 13 } }}
        />
        <Button
          size="small"
          variant="outlined"
          disabled={!!busy || !portDirty || !port.trim()}
          onClick={onApplyPort}
          sx={{ height: 34 }}
        >
          Применить
        </Button>
        <Box sx={{ flex: 1 }} />
        <Button
          size="small"
          variant="outlined"
          startIcon={<RefreshRounded sx={{ fontSize: 15 }} />}
          disabled={!!busy}
          onClick={() => onOp("rotate")}
          sx={{ height: 34 }}
        >
          Пересоздать токен
        </Button>
      </Box>
      {busy === "rotate" || busy === "port" ? <LinearProgress sx={{ height: 2, borderRadius: 1 }} /> : null}

      <Box
        sx={{
          p: "10px 12px",
          borderRadius: "10px",
          border: "1px solid",
          borderColor: "custom.panelBorder",
          bgcolor: "custom.panel",
        }}
      >
        <Typography sx={{ fontSize: 12, color: "text.secondary", lineHeight: 1.5 }}>
          <b>Дома</b> — Wi‑Fi с ПК, адрес «Локальная сеть». <b>Вне дома</b> — поставь Tailscale на ПК и телефон:
          адрес «Tailscale» появится в списке и работает через шифрованный туннель. Ссылка живёт, пока
          запущен DSH; «Пересоздать токен» отключает старые ссылки.
        </Typography>
      </Box>
    </>
  );
}

export function MobileDialog({ open, onClose }) {
  const theme = useTheme();
  const primary = theme.palette.primary.main;
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [port, setPort] = useState("");

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    setLoading(true);
    setError("");
    getJson(API_MOBILE).then((d) => {
      if (!alive) return;
      setStatus(d);
      setPort(String(d.port || ""));
      setLoading(false);
    }).catch((e) => {
      if (!alive) return;
      setError(errorText(e));
      setLoading(false);
    });
    return () => { alive = false; };
  }, [open]);

  function run(op, extra) {
    if (busy) return;
    setBusy(op);
    setError("");
    post(API_MOBILE, Object.assign({ op }, extra || {})).then((d) => {
      setStatus(d);
      setPort(String(d.port || ""));
      setBusy("");
    }).catch((e) => {
      setError(errorText(e));
      setBusy("");
    });
  }

  function applyPort() {
    if (!status || String(status.port) === port.trim()) return;
    run("port", { port: Number(port.trim()) });
  }

  const on = !!(status && status.enabled);
  const running = !!(status && status.running);
  const message = error || (status && status.error) || "";

  return (
    <Dialog
      open={open}
      fullWidth
      maxWidth="xs"
      onClose={() => { if (!busy) onClose(); }}
      aria-labelledby="an-mobile-dialog-title"
      slotProps={{ paper: { sx: { maxHeight: "92vh", bgcolor: "background.paper" } } }}
    >
      <DialogTitle id="an-mobile-dialog-title" sx={{ display: "flex", alignItems: "center", gap: "10px", pb: "10px" }}>
        <Box
          sx={{
            width: 28,
            height: 28,
            borderRadius: "8px",
            flex: "none",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            bgcolor: alpha(primary, 0.12),
            color: "primary.main",
          }}
        >
          <PhoneAndroidRounded sx={{ fontSize: 18 }} />
        </Box>
        <Box component="span" sx={{ fontWeight: 750, fontSize: 16, flex: 1, letterSpacing: "-0.01em" }}>
          С телефоном
        </Box>
        <IconButton size="small" aria-label="Закрыть" onClick={onClose} disabled={!!busy} sx={{ color: "text.secondary" }}>
          <CloseRounded sx={{ fontSize: 20 }} />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers sx={{ display: "flex", flexDirection: "column", gap: "12px", py: "14px" }}>
        {loading && !status ? (
          <Box sx={{ py: 4, display: "flex", justifyContent: "center" }}>
            <CircularProgress size={20} thickness={5} />
          </Box>
        ) : (
          <>
            <Paper
              variant="outlined"
              sx={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                p: "10px 12px",
                borderRadius: "10px",
                borderColor: on ? alpha(primary, 0.4) : "custom.panelBorder",
                bgcolor: on ? alpha(primary, 0.06) : "custom.panel",
                boxShadow: "none",
              }}
            >
              <Switch
                checked={on}
                disabled={!!busy || !status}
                onChange={(e) => run(e.target.checked ? "enable" : "disable")}
                slotProps={{ input: { "aria-label": "Доступ с телефона" } }}
              />
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography sx={{ fontSize: 13.5, fontWeight: 700 }}>Доступ с телефона</Typography>
                <Typography sx={{ fontSize: 12, color: "text.secondary", lineHeight: 1.4 }}>
                  Задачи и виджеты в браузере телефона — те же данные, что в DSH.
                </Typography>
              </Box>
              {busy === "enable" || busy === "disable" ? <CircularProgress size={16} thickness={5} /> : null}
            </Paper>

            {message ? <Alert severity="error">{message}</Alert> : null}

            {on && running ? (
              <BridgeDetails status={status} busy={busy} port={port} setPort={setPort} onOp={run} onApplyPort={applyPort} />
            ) : on ? (
              <Alert severity="info">Мост включён, но сервер не запущен{status && status.error ? ": " + status.error : "."}</Alert>
            ) : (
              <Typography sx={{ fontSize: 12.5, color: "text.secondary", lineHeight: 1.5 }}>
                Включи переключатель — появится ссылка и QR-код для телефона. Порт по умолчанию 19390;
                данные остаются в DSH.
              </Typography>
            )}
          </>
        )}
      </DialogContent>

      <DialogActions sx={{ px: "20px", py: "12px" }}>
        <Button size="small" onClick={onClose} sx={{ color: "text.secondary" }}>
          Готово
        </Button>
      </DialogActions>
    </Dialog>
  );
}
