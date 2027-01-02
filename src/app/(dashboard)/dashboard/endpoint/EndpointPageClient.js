"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import PropTypes from "prop-types";
import { Card, Button, Input, Modal, CardSkeleton, Toggle, ConfirmModal } from "@/shared/components";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import {
  TUNNEL_BENEFITS,
  TUNNEL_PING_INTERVAL_MS,
  TUNNEL_PING_MAX_MS,
  STATUS_POLL_FAST_MS,
  REACHABLE_MISS_THRESHOLD,
  CLIENT_PING_FAST_MS,
} from "./endpointConstants";
import { clientPingUrl, clientPingAny } from "./endpointPing";
import useSettingsStore from "@/store/settingsStore";
import StatusAlert from "./components/StatusAlert";
import EpIcon from "./components/EpIcon";
import Tooltip from "./components/Tooltip";
import SecurityWarning from "./components/SecurityWarning";
import { KEY_ACCESS_UNRESTRICTED } from "@/shared/constants/keyAccess.js";
import KeyAccessControls from "./components/KeyAccessControls";
import { keyEditPatch } from "./components/keyAccessDraft";
import styles from "./components/KeyEditor.module.css";
import KeyLimitFields, { limitFormFromKey, limitFormError, limitPayloadFromForm } from "./components/KeyLimitFields";
import { KeyLimitBadge, LiveQuotaUsage } from "./components/KeyLimitStatus";
import { API_KEY_NAME_MAX_LENGTH, API_KEY_NOTE_MAX_LENGTH } from "@/shared/constants/apiKeys.js";
export default function APIPageClient({ machineId }) {
  const [keys, setKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [newKeyLimits, setNewKeyLimits] = useState(() => limitFormFromKey(null));
  const [newKeyAccess, setNewKeyAccess] = useState(KEY_ACCESS_UNRESTRICTED);
  const [createStep, setCreateStep] = useState(0);
  const [createError, setCreateError] = useState("");
  const [createdKey, setCreatedKey] = useState(null);
  const [savingKey, setSavingKey] = useState(false);
  const [editAccess, setEditAccess] = useState(KEY_ACCESS_UNRESTRICTED);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmState, setConfirmState] = useState(null);
  const [editKey, setEditKey] = useState(null);
  const [editName, setEditName] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editError, setEditError] = useState("");
  const [editLimits, setEditLimits] = useState(() => limitFormFromKey(null));

  const [requireApiKey, setRequireApiKey] = useState(false);
  const [requireLogin, setRequireLogin] = useState(true);
  const [hasPassword, setHasPassword] = useState(true);
 const [tunnelDashboardAccess, setTunnelDashboardAccess] = useState(false);

 // Cloudflare Tunnel state
  const [tunnelChecking, setTunnelChecking] = useState(true);
  const [tunnelEnabled, setTunnelEnabled] = useState(false);
  const [tunnelReachable, setTunnelReachable] = useState(false);
  const [tunnelUrl, setTunnelUrl] = useState("");
  const [tunnelPublicUrl, setTunnelPublicUrl] = useState("");
  const [tunnelLoading, setTunnelLoading] = useState(false);
  const [tunnelProgress, setTunnelProgress] = useState("");
  const [tunnelStatus, setTunnelStatus] = useState(null);
  const [showEnableTunnelModal, setShowEnableTunnelModal] = useState(false);
  const [showDisableTunnelModal, setShowDisableTunnelModal] = useState(false);

  // Tailscale state
  const [tsEnabled, setTsEnabled] = useState(false);
  const [tsReachable, setTsReachable] = useState(false);
  const [tsUrl, setTsUrl] = useState("");
  const [tsLoading, setTsLoading] = useState(false);
  const [tsProgress, setTsProgress] = useState("");
  const [tsStatus, setTsStatus] = useState(null);
  const [tsAuthUrl, setTsAuthUrl] = useState("");
  const [tsAuthLabel, setTsAuthLabel] = useState("");
  const [tsInstalled, setTsInstalled] = useState(null); // null=checking, true/false
  const [tsInstalling, setTsInstalling] = useState(false);
  const [tsInstallLog, setTsInstallLog] = useState([]);
  const [tsSudoPassword, setTsSudoPassword] = useState("");
  const [tsConnecting, setTsConnecting] = useState(false);
  const [showTsModal, setShowTsModal] = useState(false);
  const [showDisableTsModal, setShowDisableTsModal] = useState(false);
  const tsLogRef = useRef(null);

  // Debounce reachable=false: server may briefly return false during background refresh.
  // Only flip UI to "reconnecting" after N consecutive misses to avoid spinner flicker.
  const tunnelMissRef = useRef(0);
  const tsMissRef = useRef(0);
  // Browser-side reachable cache (independent of backend DNS quirks)
  const tunnelClientReachableRef = useRef(false);
  const tsClientReachableRef = useRef(false);
  // Track whether reachable=true was ever observed in this session.
  // Distinguishes "Checking..." (initial cold cache) from "Reconnecting..." (lost connection).
  const tunnelEverReachableRef = useRef(false);
  const tsEverReachableRef = useRef(false);
  const [tunnelEverReachable, setTunnelEverReachable] = useState(false);
  const [tsEverReachable, setTsEverReachable] = useState(false);

  // API key visibility toggle state
  const [visibleKeys, setVisibleKeys] = useState(new Set());

  // Client-side local/remote detection (UI hint only, not a security gate)
  const [isRemoteHost, setIsRemoteHost] = useState(false);
  useEffect(() => {
    if (typeof window !== "undefined")
      setIsRemoteHost(!["localhost", "127.0.0.1", "::1"].includes(window.location.hostname));
  }, []);

  const { copied, copy } = useCopyToClipboard();

  // Security gate: block remote exposure while dashboard uses default password or login is off.
  const isLoginUnsafe = !requireLogin || !hasPassword;
  const unsafeReason = !requireLogin
    ? "Enable \"Require login\" and set a custom password before activating the tunnel."
    : "Change the default dashboard password before activating the tunnel.";

  // Auto-scroll install log
  useEffect(() => {
    if (tsLogRef.current) tsLogRef.current.scrollTop = tsLogRef.current.scrollHeight;
  }, [tsInstallLog]);

  useEffect(() => {
    fetchData({ provisionDefault: true });
    loadSettings();
  }, []);

  // Status poll: only while degraded (not yet reachable). Stop once healthy to avoid spam.
  // Visibility re-check: refresh once when tab becomes visible.
  useEffect(() => {
    const anyEnabled = tunnelEnabled || tsEnabled;
    if (!anyEnabled) return;
    const tunnelHealthy = !tunnelEnabled || tunnelReachable;
    const tsHealthy = !tsEnabled || tsReachable;
    const allHealthy = tunnelHealthy && tsHealthy;
    const onVisible = () => { if (!document.hidden) syncTunnelStatus(); };
    document.addEventListener("visibilitychange", onVisible);
    if (allHealthy) return () => document.removeEventListener("visibilitychange", onVisible);
    const timer = setInterval(() => { if (!document.hidden) syncTunnelStatus(); }, STATUS_POLL_FAST_MS);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [tunnelEnabled, tsEnabled, tunnelReachable, tsReachable]);

  // Browser-side periodic ping: probes tunnel/tailscale URLs directly so UI stays
  // "reachable" even when backend DNS (1.1.1.1) hiccups on *.ts.net or *.trycloudflare.com.
  // Adaptive: slow when healthy, fast when degraded; pause when tab hidden.
  useEffect(() => {
    const probeBoth = async () => {
      if (document.hidden) return;
      if (tunnelEnabled && (tunnelUrl || tunnelPublicUrl)) {
        const ok = await clientPingAny(tunnelPublicUrl, tunnelUrl);
        tunnelClientReachableRef.current = ok;
        if (ok) { tunnelMissRef.current = 0; setTunnelReachable(true); if (!tunnelEverReachableRef.current) { tunnelEverReachableRef.current = true; setTunnelEverReachable(true); } }
        else { tunnelMissRef.current += 1; if (tunnelMissRef.current >= REACHABLE_MISS_THRESHOLD) setTunnelReachable(false); }
      } else {
        tunnelClientReachableRef.current = false;
      }
      if (tsEnabled && tsUrl) {
        const ok = await clientPingUrl(tsUrl);
        tsClientReachableRef.current = ok;
        if (ok) { tsMissRef.current = 0; setTsReachable(true); if (!tsEverReachableRef.current) { tsEverReachableRef.current = true; setTsEverReachable(true); } }
        else { tsMissRef.current += 1; if (tsMissRef.current >= REACHABLE_MISS_THRESHOLD) setTsReachable(false); }
      } else {
        tsClientReachableRef.current = false;
      }
    };
    const anyEnabled = (tunnelEnabled && (tunnelUrl || tunnelPublicUrl)) || (tsEnabled && tsUrl);
    if (!anyEnabled) return;
    probeBoth();
    const tunnelHealthy = !tunnelEnabled || tunnelReachable;
    const tsHealthy = !tsEnabled || tsReachable;
    if (tunnelHealthy && tsHealthy) return;
    const id = setInterval(probeBoth, CLIENT_PING_FAST_MS);
    return () => clearInterval(id);
  }, [tunnelEnabled, tunnelUrl, tunnelPublicUrl, tsEnabled, tsUrl, tunnelReachable, tsReachable]);

  // Client-side reachable only (server no longer probes; watchdog handles backend health).
  // Miss-debounce: only flip to false after N consecutive misses.
  const updateReachable = useCallback((_unused, clientRef, missRef, setter, everRef, everSetter) => {
    const reachable = clientRef.current;
    if (reachable) {
      missRef.current = 0;
      setter(true);
      if (!everRef.current) {
        everRef.current = true;
        everSetter(true);
      }
    } else {
      missRef.current += 1;
      if (missRef.current >= REACHABLE_MISS_THRESHOLD) setter(false);
    }
  }, []);

  // Trust user intent (settingsEnabled): UI stays "enabled" while watchdog restarts process
  const syncTunnelStatus = async () => {
    try {
      const statusRes = await fetch("/api/tunnel/status", { cache: "no-store" });
      if (!statusRes.ok) return;
      const data = await statusRes.json();
      const tEnabled = data.tunnel?.settingsEnabled ?? data.tunnel?.enabled ?? false;
      const tUrl = data.tunnel?.tunnelUrl || "";
      setTunnelUrl(tUrl);
      setTunnelPublicUrl(data.tunnel?.publicUrl || "");
      setTunnelEnabled(tEnabled);
      updateReachable(null, tunnelClientReachableRef, tunnelMissRef, setTunnelReachable, tunnelEverReachableRef, setTunnelEverReachable);

      const tsEn = data.tailscale?.settingsEnabled ?? data.tailscale?.enabled ?? false;
      const tsUrlVal = data.tailscale?.tunnelUrl || "";
      setTsUrl(tsUrlVal);
      setTsEnabled(tsEn);
      updateReachable(null, tsClientReachableRef, tsMissRef, setTsReachable, tsEverReachableRef, setTsEverReachable);
    } catch { /* ignore poll errors */ }
  };

  const loadSettings = async () => {
    setTunnelChecking(true);
    try {
      const [settingsData, statusRes] = await Promise.all([
        useSettingsStore.getState().fetchSettings(),
        fetch("/api/tunnel/status", { cache: "no-store" })
      ]);
      if (settingsData) {
        setRequireApiKey(settingsData.requireApiKey || false);
        setRequireLogin(settingsData.requireLogin !== false);
        setHasPassword(settingsData.hasPassword || false);
        setTunnelDashboardAccess(settingsData.tunnelDashboardAccess || false);
      }
      if (statusRes.ok) {
        const data = await statusRes.json();
        const tEnabled = data.tunnel?.settingsEnabled ?? data.tunnel?.enabled ?? false;
        const tUrl = data.tunnel?.tunnelUrl || "";
        setTunnelUrl(tUrl);
        setTunnelPublicUrl(data.tunnel?.publicUrl || "");
        setTunnelEnabled(tEnabled);
        updateReachable(null, tunnelClientReachableRef, tunnelMissRef, setTunnelReachable, tunnelEverReachableRef, setTunnelEverReachable);

        const tsEn = data.tailscale?.settingsEnabled ?? data.tailscale?.enabled ?? false;
        const tsUrlVal = data.tailscale?.tunnelUrl || "";
        setTsUrl(tsUrlVal);
        setTsEnabled(tsEn);
        updateReachable(null, tsClientReachableRef, tsMissRef, setTsReachable, tsEverReachableRef, setTsEverReachable);
      }
    } catch (error) {
      console.log("Error loading settings:", error);
    } finally {
      setTunnelChecking(false);
    }
  };

  const handleTunnelDashboardAccess = async (value) => {
    try {
      const updated = await useSettingsStore.getState().patchSettings({ tunnelDashboardAccess: value });
      if (updated) setTunnelDashboardAccess(value);
    } catch (error) {
      console.log("Error updating tunnelDashboardAccess:", error);
    }
  };

  const handleRequireApiKey = async (value) => {
    try {
      const updated = await useSettingsStore.getState().patchSettings({ requireApiKey: value });
      if (updated) setRequireApiKey(value);
    } catch (error) {
      console.log("Error updating requireApiKey:", error);
    }
  };

  const fetchData = async ({ provisionDefault = false } = {}) => {
    try {
      const fetchKeys = async () => {
        const res = await fetch("/api/keys");
        if (!res.ok) throw new Error("Failed to load API keys");
        const data = await res.json();
        if (!Array.isArray(data.keys)) throw new Error("Invalid API key list");
        return data.keys;
      };

      let existing = await fetchKeys();
      // Auto-provision a default key for first-time users so the endpoint works out of the box.
      if (provisionDefault && existing.length === 0) {
        try {
          const createRes = await fetch("/api/keys", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: "Default Key" }),
          });
          if (createRes.ok) existing = await fetchKeys();
        } catch { /* fall through to empty render */ }
      }
      setKeys(existing);
    } catch (error) {
      console.log("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  };

  // u2500u2500u2500 Cloudflare Tunnel handlers
  // Ping tunnel health until reachable. Race multiple URLs (shortlink + direct) — 1 OK is enough.
  const pingTunnelHealth = async (...urls) => {
    setTunnelLoading(true);
    setTunnelProgress("Waiting for tunnel ready...");
    const targets = urls.filter(Boolean).map((u) => `${u}/api/health`);
    const start = Date.now();
    while (Date.now() - start < TUNNEL_PING_MAX_MS) {
      await new Promise((r) => setTimeout(r, TUNNEL_PING_INTERVAL_MS));
      const ok = await Promise.any(targets.map(async (h) => {
        const p = await fetch(h, { mode: "cors", cache: "no-store" });
        if (p.ok) return true;
        throw new Error("not ready");
      })).catch(() => false);
      if (ok) {
        setTunnelEnabled(true);
        setTunnelLoading(false);
        setTunnelProgress("");
        return true;
      }
      // Every 5 pings (~10s), check if backend process still alive
      if ((Date.now() - start) % 10000 < TUNNEL_PING_INTERVAL_MS) {
        try {
          const statusRes = await fetch("/api/tunnel/status");
          if (statusRes.ok) {
            const status = await statusRes.json();
            if (!status.tunnel?.enabled) {
              setTunnelStatus({ type: "error", message: "Tunnel process stopped unexpectedly." });
              setTunnelLoading(false);
              setTunnelProgress("");
              return false;
            }
          }
        } catch { /* ignore */ }
      }
    }
    setTunnelStatus({ type: "error", message: "Tunnel created but not reachable. Please try again." });
    setTunnelLoading(false);
    setTunnelProgress("");
    return false;
  };

  const handleEnableTunnel = async () => {
    setShowEnableTunnelModal(false);
    setTunnelLoading(true);
    setTunnelStatus(null);
    setTunnelProgress("Creating tunnel...");

    // Poll download progress while enable request is pending
    let polling = true;
    const pollProgress = async () => {
      while (polling) {
        try {
          const r = await fetch("/api/tunnel/status");
          if (r.ok) {
            const s = await r.json();
            if (s.download?.downloading) {
              setTunnelProgress(`Downloading cloudflared... ${s.download.progress}%`);
            } else if (polling) {
              setTunnelProgress("Creating tunnel...");
            }
          }
        } catch { /* ignore */ }
        await new Promise((r) => setTimeout(r, 1000));
      }
    };
    pollProgress();

    try {
      const res = await fetch("/api/tunnel/enable", { method: "POST" });
      polling = false;
      const data = await res.json();
      if (!res.ok) {
        setTunnelStatus({ type: "error", message: data.error || "Failed to enable tunnel" });
        return;
      }

      const url = data.tunnelUrl;
      if (!url) {
        setTunnelStatus({ type: "error", message: "No tunnel URL returned" });
        return;
      }

      setTunnelUrl(url);
      setTunnelPublicUrl(data.publicUrl || "");
      await pingTunnelHealth(data.publicUrl, url);
    } catch (error) {
      setTunnelStatus({ type: "error", message: error.message });
    } finally {
      polling = false;
      setTunnelLoading(false);
      setTunnelProgress("");
    }
  };

  const handleDisableTunnel = async () => {
    setTunnelLoading(true);
    setTunnelStatus(null);
    try {
      const res = await fetch("/api/tunnel/disable", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setTunnelEnabled(false);
        setTunnelUrl("");
        setShowDisableTunnelModal(false);
        setTunnelStatus({ type: "success", message: "Tunnel disabled" });
      } else {
        setTunnelStatus({ type: "error", message: data.error || "Failed to disable tunnel" });
      }
    } catch (error) {
      setTunnelStatus({ type: "error", message: error.message });
    } finally {
      setTunnelLoading(false);
    }
  };

  // u2500u2500u2500 Tailscale handlers
  const checkTailscaleInstalled = async () => {
    setTsInstalled(null);
    try {
      const res = await fetch("/api/tunnel/tailscale-check");
      if (res.ok) {
        const data = await res.json();
        setTsInstalled(data.installed);
        return data;
      }
    } catch { /* ignore */ }
    setTsInstalled(false);
    return { installed: false };
  };

  const handleInstallTailscale = async () => {
    setTsInstalling(true);
    setTsStatus(null);
    setTsInstallLog([]);
    try {
      const res = await fetch("/api/tunnel/tailscale-install", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sudoPassword: tsSudoPassword }),
      });
      setTsSudoPassword("");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";
        for (const part of parts) {
          const lines = part.split("\n");
          let event = "progress";
          let data = null;
          for (const line of lines) {
            if (line.startsWith("event: ")) event = line.slice(7).trim();
            if (line.startsWith("data: ")) {
              try { data = JSON.parse(line.slice(6)); } catch { /* skip */ }
            }
          }
          if (!data) continue;
          if (event === "progress") {
            setTsInstallLog((prev) => [...prev.slice(-50), data.message]);
          } else if (event === "done") {
            setTsInstalled(true);
            setTsInstalling(false);
            setShowTsModal(false);
            handleConnectTailscale();
            return;
          } else if (event === "error") {
            setTsStatus({ type: "error", message: data.error || "Install failed" });
          }
        }
      }
    } catch (e) {
      setTsStatus({ type: "error", message: e.message });
    } finally {
      setTsInstalling(false);
    }
  };

  // Ping Tailscale health until reachable
  const pingTsHealth = async (url) => {
    setTsProgress("Waiting for Tailscale ready...");
    const healthUrl = `${url}/api/health`;
    const start = Date.now();
    while (Date.now() - start < TUNNEL_PING_MAX_MS) {
      await new Promise((r) => setTimeout(r, TUNNEL_PING_INTERVAL_MS));
      try {
        const ping = await fetch(healthUrl, { mode: "no-cors", cache: "no-store" });
        if (ping.ok || ping.type === "opaque") return true;
      } catch { /* not ready yet */ }
    }
    return false;
  };

  // Show inline login button instead of auto-opening popup (browsers block popups
  // opened after async work because the user gesture is lost).
  const requestUserAuth = (url, label) => {
    setTsAuthUrl(url);
    setTsAuthLabel(label);
  };

  const clearUserAuth = () => {
    setTsAuthUrl("");
    setTsAuthLabel("");
  };

  const handleConnectTailscale = async () => {
    setShowTsModal(false);
    setTsConnecting(true);
    setTsLoading(true);
    setTsStatus(null);
    setTsProgress("Connecting...");
    clearUserAuth();
    try {
      const res = await fetch("/api/tunnel/tailscale-enable", { method: "POST" });
      const data = await res.json();

      if (res.ok && data.success) {
        setTsUrl(data.tunnelUrl || "");
        const reachable = await pingTsHealth(data.tunnelUrl);
        setTsEnabled(true);
        setTsStatus(reachable ? null : { type: "warning", message: "Connected but not reachable yet." });
        return;
      }

      if (data.needsLogin && data.authUrl) {
        requestUserAuth(data.authUrl, "Open Login Page");
        setTsProgress("Login required — click \"Open Login Page\" to continue");
        for (let i = 0; i < 40; i++) {
          await new Promise((r) => setTimeout(r, 3000));
          try {
            const r2 = await fetch("/api/tunnel/tailscale-check");
            if (r2.ok) {
              const check = await r2.json();
              if (check.loggedIn) {
                clearUserAuth();
                setTsProgress("Starting funnel...");
                const res2 = await fetch("/api/tunnel/tailscale-enable", { method: "POST" });
                const data2 = await res2.json();
                if (res2.ok && data2.success) {
                  setTsUrl(data2.tunnelUrl || "");
                  const ok2 = await pingTsHealth(data2.tunnelUrl);
                  setTsEnabled(true);
                  setTsStatus(ok2 ? null : { type: "warning", message: "Connected but not reachable yet." });
                } else if (data2.funnelNotEnabled && data2.enableUrl) {
                  await pollFunnelEnable(data2.enableUrl);
                } else {
                  setTsStatus({ type: "error", message: data2.error || "Failed to start funnel" });
                }
                return;
              }
            }
          } catch { /* retry */ }
        }
        clearUserAuth();
        setTsStatus({ type: "error", message: "Login timed out. Please try again." });
        return;
      }

      if (data.funnelNotEnabled && data.enableUrl) {
        await pollFunnelEnable(data.enableUrl);
        return;
      }

      setTsStatus({ type: "error", message: data.error || "Failed to connect" });
    } catch (error) {
      setTsStatus({ type: "error", message: error.message });
    } finally {
      setTsLoading(false);
      setTsConnecting(false);
      setTsProgress("");
      clearUserAuth();
    }
  };

  const pollFunnelEnable = async (enableUrl) => {
    requestUserAuth(enableUrl, "Open Funnel Settings");
    setTsProgress("Click \"Open Funnel Settings\" to enable Funnel...");
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      try {
        const res = await fetch("/api/tunnel/tailscale-enable", { method: "POST" });
        const data = await res.json();
        if (res.ok && data.success) {
          clearUserAuth();
          setTsUrl(data.tunnelUrl || "");
          const ok3 = await pingTsHealth(data.tunnelUrl);
          setTsEnabled(true);
          setTsStatus(ok3 ? null : { type: "warning", message: "Connected but not reachable yet." });
          return;
        }
        if (data.funnelNotEnabled) continue;
        if (data.error) {
          clearUserAuth();
          setTsStatus({ type: "error", message: data.error });
          return;
        }
      } catch { /* retry */ }
    }
    clearUserAuth();
    setTsStatus({ type: "error", message: "Timed out waiting for Funnel to be enabled." });
  };

  const handleDisableTailscale = async () => {
    setTsLoading(true);
    setTsStatus(null);
    try {
      const res = await fetch("/api/tunnel/tailscale-disable", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setTsEnabled(false);
        setTsUrl("");
        setShowDisableTsModal(false);
        setTsStatus({ type: "success", message: "Tailscale disabled" });
      } else {
        setTsStatus({ type: "error", message: data.error || "Failed to disable Tailscale" });
      }
    } catch (e) {
      setTsStatus({ type: "error", message: e.message });
    } finally {
      setTsLoading(false);
    }
  };

  const handleOpenTsModal = async () => {
    setTsStatus(null);
    setTsInstallLog([]);
    const data = await checkTailscaleInstalled();
    if (data?.installed && data?.hasCachedPassword) {
      handleConnectTailscale();
    } else {
      setShowTsModal(true);
    }
  };

  const closeAddModal = () => {
    setShowAddModal(false);
    setCreateStep(0);
    setNewKeyName("");
    setNewKeyLimits(limitFormFromKey(null));
    setNewKeyAccess(KEY_ACCESS_UNRESTRICTED);
    setCreateError("");
  };

  const handleCreateKey = async () => {
    if (savingKey || !newKeyName.trim()) return;
    const invalid = limitFormError(newKeyLimits);
    if (invalid) return setCreateError(invalid);

    setSavingKey(true);
    try {
      const res = await fetch("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newKeyName.trim(), access: newKeyAccess, ...limitPayloadFromForm(newKeyLimits) }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        await fetchData();
        closeAddModal();
        setCreatedKey(data.key);
      } else {
        setCreateError(data.error || "Failed to create key");
      }
    } catch (error) {
      console.log("Error creating key:", error);
      setCreateError("Failed to create key");
    } finally {
      setSavingKey(false);
    }
  };

  const handleDeleteKey = async (id) => {
    setConfirmState({
      title: "Delete API Key",
      message: "Delete this API key?",
      onConfirm: async () => {
        setConfirmState(null);
        try {
          const res = await fetch(`/api/keys/${id}`, { method: "DELETE" });
          if (res.ok) {
            setKeys(keys.filter((k) => k.id !== id));
            setVisibleKeys(prev => {
              const next = new Set(prev);
              next.delete(id);
              return next;
            });
          }
        } catch (error) {
          console.log("Error deleting key:", error);
        }
      }
    });
  };

  const handleToggleKey = async (id, isActive) => {
    try {
      const res = await fetch(`/api/keys/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive }),
      });
      if (res.ok) {
        setKeys(prev => prev.map(k => k.id === id ? { ...k, isActive } : k));
      }
    } catch (error) {
      console.log("Error toggling key:", error);
    }
  };

  const handleEditKey = (key) => {
    setEditKey(key);
    setEditName(key.name || "");
    setEditNote(key.note || "");
    setEditLimits(limitFormFromKey(key));
    setEditAccess(key.access || KEY_ACCESS_UNRESTRICTED);
    setEditError("");
  };

  // Save metadata, limits and any access changes in the same request.
  const handleSaveKeyEdit = async () => {
    if (savingKey || !editKey || !editName.trim()) return;
    const invalid = limitFormError(editLimits);
    if (invalid) return setEditError(invalid);
    const patch = keyEditPatch(editKey, {
      name: editName,
      note: editNote,
      access: editAccess,
      ...limitPayloadFromForm(editLimits),
    });
    if (!Object.keys(patch).length) return setEditKey(null);

    setSavingKey(true);
    try {
      const res = await fetch(`/api/keys/${editKey.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.key) {
        // Keep the saved value even if the meter refresh fails. The PUT
        // response does not contain usage for a changed period.
        const limitsChanged = "limit" in patch || "expiresAt" in patch;
        setKeys(prev => prev.map(k => k.id === editKey.id
          ? { ...k, ...data.key, limitStatus: limitsChanged ? null : k.limitStatus }
          : k));
        await fetchData();
        setEditKey(null);
        setEditError("");
      } else {
        setEditError(data.error || "Failed to save key");
      }
    } catch (error) {
      console.log("Error updating key:", error);
      setEditError("Failed to save key");
    } finally {
      setSavingKey(false);
    }
  };

  const maskKey = (fullKey) => {
    if (!fullKey || fullKey.length <= 10) return fullKey || "";
    return fullKey.slice(0, 6) + "•".repeat(fullKey.length - 10) + fullKey.slice(-4);
  };

  const toggleKeyVisibility = (keyId) => {
    setVisibleKeys(prev => {
      const next = new Set(prev);
      if (next.has(keyId)) next.delete(keyId);
      else next.add(keyId);
      return next;
    });
  };

  const [chartData, setChartData] = useState([]);
  // Live uptime: anchor the server-reported uptime to the moment it was
  // received, then tick locally every second; resync from /api/health
  // periodically so clock drift / server restarts are picked up.
  const [uptimeAnchor, setUptimeAnchor] = useState(null); // { sec, at }
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [testState, setTestState] = useState({ status: "idle", ms: null });

  const syncUptime = useCallback(async () => {
    const res = await fetch("/api/health", { cache: "no-store" });
    if (!res.ok) throw new Error("health check failed");
    const data = await res.json().catch(() => ({}));
    if (typeof data.uptimeSeconds === "number") {
      setUptimeAnchor({ sec: data.uptimeSeconds, at: Date.now() });
      setNowMs(Date.now());
    }
    return data;
  }, []);

  const runLocalTest = useCallback(async () => {
    setTestState({ status: "testing", ms: null });
    const t0 = performance.now();
    try {
      await syncUptime();
      const ms = Math.round(performance.now() - t0);
      setTestState({ status: "ok", ms });
    } catch {
      setTestState({ status: "error", ms: null });
    }
  }, [syncUptime]);

  useEffect(() => {
    runLocalTest();
    // Live requests chart: refetch on every usage-stream event (new
    // request) plus a periodic poll, so the line moves without reload.
    let cancelled = false;
    let debounce = null;
    const loadChart = () => {
      fetch("/api/usage/chart?period=24h", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : []))
        .then((d) => { if (!cancelled && Array.isArray(d)) setChartData(d); })
        .catch(() => {});
    };
    loadChart();
    const chartPoll = setInterval(() => { if (!document.hidden) loadChart(); }, 10000);
    let es = null;
    try {
      es = new EventSource("/api/usage/stream");
      es.onmessage = () => {
        if (debounce) clearTimeout(debounce);
        debounce = setTimeout(loadChart, 600);
      };
    } catch { /* poll still keeps the chart live */ }
    const resync = setInterval(() => { syncUptime().catch(() => {}); }, 30000);
    return () => {
      cancelled = true;
      clearInterval(resync);
      clearInterval(chartPoll);
      if (debounce) clearTimeout(debounce);
      if (es) es.close();
    };
  }, [runLocalTest, syncUptime]);

  useEffect(() => {
    if (!uptimeAnchor) return undefined;
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [uptimeAnchor]);

  const uptimeSec = uptimeAnchor
    ? uptimeAnchor.sec + Math.max(0, Math.floor((nowMs - uptimeAnchor.at) / 1000))
    : null;

  const [baseUrl, setBaseUrl] = useState("/v1");

  // Hydration fix: Only access window on client side
  useEffect(() => {
    if (typeof window !== "undefined") {
      setBaseUrl(`${window.location.origin}/v1`);
    }
  }, []);

  if (loading) {
    return (
      <div className="zam-endpoint flex flex-col gap-8">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  const currentEndpoint = baseUrl;
  const originUrl = baseUrl.replace(/\/v1$/, "");
  const portLabel = (() => { try { return new URL(originUrl).port || "20128"; } catch { return "20128"; } })();
  const fmtUptime = (sec) => {
    if (sec == null) return "—";
    // Single largest unit only: 9s -> 35m -> 2h -> 3d.
    if (sec >= 86400) return `${Math.floor(sec / 86400)}d`;
    if (sec >= 3600) return `${Math.floor(sec / 3600)}h`;
    if (sec >= 60) return `${Math.floor(sec / 60)}m`;
    return `${Math.floor(sec)}s`;
  };
  const uptimeLabel = fmtUptime(uptimeSec);
  // Shrink the ring/stat uptime text if the label ever grows long
  // (e.g. triple-digit days) so it never crosses the ring line.
  const uptimeSizeClass = uptimeLabel.length > 14 ? " zam-ep2-uptime--xxl"
    : uptimeLabel.length > 10 ? " zam-ep2-uptime--xl"
    : uptimeLabel.length > 7 ? " zam-ep2-uptime--lg" : "";
  const requests24h = chartData.reduce((a, b) => a + (b.requests || 0), 0);
  const chartPoints = (() => {
    const vals = chartData.map((b) => b.requests || 0);
    if (!vals.length) return "";
    const max = Math.max(...vals, 1);
    return vals.map((v, i) => `${(i / Math.max(vals.length - 1, 1)) * 100},${34 - (v / max) * 30}`).join(" ");
  })();
  const ringFrac = uptimeSec == null ? 0 : Math.min(uptimeSec / 86400, 1);
  const activeKeys = keys.filter((k) => k.isActive !== false).length;

  const gateTunnel = () => {
    if (isLoginUnsafe) { setTunnelStatus({ type: "error", message: `Security required: ${unsafeReason}` }); return; }
    if (!requireApiKey) { setTunnelStatus({ type: "error", message: "Security required: Enable \"Require API key\" before activating the tunnel." }); return; }
    setShowEnableTunnelModal(true);
  };
  const gateTs = () => {
    if (isLoginUnsafe) { setTsStatus({ type: "error", message: `Security required: ${unsafeReason}` }); return; }
    handleOpenTsModal();
  };

  const svcTile = ({ kind, icon, title, sub, enabled, loading, progress, reachable, everReachable, status, onToggle, extra }) => (
    <div className={`zam-ep2-tile zam-ep2-svc zam-ep-${kind}`}>
      <div className="zam-ep2-svc-top">
        <span className="zam-ep2-svc-icon"><EpIcon name={icon} /></span>
      </div>
      <p className="zam-ep2-svc-title">{title}</p>
      <p className="zam-ep2-svc-sub">{sub}</p>
      {loading ? (
        <p className="zam-ep2-status"><span className="zam-ep2-dot zam-ep2-dot-live" />{progress || "Connecting… creating tunnel"}</p>
      ) : enabled ? (
        <p className="zam-ep2-status"><span className={`zam-ep2-dot ${reachable ? "zam-ep2-dot-live" : ""}`} />{reachable ? "Connected" : everReachable ? "Reconnecting…" : "Checking…"}</p>
      ) : status?.type === "error" ? (
        <p className="zam-ep2-status zam-ep2-status-error"><EpIcon name="error" />{status.message}</p>
      ) : (
        <p className="zam-ep2-status"><span className="zam-ep2-dot" />Disabled</p>
      )}
      <button type="button" disabled={loading} onClick={onToggle}
        aria-label={`${enabled ? "Disable" : "Enable"} ${title}`}
        className={`zam-ep2-btn zam-ep2-svc-btn ${enabled ? "" : "zam-ep2-btn-primary"}`}>
        {loading ? (
          <><EpIcon name="spinner" />Connecting…</>
        ) : enabled ? "Disable" : "Enable"}
      </button>
      {extra}
    </div>
  );

  const urlRow = (label, url, copyId) => (
    <div className="zam-ep2-tile zam-ep2-urlrow">
      <div className="zam-ep2-urlrow-head">
        <span className="zam-ep2-eyebrow">{label}</span>
        <span className="zam-ep2-reach"><span className="zam-ep2-dot zam-ep2-dot-live" />Reachable</span>
      </div>
      <p className="zam-ep2-url">{url}</p>
      <button type="button" className="zam-ep2-btn" onClick={() => copy(`${url}/v1`, copyId)}>
        <EpIcon name={copied === copyId ? "check" : "copy"} />
        {copied === copyId ? "Copied" : "Copy"}
      </button>
    </div>
  );

  return (
    <div className="zam-endpoint zam-ep2 flex flex-col gap-8">
      <header className="zam-ep2-head">
        <div>
          <h1 className="zam-ep2-title">Endpoint</h1>
          <p className="zam-ep2-subtitle">Local server · AI Router</p>
        </div>
        <span className="zam-ep2-live"><span className="zam-ep2-dot zam-ep2-dot-live" />Live</span>
      </header>

      {/* Hero bento */}
      <section className="zam-ep2-tile zam-ep2-hero">
        <div className="zam-ep2-hero-top">
          <div className="zam-ep2-ring" role="img" aria-label={`Uptime ${uptimeLabel}`}>
            <svg viewBox="0 0 80 80">
              <circle className="zam-ep2-ring-bg" cx="40" cy="40" r="34" />
              <circle className="zam-ep2-ring-fg" cx="40" cy="40" r="34"
                strokeDasharray={`${ringFrac * 213.6} 213.6`} />
            </svg>
            <div className="zam-ep2-ring-label"><strong className={`zam-ep2-ring-uptime${uptimeSizeClass}`}>{uptimeLabel}</strong><span>Uptime</span></div>
          </div>
          <div>
            <p className="zam-ep2-hero-title">All systems operational</p>
            <p className="zam-ep2-hero-sub">Listening on localhost</p>
            <p className="zam-ep2-status"><span className="zam-ep2-dot zam-ep2-dot-live" />Healthy</p>
          </div>
        </div>
        <div className="zam-ep2-chart">
          <div className="zam-ep2-chart-head">
            <span>Requests</span>
            <span className="zam-ep2-chart-meta">Last 24h · {requests24h.toLocaleString()}</span>
          </div>
          {chartPoints ? (
            <svg className="zam-ep2-chart-svg" viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden="true">
              <polygon className="zam-ep2-chart-area" points={`0,36 ${chartPoints} 100,36`} />
              <polyline className="zam-ep2-chart-line" points={chartPoints} />
            </svg>
          ) : (
            <p className="zam-ep2-chart-empty">No requests in the last 24h</p>
          )}
          <div className="zam-ep2-chart-axis"><span>-24h</span><span>-18h</span><span>-12h</span><span>-6h</span><span>Now</span></div>
        </div>
      </section>

      {/* Stat tiles */}
      <section className="zam-ep2-stats">
        <div className="zam-ep2-tile zam-ep2-stat">
          <span className="zam-ep2-eyebrow">Port</span>
          <strong>{portLabel}</strong>
          <span className="zam-ep2-stat-sub">localhost</span>
        </div>
        <div className="zam-ep2-tile zam-ep2-stat">
          <span className="zam-ep2-eyebrow">Uptime</span>
          <strong className={`zam-ep2-stat-uptime${uptimeSizeClass}`}>{uptimeLabel}</strong>
          <span className="zam-ep2-stat-sub">since start</span>
        </div>
        <div className="zam-ep2-tile zam-ep2-stat">
          <span className="zam-ep2-eyebrow">Keys</span>
          <strong>{activeKeys} active</strong>
          <span className="zam-ep2-stat-sub">{keys.length} total</span>
        </div>
      </section>

      {/* Local URL */}
      <section className="zam-ep2-tile zam-ep2-urlrow">
        <div className="zam-ep2-urlrow-head">
          <span className="zam-ep2-eyebrow">Local URL</span>
          <span className="zam-ep2-reach">
            <span className={`zam-ep2-dot ${testState.status === "ok" ? "zam-ep2-dot-live" : ""}`} />
            {testState.status === "ok" ? `Reachable${testState.ms != null ? ` · ${testState.ms} ms` : ""}` : testState.status === "testing" ? "Testing…" : testState.status === "error" ? "Unreachable" : "—"}
          </span>
        </div>
        <p className="zam-ep2-url">{originUrl}</p>
        <div className="zam-ep2-btnrow">
          <button type="button" className="zam-ep2-btn" onClick={() => copy(currentEndpoint, "local_url")}>
            <EpIcon name={copied === "local_url" ? "check" : "copy"} />
            {copied === "local_url" ? "Copied" : "Copy"}
          </button>
          <button type="button" className="zam-ep2-btn" onClick={runLocalTest} disabled={testState.status === "testing"}>
            <EpIcon name={testState.status === "testing" ? "spinner" : "heart-pulse"} />
            Test
          </button>
        </div>
      </section>

      {/* Tunnel + Tailscale tiles */}
      <section className="zam-ep2-svcs">
        {svcTile({
          kind: "tunnel", icon: "cloud_upload", title: "Tunnel", sub: "Akses publik dari internet",
          enabled: tunnelEnabled, loading: tunnelLoading || tunnelChecking,
          progress: tunnelChecking && !tunnelLoading ? "Checking…" : tunnelProgress || "Connecting… creating tunnel",
          reachable: tunnelReachable, everReachable: tunnelEverReachable, status: tunnelStatus,
          onToggle: () => (tunnelEnabled ? setShowDisableTunnelModal(true) : gateTunnel()),
        })}
        {svcTile({
          kind: "ts", icon: "vpn_lock", title: "Tailscale", sub: "Akses privat antarperangkatmu",
          enabled: tsEnabled, loading: tsLoading || tsConnecting,
          progress: tsProgress || "Connecting…",
          reachable: tsReachable, everReachable: tsEverReachable, status: tsStatus,
          onToggle: () => (tsEnabled ? setShowDisableTsModal(true) : gateTs()),
          extra: tsAuthUrl ? (
            <button type="button" className="zam-ep2-btn zam-ep2-authbtn"
              onClick={() => window.open(tsAuthUrl, "tailscale_auth", "width=600,height=700,noopener,noreferrer")}>
              <EpIcon name="external" />
              {tsAuthLabel || "Open"}
            </button>
          ) : null,
        })}
      </section>

      {tunnelEnabled && (tunnelPublicUrl || tunnelUrl) && urlRow("Public URL", tunnelPublicUrl || tunnelUrl, "tunnel_url")}
      {tsEnabled && tsUrl && urlRow("Tailscale URL", tsUrl, "ts_url")}

      {tunnelStatus?.type === "success" && <StatusAlert status={tunnelStatus} className="zam-ep2-alert" />}
      {tsStatus && tsStatus.type !== "error" && <StatusAlert status={tsStatus} className="zam-ep2-alert" />}

      {isLoginUnsafe && !tunnelEnabled && !tsEnabled && (
        <SecurityWarning message={unsafeReason} action={{ label: "Open settings", href: "/dashboard/profile" }} />
      )}
      {(tunnelEnabled || tsEnabled) && (
        <div className="flex flex-col gap-2">
          {!requireApiKey && (
            <SecurityWarning
              message="Require API key is disabled — your endpoint is publicly accessible without authentication."
              action={{ label: "Enable", href: "#require-api-key" }}
            />
          )}
          {(!requireLogin || !hasPassword) && (
            <SecurityWarning
              message={!requireLogin
                ? "Require login is disabled — anyone can access your dashboard via tunnel."
                : "Dashboard uses the default password — change it in Profile settings."}
              action={{ label: !requireLogin ? "Enable" : "Change password", href: "/dashboard/profile" }}
            />
          )}
        </div>
      )}
      {(tunnelEnabled || tsEnabled) && (
        <div className="zam-ep2-tile zam-ep2-dashaccess">
          <Toggle checked={tunnelDashboardAccess} onChange={() => handleTunnelDashboardAccess(!tunnelDashboardAccess)} />
          <div className="flex items-center gap-1.5">
            <p className="font-medium text-sm">Allow dashboard access via tunnel</p>
            <Tooltip text="When enabled, the dashboard can be accessed through your tunnel or Tailscale URL (login still required). When disabled, dashboard access via tunnel/Tailscale is completely blocked." />
          </div>
        </div>
      )}

      {/* API Keys — Concept B "Compact List" (v0.7.9) */}
      <Card id="require-api-key" className="lg-pane zam-ep-card zam-ep2-keys zam-ep3-keys">
        <div className="zam-ep-keys-head zam-ep3-head">
          <h2 className="zam-ep-title zam-ep3-title">
            API Keys <span className="zam-ep2-count">{keys.length}</span>
          </h2>
          {keys.length > 0 && (
            <Button className="zam-ep2-create zam-ep3-create" onClick={() => setShowAddModal(true)}>
              <EpIcon name="plus" size={16} /> Create Key
            </Button>
          )}
        </div>

        <div className="zam-ep-require zam-ep3-require">
          <span className="zam-ep3-req-icon"><EpIcon name="key" size={19} /></span>
          <div className="zam-ep3-req-text">
            <p className="zam-ep3-req-title">Require API key</p>
            <p className="zam-ep3-req-sub">
              Requests without a valid key will be rejected
            </p>
          </div>
          <Toggle
            checked={requireApiKey}
            onChange={() => handleRequireApiKey(!requireApiKey)}
          />
          {requireApiKey && <span className="zam-ep3-dot" aria-hidden="true" />}
        </div>

        {isRemoteHost && !requireApiKey && (
          <div className="zam-ep3-warn">
            <SecurityWarning message="Endpoint is exposed without an API key." />
          </div>
        )}

        {keys.length === 0 ? (
          <div className="zam-ep-empty zam-ep3-empty">
            <div className="zam-ep2-empty-icon zam-ep3-empty-icon">
              <EpIcon name="key" size={30} />
            </div>
            <p className="zam-ep3-empty-title">No API keys yet</p>
            <p className="zam-ep3-empty-sub">Create your first API key to get started</p>
            <Button className="zam-ep2-create zam-ep3-create" onClick={() => setShowAddModal(true)}>
              <EpIcon name="plus" size={16} /> Create Key
            </Button>
          </div>
        ) : (
          <>
          <div className="zam-ep-keylist zam-ep3-list">
            {keys.map((key) => (
              <div
                key={key.id}
                className={`zam-ep-key zam-ep3-row group ${key.isActive === false ? "opacity-60 zam-ep3-paused-row" : ""}`}
              >
                <div className="zam-ep3-main">
                  <div className="zam-ep3-top">
                    <span className="zam-ep3-keyicon"><EpIcon name="key" size={18} /></span>
                    <div className="zam-ep3-namewrap">
                      <p className="zam-ep-keyname zam-ep3-name">
                        {key.isActive !== false && <span className="zam-ep3-dot" aria-hidden="true" />}
                        <span className="zam-ep3-nametext">{key.name}</span>
                        {key.isActive === false && (
                          <span className="zam-ep2-paused zam-ep3-paused">Paused</span>
                        )}
                        <KeyLimitBadge status={key.limitStatus} />
                      </p>
                      <p className="zam-ep3-status">{key.isActive === false ? "Paused" : "Active"}</p>
                    </div>
                  </div>
                  <div className="zam-ep3-code-row">
                    <code className="zam-ep-keycode zam-ep3-code">
                      {visibleKeys.has(key.id) ? key.key : maskKey(key.key)}
                    </code>
                    <button
                      type="button"
                      aria-label={visibleKeys.has(key.id) ? "Hide key" : "Show key"}
                      onClick={() => toggleKeyVisibility(key.id)}
                      className="zam-ep3-iconbtn"
                      title={visibleKeys.has(key.id) ? "Hide key" : "Show key"}
                    >
                      <EpIcon name={visibleKeys.has(key.id) ? "eye-off" : "eye"} size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label="Copy API key"
                      onClick={() => copy(key.key, key.id)}
                      className="zam-ep3-iconbtn"
                    >
                      <EpIcon name={copied === key.id ? "check" : "copy"} size={16} />
                    </button>
                  </div>
                  {key.note && (
                    <p className="zam-ep3-note" title={key.note}>{key.note}</p>
                  )}
                  <LiveQuotaUsage apiKey={key} onEditModels={() => handleEditKey(key)} />
                </div>
                <div className="zam-ep-keyactions zam-ep3-actions">
                  <button
                    type="button"
                    aria-label={`Edit API key ${key.name}`}
                    onClick={() => handleEditKey(key)}
                    title="Edit key"
                    className="zam-ep3-actionbtn"
                  >
                    <EpIcon name="edit" size={17} />
                  </button>
                  <Toggle
                    size="sm"
                    checked={key.isActive ?? true}
                    onChange={(checked) => {
                      if (key.isActive && !checked) {
                        setConfirmState({
                          title: "Pause API Key",
                          message: `Pause API key "${key.name}"?\n\nThis key will stop working immediately but can be resumed later.`,
                          onConfirm: async () => {
                            setConfirmState(null);
                            handleToggleKey(key.id, checked);
                          }
                        });
                      } else {
                        handleToggleKey(key.id, checked);
                      }
                    }}
                    title={key.isActive ? "Pause key" : "Resume key"}
                  />
                  <button
                    type="button"
                    aria-label={`Delete API key ${key.name}`}
                    onClick={() => handleDeleteKey(key.id)}
                    className="zam-ep2-delete zam-ep3-actionbtn"
                  >
                    <EpIcon name="trash" size={17} />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <button type="button" className="zam-ep3-add" onClick={() => setShowAddModal(true)}>
            <EpIcon name="plus" size={16} /> Add new key
          </button>
          <p className="zam-ep3-footnote">
            <EpIcon name="shield-lock" size={14} />
            Keys are only shown partially for security.
          </p>
          </>
        )}
      </Card>

      {/* Add Key Modal — wizard: Name → Limit → Models */}
      <Modal
        isOpen={showAddModal}
        title="Create API Key"
        size="xl"
        className={styles.editor}
        inert={pickerOpen}
        onClose={() => !savingKey && closeAddModal()}
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            {createStep === 0 ? (
              <Button onClick={closeAddModal} variant="ghost" disabled={savingKey}>Cancel</Button>
            ) : (
              <Button onClick={() => setCreateStep(createStep - 1)} variant="ghost" disabled={savingKey}>Back</Button>
            )}
            {createStep < 2 ? (
              <Button
                disabled={createStep === 0 ? !newKeyName.trim() : false}
                onClick={() => {
                  if (createStep === 1) {
                    const invalid = limitFormError(newKeyLimits);
                    if (invalid) return setCreateError(invalid);
                  }
                  setCreateError("");
                  setCreateStep(createStep + 1);
                }}
              >Continue</Button>
            ) : (
              <Button onClick={handleCreateKey} loading={savingKey} disabled={!newKeyName.trim()}>Create</Button>
            )}
          </div>
        }
      >
        <fieldset disabled={savingKey} className={styles.content}>
          <div aria-label={`Step ${createStep + 1} of 3`}>
            <div className="mb-2 flex items-center justify-between text-xs font-medium">
              {["Name", "Limit", "Models"].map((label, i) => (
                <button key={label} type="button" disabled={i > createStep}
                  onClick={() => i < createStep && setCreateStep(i)}
                  className={i === createStep ? "text-text-main" : "text-text-muted"} aria-current={i === createStep ? "step" : undefined}>
                  {i + 1}. {label}
                </button>
              ))}
            </div>
            <div className="h-1 overflow-hidden rounded-full bg-surface-3">
              <div className="h-full rounded-full bg-[var(--color-text-main)] transition-all" style={{ width: `${((createStep + 1) / 3) * 100}%` }} />
            </div>
          </div>

          {createStep === 0 && (
            <>
              <Input
                label="Key Name"
                maxLength={API_KEY_NAME_MAX_LENGTH}
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="Production Key"
                autoFocus
              />
              <p className="text-xs text-text-muted">Nama buat ngenalin key ini, mis. nama orang / aplikasi yang dikasih bansos.</p>
            </>
          )}

          {createStep === 1 && (
            <>
              <KeyLimitFields wizard idPrefix="new-key" value={newKeyLimits} onChange={(v) => { setNewKeyLimits(v); setCreateError(""); }} />
              <p className="text-xs text-text-muted">Jatah sekali habis selesai — key tidak bisa login / dipakai lagi. Pilih Unlimited untuk tanpa batas.</p>
            </>
          )}

          {createStep === 2 && (
            <>
              <div className="rounded-2xl border border-border px-3.5 py-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate font-semibold text-text-main">{newKeyName.trim() || "—"}</span>
                  <span className="shrink-0 text-xs text-text-muted">
                    {newKeyLimits.mode === "none" ? "∞ Unlimited" : `${newKeyLimits.amount || "0"} ${newKeyLimits.mode === "usd" ? "USD" : "tokens"} · resets ${newKeyLimits.reset}`}
                  </span>
                </div>
              </div>
              <KeyAccessControls access={newKeyAccess} onChange={(a) => { setNewKeyAccess(a); setCreateError(""); }} pickerOpen={pickerOpen} setPickerOpen={setPickerOpen} />
            </>
          )}

          {createError && <p role="alert" className="text-sm text-danger">{createError}</p>}
        </fieldset>
      </Modal>

      {/* Edit Key Modal */}
      <Modal
        isOpen={!!editKey}
        title="Edit API Key"
        size="xl"
        className={styles.editor}
        inert={pickerOpen}
        onClose={() => !savingKey && setEditKey(null)}
        footer={
          <div className="flex w-full flex-col gap-2">
            {editError && <p role="alert" className="text-sm text-danger">{editError}</p>}
            <div className="flex justify-end gap-2">
              <Button onClick={() => setEditKey(null)} variant="ghost" disabled={savingKey}>Cancel</Button>
              <Button onClick={handleSaveKeyEdit} loading={savingKey} disabled={!editName.trim()}>Save</Button>
            </div>
          </div>
        }
      >
        <fieldset disabled={savingKey} className={styles.content}>
          <Input
            label="Key Name"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            placeholder="Production Key"
            maxLength={API_KEY_NAME_MAX_LENGTH}
            required
          />
          <KeyLimitFields idPrefix="edit-key" value={editLimits} onChange={(v) => { setEditLimits(v); setEditError(""); }} />
          <KeyAccessControls
            access={editAccess}
            onChange={(access) => { setEditAccess(access); setEditError(""); }}
            pickerOpen={pickerOpen}
            setPickerOpen={setPickerOpen}
          />
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="key-note" className="text-sm font-medium text-text-main">Note</label>
              <span className="text-xs text-text-muted">{editNote.length}/{API_KEY_NOTE_MAX_LENGTH}</span>
            </div>
            <textarea
              id="key-note"
              rows={2}
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              placeholder="What is this key used for?"
              maxLength={API_KEY_NOTE_MAX_LENGTH}
              className="w-full resize-y rounded-[14px] lg-inset px-3.5 py-2.5 text-base text-text-main placeholder-text-muted/70 sm:text-sm"
            />
          </div>
        </fieldset>
      </Modal>

      {/* Created Key Modal */}
      <Modal
        isOpen={!!createdKey}
        title="API Key Created"
        onClose={() => setCreatedKey(null)}
      >
        <div className="flex flex-col gap-4">
          <div className="zam-ep2-note border rounded-lg p-4">
            <p className="text-sm zam-ep2-note-title mb-2 font-medium">
              Save this key now!
            </p>
            <p className="text-sm zam-ep2-note-text">
              Store this key securely. You can view or copy it later from the API Keys list.
            </p>
          </div>
          <div className="flex gap-2">
            <Input
              value={createdKey || ""}
              readOnly
              className="flex-1 font-mono text-sm"
            />
            <Button
              variant="secondary"
              icon={copied === "created_key" ? "check" : "content_copy"}
              onClick={() => copy(createdKey, "created_key")}
            >
              {copied === "created_key" ? "Copied!" : "Copy"}
            </Button>
          </div>
          <Button onClick={() => setCreatedKey(null)} fullWidth>
            Done
          </Button>
        </div>
      </Modal>

      {/* Enable Tunnel Modal */}
      <Modal
        isOpen={showEnableTunnelModal}
        title="Enable Tunnel"
        onClose={() => setShowEnableTunnelModal(false)}
      >
        <div className="flex flex-col gap-4">
          <div className="bg-surface-2 border border-border-subtle rounded-lg p-4">
            <div className="flex items-start gap-3">
              <EpIcon name="cloud-upload" className="zam-ep2-modal-icon" size={24} />
              <div>
                <p className="text-sm text-text-main font-medium mb-1">
                  Cloudflare Tunnel
                </p>
                <p className="text-sm text-text-muted">
                  Expose your local ZamRouter to the internet. No port forwarding, no static IP needed. Share endpoint URL with your team or use it in Cursor, Cline, and other AI tools from anywhere.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {TUNNEL_BENEFITS.map((benefit) => (
              <div key={benefit.title} className="flex flex-col items-center text-center p-3 rounded-lg bg-sidebar/50">
                <EpIcon name={benefit.icon} className="zam-ep2-modal-icon mb-1" size={22} />
                <p className="text-xs font-semibold">{benefit.title}</p>
                <p className="text-xs text-text-muted">{benefit.desc}</p>
              </div>
            ))}
          </div>

          <p className="text-xs text-text-muted">
            Requires outbound port 7844 (TCP/UDP). Connection may take 10-30s.
          </p>

          <div className="flex gap-2">
            <Button onClick={handleEnableTunnel} fullWidth>
              Start Tunnel
            </Button>
            <Button onClick={() => setShowEnableTunnelModal(false)} variant="ghost" fullWidth>Cancel</Button>
          </div>
        </div>
      </Modal>

      {/* Disable Cloudflare Tunnel Modal */}
      <Modal
        isOpen={showDisableTunnelModal}
        title="Disable Tunnel" aria-label="Disable tunnel"
        onClose={() => !tunnelLoading && setShowDisableTunnelModal(false)}
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-text-muted">The Cloudflare tunnel will be disconnected. Remote access via tunnel URL will stop working.</p>
          <div className="flex gap-2">
            <Button onClick={handleDisableTunnel} fullWidth disabled={tunnelLoading} variant="danger">
              {tunnelLoading ? "Disabling..." : "Disable"}
            </Button>
            <Button onClick={() => setShowDisableTunnelModal(false)} variant="ghost" fullWidth disabled={tunnelLoading}>Cancel</Button>
          </div>
        </div>
      </Modal>

      {/* Tailscale Modal */}
      <Modal
        isOpen={showTsModal}
        title="Tailscale Funnel"
        onClose={() => { if (!tsInstalling) { setShowTsModal(false); setTsSudoPassword(""); setTsStatus(null); } }}
      >
        <div className="flex flex-col gap-4">
          {/* Checking state */}
          {tsInstalled === null && (
            <p className="text-sm text-text-muted flex items-center gap-2">
              <EpIcon name="spinner" size={16} />
              Checking...
            </p>
          )}

          {/* Not installed */}
          {tsInstalled === false && !tsInstalling && (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-text-muted">Tailscale is not installed. Install it to enable Funnel.</p>
              <div className="flex gap-2">
                <Button onClick={handleInstallTailscale} fullWidth>
                  Install Tailscale
                </Button>
                <Button onClick={() => setShowTsModal(false)} variant="ghost" fullWidth>Cancel</Button>
              </div>
            </div>
          )}

          {/* Installing with progress log */}
          {tsInstalling && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 text-sm text-text-muted">
                <EpIcon name="spinner" size={16} />
                Installing Tailscale...
              </div>
              {tsInstallLog.length > 0 && (
                <div ref={tsLogRef} className="bg-black/5 dark:bg-white/5 rounded p-2 max-h-40 overflow-y-auto font-mono text-xs text-text-muted">
                  {tsInstallLog.map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Installed: show Connect button */}
          {tsInstalled === true && !tsInstalling && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 text-sm text-green-600 dark:text-green-400">
                <EpIcon name="check-circle" size={16} />
                Tailscale installed
              </div>
              <div className="flex gap-2">
                <Button
                  onClick={() => handleConnectTailscale()}
                  fullWidth
                >
                  Connect
                </Button>
                <Button onClick={() => setShowTsModal(false)} variant="ghost" fullWidth>Cancel</Button>
              </div>
            </div>
          )}

          {tsStatus && <StatusAlert status={tsStatus} className="zam-ep2-alert" />}
        </div>
      </Modal>

      {/* Disable Tailscale Modal */}
      <Modal
        isOpen={showDisableTsModal}
        title="Disable Tailscale" aria-label="Disable Tailscale"
        onClose={() => !tsLoading && setShowDisableTsModal(false)}
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-text-muted">Tailscale Funnel will be stopped. Remote access via Tailscale URL will stop working.</p>
          <div className="flex gap-2">
            <Button onClick={handleDisableTailscale} fullWidth disabled={tsLoading} variant="danger">
              {tsLoading ? "Disabling..." : "Disable"}
            </Button>
            <Button onClick={() => setShowDisableTsModal(false)} variant="ghost" fullWidth disabled={tsLoading}>Cancel</Button>
          </div>
        </div>
      </Modal>

      {/* Confirm Modal */}
      <ConfirmModal
        isOpen={!!confirmState}
        onClose={() => setConfirmState(null)}
        onConfirm={confirmState?.onConfirm}
        title={confirmState?.title || "Confirm"}
        message={confirmState?.message}
        variant="danger"
      />
    </div>
  );
}


APIPageClient.propTypes = {
  machineId: PropTypes.string.isRequired,
};
