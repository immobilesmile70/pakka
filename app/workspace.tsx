"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  LockKeyhole,
  Mic,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { Comparison } from "../lib/compare";
import { languages, type Language } from "../lib/languages";
import { canAutoAccept, issues, statusRank, summary, type Row } from "../lib/summary";
import type { DemoScenario } from "../lib/demo-scenarios";
import type { ReceiptChange, ReceiptMeta } from "../lib/receipt";
import { UI } from "../lib/ui";
import { EXTRA_UI } from "../lib/ui-extra";
import { LanguagePicker, message, post } from "./controls";
import { LivingField, type FieldState } from "./components/LivingField";
import { StageHeader } from "./components/StageHeader";
import { VoiceCapture } from "./components/VoiceCapture";
import { CompareReveal } from "./components/CompareReveal";
import { ClarifyStage } from "./components/ClarifyStage";
import { AgreementStage } from "./components/AgreementStage";
import { ReadoutPanel } from "./components/ReadoutPanel";
import { Sheet } from "./components/Sheet";
import { EvidencePanel } from "./jobs";
import { MediatorPanel } from "./components/MediatorPanel";
import { DubPanel } from "./optional";
import { DemoPicker } from "./components/DemoPicker";
import { RoomInviteView, RoomSetupForm, type RoomMode } from "./components/RoomPanel";

const sides = ["a", "b"] as const;
type Side = (typeof sides)[number];
type Person = { language: Language; text: string };
type Stage =
  | "home"
  | "capture-a"
  | "capture-b"
  | "ready"
  | "room-wait"
  | "room-join"
  | "processing"
  | "reveal"
  | "clarify"
  | "confirm";

type ActiveSheet =
  | null
  | "document"
  | "details"
  | "listen"
  | "dub"
  | "about"
  | "reset"
  | "demo"
  | "room";

type LiveRoomPayload = {
  id: string;
  label: string;
  role: Side;
  version: number;
  phase: "collecting" | "ready_to_compare" | "reviewing" | "confirmed";
  seatBJoined: boolean;
  locked: { a: boolean; b: boolean; aAt: string | null; bAt: string | null };
  ownSubmission: { text: string; language: Language; lockedAt: string } | null;
  submissions: {
    a: { text: string; language: Language; lockedAt: string } | null;
    b: { text: string; language: Language; lockedAt: string } | null;
  };
  otherLocked: boolean;
  comparison: Comparison | null;
  rows: Row[];
  reviewed: boolean;
  confirmations: { a: string | null; b: string | null };
  history: ReceiptChange[];
};

const blank: Record<Side, Person> = {
  a: { language: "en", text: "" },
  b: { language: "en", text: "" },
};

const sample: Record<Side, Person> = {
  a: {
    text: "I’ll deliver 20 wooden chairs on Friday for ₹5,000. Delivery is included.",
    language: "en",
  },
  b: {
    text: "I’m buying 20 wooden chairs for ₹6,000. They should arrive on Friday.",
    language: "en",
  },
};

const ease = [0.22, 1, 0.36, 1] as const;

const TECH_ROWS = [
  ["Sarvam 105B", "Extracts canonical terms, verbatim excerpts, and specific questions"],
  ["Token Factory (GLM 5.3 Flash)", "Independently audits terms for errors, omissions, and severity"],
  ["Sarvam Prism", "Classifies semantic equivalence, conflicts, and ambiguity"],
  ["Saaras v4", "Voice recording and audio file transcription in 11 languages"],
  ["Dictate", "Spoken replacements with human-reviewed preview"],
  ["Mayura v1", "Translates questions, summaries, and receipts into 10 Indian languages"],
  ["Bulbul v4 Flash", "Reads differences and confirmed summaries aloud"],
  ["Document AI", "Extracts text from quotation PDFs and photos as preserved evidence"],
  ["Voice Agents", "Optional live neutral mediation on unresolved terms"],
  ["Content Studio", "Optional single-speaker recording translation (cloning off)"],
  ["Sarvam Cowork", "Builds a follow-up checklist from confirmed terms on request"],
] as const;

export default function Workspace({ configured }: { configured: boolean }) {
  const [stage, setStage] = useState<Stage>("home");
  const [people, setPeople] = useState<Record<Side, Person>>(blank);
  const [homeLanguage, setHomeLanguage] = useState<Language>("en");
  const [result, setResult] = useState<Comparison>();
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [checked, setChecked] = useState({ a: false, b: false });
  const [confirmTimes, setConfirmTimes] = useState<{ a: string | null; b: string | null }>({
    a: null,
    b: null,
  });
  const [version, setVersion] = useState(1);
  const [history, setHistory] = useState<ReceiptChange[]>([]);
  const [mode, setMode] = useState<ReceiptMeta["mode"]>("single-device-demo");
  const [reviewed, setReviewed] = useState(false);
  const [dictateLanguage, setDictateLanguage] = useState<Language>("en");
  const [clarifyQueue, setClarifyQueue] = useState<number[]>([]);
  const [clarifyCursor, setClarifyCursor] = useState(0);
  const [dock, setDock] = useState<"closed" | "expanded" | "compact">("closed");
  const [inCall, setInCall] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);
  const [docTargetSide, setDocTargetSide] = useState<Side>("a");
  const [detailsTab, setDetailsTab] = useState<"notes" | "originals" | "history">("notes");
  const [aboutTab, setAboutTab] = useState<"how" | "tech" | "privacy">("how");
  const [listenSide, setListenSide] = useState<Side>("a");
  const [returnToEditor, setReturnToEditor] = useState(false);
  const [autoNext, setAutoNext] = useState<null | "capture-b" | "ready">(null);
  const [isSnapshot, setIsSnapshot] = useState(false);
  const [snapshotDate, setSnapshotDate] = useState<string | undefined>();

  // Blind two-party room state
  const [roomModeInfo, setRoomModeInfo] = useState<RoomMode | null>(null);
  const [roomId, setRoomId] = useState("");
  const [roomLabel, setRoomLabel] = useState("");
  const [roomToken, setRoomToken] = useState("");
  const [roomRole, setRoomRole] = useState<Side | undefined>();
  const [roomDraftMode, setRoomDraftMode] = useState<"live" | "sealed" | null>(null);
  const [sealedEnvelope, setSealedEnvelope] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [otherLocked, setOtherLocked] = useState(false);
  const [seatBJoined, setSeatBJoined] = useState(false);
  const [joinPreview, setJoinPreview] = useState<{
    id: string;
    label: string;
    aLocked: boolean;
    bLocked: boolean;
  } | null>(null);
  const [roomBusy, setRoomBusy] = useState(false);

  const autoTimer = useRef<number | undefined>(undefined);
  const compareAbort = useRef<AbortController | null>(null);
  const amplitudeRef = useRef<number>(0);

  const t = UI[homeLanguage];
  const tx = EXTRA_UI[homeLanguage];

  function cancelAutoAdvance() {
    if (autoTimer.current !== undefined) {
      clearTimeout(autoTimer.current);
      autoTimer.current = undefined;
    }
    setAutoNext(null);
  }

  function scheduleAutoAdvance(target: "capture-b" | "ready") {
    if (roomDraftMode) return;
    cancelAutoAdvance();
    setAutoNext(target);
    autoTimer.current = window.setTimeout(() => {
      autoTimer.current = undefined;
      setAutoNext(null);
      setStage(target);
    }, 1600);
  }

  const syncFromLiveRoom = useCallback((r: LiveRoomPayload) => {
    setRoomId(r.id);
    setRoomLabel(r.label);
    setRoomRole(r.role);
    setVersion(r.version);
    setOtherLocked(r.otherLocked);
    setSeatBJoined(r.seatBJoined);
    setChecked({ a: !!r.confirmations.a, b: !!r.confirmations.b });
    setConfirmTimes(r.confirmations);
    setHistory(r.history || []);
    setMode("blind-room-live");
    setIsSnapshot(false);
    if (r.submissions.a || r.submissions.b) {
      setPeople({
        a: r.submissions.a
          ? { text: r.submissions.a.text, language: r.submissions.a.language }
          : { text: "", language: "en" },
        b: r.submissions.b
          ? { text: r.submissions.b.text, language: r.submissions.b.language }
          : { text: "", language: "en" },
      });
    }
    if (r.comparison && r.rows.length > 0) {
      setResult(r.comparison);
      setRows(r.rows);
      setReviewed(r.reviewed);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = homeLanguage;
  }, [homeLanguage]);

  useEffect(() => {
    return () => {
      if (autoTimer.current !== undefined) clearTimeout(autoTimer.current);
    };
  }, []);

  // Load room capability info and inspect ?room= / #seal= links on mount
  useEffect(() => {
    fetch("/api/rooms", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((info: RoomMode | null) => {
        if (info) setRoomModeInfo(info);
      })
      .catch(() => {});

    const hash = window.location.hash;
    if (hash.startsWith("#seal=")) {
      const env = decodeURIComponent(hash.slice(6));
      if (env.startsWith("v1.s.")) {
        const parts = env.split(".");
        const id = parts[2] || "SEALED";
        setSealedEnvelope(env);
        setRoomId(id);
        setRoomLabel("Encrypted Blind Agreement");
        setRoomRole("b");
        setRoomDraftMode("sealed");
        setMode("blind-room-sealed");
        setJoinPreview({ id, label: "Encrypted Blind Agreement", aLocked: true, bLocked: false });
        setStage("room-join");
        return;
      }
    }

    const params = new URLSearchParams(window.location.search);
    const code = params.get("room")?.trim().toUpperCase();
    if (code && /^[A-Z0-9]{6,12}$/.test(code)) {
      const savedToken = (() => {
        try {
          return window.sessionStorage.getItem("pakka:room:" + code) || "";
        } catch {
          return "";
        }
      })();
      if (savedToken) {
        fetch(`/api/rooms/${code}`, {
          headers: { Authorization: `Bearer ${savedToken}` },
          cache: "no-store",
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((data: LiveRoomPayload | null) => {
            if (!data) return;
            setRoomToken(savedToken);
            syncFromLiveRoom(data);
            if (data.comparison && data.rows.length > 0) {
              setStage(data.phase === "confirmed" ? "confirm" : "reveal");
            } else if (data.ownSubmission) {
              setInviteUrl(`${window.location.origin}/?room=${code}`);
              setStage("room-wait");
            } else {
              setStage("room-join");
            }
          })
          .catch(() => {});
        return;
      }
      fetch(`/api/rooms/${code}?preview=1`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then(
          (
            preview: {
              id: string;
              label: string;
              locked: { a: boolean; b: boolean };
            } | null,
          ) => {
            if (!preview) {
              setError("That room link was not found or has expired.");
              return;
            }
            setRoomId(preview.id);
            setRoomLabel(preview.label);
            setJoinPreview({
              id: preview.id,
              label: preview.label,
              aLocked: preview.locked.a,
              bLocked: preview.locked.b,
            });
            setStage("room-join");
          },
        )
        .catch(() => {
          setError("Could not reach the room server.");
        });
    }
  }, [syncFromLiveRoom]);

  // Poll live room when Participant A/B is inside a synced room
  useEffect(() => {
    if (mode !== "blind-room-live" || !roomId || !roomToken) return;
    if (!["room-wait", "reveal", "clarify", "confirm"].includes(stage)) return;
    let active = true;
    const poll = async () => {
      try {
        const res = await fetch(`/api/rooms/${roomId}`, {
          headers: { Authorization: `Bearer ${roomToken}` },
          cache: "no-store",
        });
        if (!res.ok || !active) return;
        const data: LiveRoomPayload = await res.json();
        if (!active) return;
        syncFromLiveRoom(data);
        if (stage === "room-wait" && data.comparison && data.rows.length > 0) {
          setStage("reveal");
        }
      } catch {
        // Silent retry on next interval
      }
    };
    const timer = window.setInterval(poll, 3500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [mode, roomId, roomToken, stage, syncFromLiveRoom]);

  const changePerson = (side: Side, fields: Partial<Person>) =>
    setPeople((old) => ({ ...old, [side]: { ...old[side], ...fields } }));

  const appendText = (side: Side, text: string) =>
    setPeople((old) => ({
      ...old,
      [side]: {
        ...old[side],
        text: [old[side].text, text].filter(Boolean).join("\n"),
      },
    }));

  const editRow = async (index: number, value: string) => {
    const target = rows[index];
    if (!target) return;
    setRows((old) => old.map((r, j) => (j === index ? { ...r, value } : r)));
    // Editing any term invalidates BOTH confirmations and bumps version.
    setChecked({ a: false, b: false });
    setConfirmTimes({ a: null, b: null });

    if (mode === "blind-room-live" && roomId && roomToken) {
      try {
        const res = await fetch(`/api/rooms/${roomId}/update`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${roomToken}`,
          },
          body: JSON.stringify({ index, value, expectedVersion: version }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Could not update room.");
          const fresh = await fetch(`/api/rooms/${roomId}`, {
            headers: { Authorization: `Bearer ${roomToken}` },
          });
          if (fresh.ok) syncFromLiveRoom(await fresh.json());
          return;
        }
        syncFromLiveRoom(data);
      } catch {
        setError("Connection lost while saving edit.");
      }
      return;
    }

    if (target.value.trim() !== value.trim()) {
      const nextVersion = version + 1;
      setVersion(nextVersion);
      setHistory((old) => [
        ...old.slice(-49),
        {
          version: nextVersion,
          by: mode === "single-device-demo" ? "demo" : (roomRole ?? "a"),
          topic: target.topic,
          value: value.trim(),
          at: new Date().toISOString(),
        },
      ]);
    }
  };

  const hasDraft =
    sides.some((s) => people[s].text.trim().length > 0) || !!result || !!roomId;
  const bothConfirmed = checked.a && checked.b;
  const openCount = rows.filter((r) => !r.value.trim()).length;
  const hasConflictOrUnclear =
    rows.some((r) => r.status !== "aligned") || (result?.flags.length ?? 0) > 0;

  const fieldState: FieldState = useMemo(() => {
    if (isRecording) return "listening";
    switch (stage) {
      case "home":
        return "idle";
      case "capture-a":
      case "room-join":
        return people[roomRole === "b" ? "b" : "a"].text.trim().length >= 2
          ? "ready"
          : "waiting";
      case "ready":
      case "room-wait":
        return "waiting";
      case "capture-b":
        return people.b.text.trim().length >= 2 ? "ready" : "waiting";
      case "processing":
        return "comparing";
      case "reveal":
        if (openCount === 0 && (reviewed || !(result?.flags.length ?? 0)))
          return "agreed";
        return hasConflictOrUnclear ? "conflict" : "ready";
      case "clarify":
        return "clarifying";
      case "confirm":
        return bothConfirmed ? "agreed" : "clarifying";
      default:
        return "idle";
    }
  }, [
    bothConfirmed,
    hasConflictOrUnclear,
    isRecording,
    openCount,
    people,
    result?.flags.length,
    reviewed,
    roomRole,
    stage,
  ]);

  const activeSide: Side =
    stage === "capture-b" || stage === "room-join"
      ? "b"
      : stage === "confirm" && checked.a && !checked.b
        ? "b"
        : "a";

  function handleHomeLanguage(lang: Language) {
    setHomeLanguage(lang);
    setPeople((old) => ({
      a: old.a.text ? old.a : { ...old.a, language: lang },
      b: old.b.text ? old.b : { ...old.b, language: lang },
    }));
    setDictateLanguage(lang);
  }

  function clearRoomUrl() {
    if (window.location.search || window.location.hash) {
      window.history.replaceState({}, "", window.location.pathname);
    }
  }

  function startFresh() {
    cancelAutoAdvance();
    clearRoomUrl();
    setReturnToEditor(false);
    setRoomDraftMode(null);
    setRoomId("");
    setRoomToken("");
    setRoomRole(undefined);
    setSealedEnvelope("");
    setInviteUrl("");
    setMode("single-device-demo");
    setIsSnapshot(false);
    setSnapshotDate(undefined);
    setVersion(1);
    setHistory([]);
    setError("");
    setPeople({
      a: { language: homeLanguage, text: "" },
      b: { language: homeLanguage, text: "" },
    });
    setResult(undefined);
    setRows([]);
    setChecked({ a: false, b: false });
    setConfirmTimes({ a: null, b: null });
    setReviewed(false);
    setStage("capture-a");
  }

  function loadExample() {
    cancelAutoAdvance();
    clearRoomUrl();
    setReturnToEditor(true);
    setRoomDraftMode(null);
    setMode("single-device-demo");
    setIsSnapshot(false);
    setSnapshotDate(undefined);
    setVersion(1);
    setHistory([]);
    setError("");
    setPeople({
      a: { ...sample.a, language: "en" },
      b: { ...sample.b, language: homeLanguage },
    });
    setResult(undefined);
    setRows([]);
    setChecked({ a: false, b: false });
    setConfirmTimes({ a: null, b: null });
    setReviewed(false);
    setStage("ready");
  }

  function restartAll() {
    setDock("closed");
    setInCall(false);
    cancelAutoAdvance();
    compareAbort.current?.abort();
    clearRoomUrl();
    setPeople(blank);
    setHomeLanguage("en");
    setResult(undefined);
    setRows([]);
    setChecked({ a: false, b: false });
    setConfirmTimes({ a: null, b: null });
    setReviewed(false);
    setError("");
    setReturnToEditor(false);
    setRoomDraftMode(null);
    setRoomId("");
    setRoomToken("");
    setRoomRole(undefined);
    setSealedEnvelope("");
    setInviteUrl("");
    setJoinPreview(null);
    setOtherLocked(false);
    setSeatBJoined(false);
    setVersion(1);
    setHistory([]);
    setMode("single-device-demo");
    setIsSnapshot(false);
    setSnapshotDate(undefined);
    setActiveSheet(null);
    setStage("home");
  }

  async function runCompare(
    returnStage: Stage,
    overridePeople?: Record<Side, Person>,
  ) {
    const payload = overridePeople ?? people;
    compareAbort.current?.abort();
    const ctrl = new AbortController();
    compareAbort.current = ctrl;
    setError("");
    setIsSnapshot(false);
    setSnapshotDate(undefined);
    setStage("processing");
    try {
      const response = await post("compare", payload, ctrl.signal);
      const data: Comparison = await response.json();
      if (ctrl.signal.aborted) return;
      setPeople(payload);
      setResult(data);
      setRows(
        data.terms.map((item) => ({
          ...item,
          value: canAutoAccept(item) ? item.a : "",
        })),
      );
      setVersion(1);
      setHistory([]);
      setReviewed(!data.flags.length);
      setChecked({ a: false, b: false });
      setConfirmTimes({ a: null, b: null });
      setDictateLanguage(payload.a.language);
      setListenSide(payload.b.language !== "en" ? "b" : "a");
      setStage("reveal");
    } catch (e) {
      if (ctrl.signal.aborted) {
        setStage(returnStage);
        return;
      }
      setError(message(e));
      setStage(returnStage);
    }
  }

  function applyDemoSnapshot(scenario: DemoScenario) {
    if (!scenario.snapshot) return;
    setActiveSheet(null);
    setMode("single-device-demo");
    setIsSnapshot(true);
    setSnapshotDate(scenario.snapshotCapturedAt);
    setPeople({ a: { ...scenario.a }, b: { ...scenario.b } });
    setResult(scenario.snapshot);
    setRows(
      scenario.snapshot.terms.map((item) => ({
        ...item,
        value: canAutoAccept(item) ? item.a : "",
      })),
    );
    setVersion(1);
    setHistory([]);
    setReviewed(!scenario.snapshot.flags.length);
    setChecked({ a: false, b: false });
    setConfirmTimes({ a: null, b: null });
    setStage("reveal");
  }

  // Blind Room handlers
  async function handleStartLiveRoom(created: {
    id: string;
    label: string;
    token: string;
  }) {
    setActiveSheet(null);
    setRoomId(created.id);
    setRoomLabel(created.label);
    setRoomToken(created.token);
    setRoomRole("a");
    setRoomDraftMode("live");
    setMode("blind-room-live");
    try {
      window.sessionStorage.setItem("pakka:room:" + created.id, created.token);
    } catch {
      // sessionStorage optional
    }
    setPeople({
      a: { language: homeLanguage, text: "" },
      b: { language: homeLanguage, text: "" },
    });
    setError("");
    setStage("capture-a");
  }

  function handleStartSealedRoom(label: string) {
    setActiveSheet(null);
    setRoomLabel(label);
    setRoomRole("a");
    setRoomDraftMode("sealed");
    setMode("blind-room-sealed");
    setPeople({
      a: { language: homeLanguage, text: "" },
      b: { language: homeLanguage, text: "" },
    });
    setError("");
    setStage("capture-a");
  }

  async function lockRoomSideA() {
    setRoomBusy(true);
    setError("");
    try {
      if (roomDraftMode === "live" && roomId && roomToken) {
        const res = await fetch(`/api/rooms/${roomId}/submit`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${roomToken}`,
          },
          body: JSON.stringify(people.a),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not lock submission.");
        syncFromLiveRoom(data);
        setInviteUrl(`${window.location.origin}/?room=${roomId}`);
        window.history.replaceState({}, "", `/?room=${roomId}`);
        setStage("room-wait");
      } else {
        const res = await (
          await post("rooms/seal", {
            label: roomLabel || "Shared Agreement",
            text: people.a.text,
            language: people.a.language,
          })
        ).json();
        setRoomId(res.roomId);
        setInviteUrl(
          `${window.location.origin}/#seal=${encodeURIComponent(res.envelope)}`,
        );
        setStage("room-wait");
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setRoomBusy(false);
    }
  }

  async function lockAndRevealAsB() {
    setRoomBusy(true);
    setError("");
    try {
      if (roomDraftMode === "sealed" || sealedEnvelope) {
        setStage("processing");
        const res = await (
          await post("rooms/reveal", {
            envelope: sealedEnvelope,
            text: people.b.text,
            language: people.b.language,
          })
        ).json();
        setRoomId(res.roomId);
        setRoomLabel(res.label);
        setPeople({
          a: { text: res.submissions.a.text, language: res.submissions.a.language },
          b: { text: res.submissions.b.text, language: res.submissions.b.language },
        });
        setResult(res.comparison);
        setRows(res.rows);
        setReviewed(!res.comparison.flags.length);
        setVersion(res.version || 1);
        setHistory([]);
        setChecked({ a: false, b: false });
        setConfirmTimes({ a: null, b: null });
        setMode("blind-room-sealed");
        setStage("reveal");
        return;
      }

      // Live synced room: join seat B if we don't have a token yet, then lock B and compare
      let tok = roomToken;
      if (!tok) {
        const joinRes = await fetch(`/api/rooms/${roomId}/join`, {
          method: "POST",
        });
        const joinData = await joinRes.json();
        if (!joinRes.ok)
          throw new Error(joinData.error || "Could not join room.");
        tok = joinData.token;
        setRoomToken(tok);
        try {
          window.sessionStorage.setItem("pakka:room:" + roomId, tok);
        } catch {
          // optional
        }
      }
      const subRes = await fetch(`/api/rooms/${roomId}/submit`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tok}`,
        },
        body: JSON.stringify(people.b),
      });
      const subData = await subRes.json();
      if (!subRes.ok) throw new Error(subData.error || "Could not lock side B.");
      syncFromLiveRoom(subData);
      await triggerLiveRoomCompare(tok);
    } catch (e) {
      setError(message(e));
      setStage("room-join");
    } finally {
      setRoomBusy(false);
    }
  }

  async function triggerLiveRoomCompare(tok = roomToken) {
    if (!roomId || !tok) return;
    setStage("processing");
    try {
      const res = await fetch(`/api/rooms/${roomId}/compare`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tok}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Comparison failed.");
      syncFromLiveRoom(data);
      setStage("reveal");
    } catch (e) {
      setError(message(e));
      setStage("room-wait");
    }
  }

  async function refreshLiveRoom() {
    if (!roomId || !roomToken) return;
    try {
      const res = await fetch(`/api/rooms/${roomId}`, {
        headers: { Authorization: `Bearer ${roomToken}` },
        cache: "no-store",
      });
      if (!res.ok) return;
      const data: LiveRoomPayload = await res.json();
      syncFromLiveRoom(data);
      if (data.comparison && data.rows.length > 0) {
        setStage("reveal");
      } else if (data.locked.a && data.locked.b) {
        await triggerLiveRoomCompare();
      }
    } catch {
      setError("Could not refresh room status.");
    }
  }

  async function toggleConfirm(side: Side, value: boolean) {
    if (mode === "blind-room-live" && roomId && roomToken) {
      try {
        const res = await fetch(`/api/rooms/${roomId}/confirm`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${roomToken}`,
          },
          body: JSON.stringify({ agreed: value, version }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Could not record confirmation.");
          await refreshLiveRoom();
          return;
        }
        syncFromLiveRoom(data);
      } catch {
        setError("Connection error while confirming.");
      }
      return;
    }
    const now = value ? new Date().toISOString() : null;
    setChecked((old) => ({ ...old, [side]: value }));
    setConfirmTimes((old) => ({ ...old, [side]: now }));
  }

  async function toggleReviewed(val: boolean) {
    setReviewed(val);
    if (mode === "blind-room-live" && roomId && roomToken) {
      try {
        const res = await fetch(`/api/rooms/${roomId}/review-notes`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${roomToken}`,
          },
          body: JSON.stringify({ reviewed: val, expectedVersion: version }),
        });
        if (res.ok) syncFromLiveRoom(await res.json());
      } catch {
        // non-blocking
      }
    }
  }

  function openClarification(focusIndex?: number) {
    let queue: number[];
    if (typeof focusIndex === "number") {
      queue = [focusIndex];
    } else {
      queue = rows
        .map((r, i) => ({ r, i }))
        .filter(({ r }) => !r.value.trim())
        .sort((x, y) => statusRank(x.r.status) - statusRank(y.r.status))
        .map(({ i }) => i);
    }
    setClarifyQueue(queue);
    setClarifyCursor(0);
    setStage("clarify");
  }

  async function addExtraTerm() {
    if (mode === "blind-room-live" && roomId && roomToken) {
      try {
        const res = await fetch(`/api/rooms/${roomId}/add-term`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${roomToken}`,
          },
          body: JSON.stringify({ topic: "Additional term", expectedVersion: version }),
        });
        if (res.ok) {
          const data: LiveRoomPayload = await res.json();
          syncFromLiveRoom(data);
          setActiveSheet(null);
          openClarification(data.rows.length - 1);
        }
      } catch {
        setError("Could not add term.");
      }
      return;
    }
    const newIndex = rows.length;
    setRows((old) => [
      ...old,
      {
        topic: "Additional term",
        category: "other",
        value: "",
        a: "",
        b: "",
        sourceExcerptA: "",
        sourceExcerptB: "",
        status: "missing",
        confidence: 1,
        explanation: "Added manually by participants during review.",
        question: "What else did you both agree to?",
        decisionSource: "deterministic",
        matchedBy: ["manual:added"],
      },
    ]);
    setVersion((v) => v + 1);
    setChecked({ a: false, b: false });
    setConfirmTimes({ a: null, b: null });
    setActiveSheet(null);
    openClarification(newIndex);
  }

  function goHomeFromHeader() {
    if (!hasDraft || stage === "home") {
      setStage("home");
      return;
    }
    setActiveSheet("reset");
  }

  const showMediator =
    dock !== "closed" && (stage === "reveal" || stage === "clarify");
  const openMediator = () => setDock("expanded");

  function leaveReview(next: "ready" | "confirm") {
    if (inCall && !window.confirm("End the mediator call and continue?"))
      return;
    setDock("closed");
    setInCall(false);
    setStage(next);
  }

  function showIssue(index: number) {
    const queue = rows.flatMap((row, i) =>
      i === index || row.status !== "aligned" || !row.value.trim() ? [i] : [],
    );
    setClarifyQueue(queue);
    setClarifyCursor(queue.indexOf(index));
    setStage("clarify");
    if (window.matchMedia("(max-width: 959px)").matches) setDock("compact");
    document.querySelector(".stage-host")?.scrollTo(0, 0);
  }

  const originalIssuesText = useMemo(
    () =>
      result
        ? issues(
            rows.slice(0, result.terms.length).map((item) => ({
              ...item,
              value: canAutoAccept(item) ? item.a : "",
            })),
          )
        : "",
    [result, rows],
  );
  const sharedSummaryText = useMemo(() => summary(rows), [rows]);

  const modeBadgeLabel =
    mode === "blind-room-live" || (stage === "room-join" && !sealedEnvelope)
      ? `${tx.blindRoomBadge} · ${roomId}`
      : mode === "blind-room-sealed" || (stage === "room-join" && !!sealedEnvelope)
        ? `${tx.sealedLinkBadge} · ${roomId}`
        : tx.demoModeBadge;

  const headerStep = (() => {
    switch (stage) {
      case "home":
        return {};
      case "capture-a":
        return { onHome: goHomeFromHeader, stepLabel: t.stepA, stepIndex: 0, stepTotal: 4 };
      case "room-wait":
        return { onHome: goHomeFromHeader, stepLabel: "Waiting", stepIndex: 1, stepTotal: 4 };
      case "room-join":
        return { onHome: goHomeFromHeader, stepLabel: t.stepB, stepIndex: 1, stepTotal: 4 };
      case "capture-b":
        return { onHome: goHomeFromHeader, stepLabel: t.stepB, stepIndex: 1, stepTotal: 4 };
      case "ready":
        return { onHome: goHomeFromHeader, stepLabel: t.stepEdit, stepIndex: 1, stepTotal: 4 };
      case "processing":
        return { stepLabel: t.stepComparing, stepIndex: 2, stepTotal: 4 };
      case "reveal":
        return { onHome: goHomeFromHeader, stepLabel: t.stepCompare, stepIndex: 2, stepTotal: 4 };
      case "clarify":
        return { onHome: goHomeFromHeader, stepLabel: t.stepClarify, stepIndex: 2, stepTotal: 4 };
      case "confirm":
        return {
          onHome: goHomeFromHeader,
          stepLabel: bothConfirmed ? t.stepConfirmed : t.stepConfirm,
          stepIndex: 3,
          stepTotal: 4,
        };
    }
  })();

  const captureValid = (s: Side) =>
    people[s].text.trim().length >= 2 && people[s].text.length <= 12000;

  return (
    <MotionConfig reducedMotion="user">
      <LivingField
        state={fieldState}
        activeSide={activeSide}
        amplitudeRef={amplitudeRef}
      />

      <div className={showMediator ? "shell has-mediator" : "shell"}>
        <StageHeader
          {...headerStep}
          showLanguage
          language={homeLanguage}
          onLanguageChange={handleHomeLanguage}
          languageLabel={t.siteLanguage}
          rightSlot={
            stage === "home" ? undefined : (
              <button
                type="button"
                className="header-text-btn no-print"
                onClick={() => {
                  setAboutTab("how");
                  setActiveSheet("about");
                }}
              >
                {t.about}
              </button>
            )
          }
        />

        <main className="stage-host">
          <AnimatePresence mode="wait">
            {stage === "home" && (
              <motion.section
                key="home"
                className="stage stage--home"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.28, ease }}
              >
                <div className="home-center">
                  <h1 className="hero-title">{t.heroTitle}</h1>
                  <p className="hero-sub">{t.heroSub}</p>
                  <div className="home-actions">
                    <motion.button
                      type="button"
                      className="btn btn--primary btn--hero"
                      whileTap={{ scale: 0.97 }}
                      transition={{ type: "spring", stiffness: 480, damping: 30 }}
                      onClick={startFresh}
                    >
                      {t.start}
                      <ArrowRight size={18} strokeWidth={2} />
                    </motion.button>
                    <button
                      type="button"
                      className="btn btn--ghost"
                      onClick={loadExample}
                    >
                      {t.tryExample}
                    </button>
                  </div>
                  <div className="home-secondary-links">
                    <button
                      type="button"
                      className="text-action"
                      onClick={() => setActiveSheet("room")}
                    >
                      <LockKeyhole size={14} strokeWidth={1.9} />
                      {tx.blindRoomBtn}
                    </button>
                    <span className="dot-sep" aria-hidden="true">
                      ·
                    </span>
                    <button
                      type="button"
                      className="text-action"
                      onClick={() => setActiveSheet("demo")}
                    >
                      <Sparkles size={14} strokeWidth={1.9} />
                      {tx.demoBtn}
                    </button>
                  </div>
                  {error && (
                    <p className="inline-error" role="alert">
                      {error}
                    </p>
                  )}
                </div>
              </motion.section>
            )}

            {(stage === "capture-a" || stage === "capture-b") && (() => {
              const side: Side = stage === "capture-a" ? "a" : "b";
              const isA = side === "a";
              const isRoomA = isA && !!roomDraftMode;
              const valid = captureValid(side);
              const nextTarget: "capture-b" | "ready" =
                returnToEditor ? "ready" : isA ? "capture-b" : "ready";
              return (
                <motion.section
                  key={stage}
                  className={`stage stage--capture stage--${side}`}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.26, ease }}
                >
                  <div className="capture-head">
                    <span className={`side-tag side-tag--${side}`}>
                      {isRoomA
                        ? `${tx.blindRoomBadge} · ${t.sideA}`
                        : isA
                          ? t.sideA
                          : t.sideBHidden}
                    </span>
                    <h1 className="stage-title">
                      {isRoomA ? `Lock your side: ${roomLabel}` : t.tellSideTitle}
                    </h1>
                    <p className="stage-sub">
                      {isRoomA
                        ? "Participant B won’t be able to read a word of this until they lock their own interpretation."
                        : isA
                          ? t.tellSideSubA
                          : t.tellSideSubB}
                    </p>
                  </div>

                  <VoiceCapture
                    language={people[side].language}
                    side={side}
                    t={t}
                    onText={(text) => {
                      appendText(side, text);
                      if (!isRoomA && text.trim().length >= 2) {
                        scheduleAutoAdvance(nextTarget);
                      }
                    }}
                    onRecordingChange={(recording) => {
                      setIsRecording(recording);
                      if (recording) cancelAutoAdvance();
                    }}
                    amplitudeRef={amplitudeRef}
                    onOpenDocument={() => {
                      cancelAutoAdvance();
                      setDocTargetSide(side);
                      setActiveSheet("document");
                    }}
                  />

                  {autoNext && (
                    <div className="auto-advance-bar" role="status" aria-live="polite">
                      <span className="auto-advance-info">
                        <span className="auto-advance-dot" aria-hidden="true" />
                        {autoNext === "capture-b" ? t.autoToB : t.autoToReview}
                      </span>
                      <button
                        type="button"
                        className="text-action"
                        onClick={cancelAutoAdvance}
                      >
                        {t.stayEdit}
                      </button>
                    </div>
                  )}

                  <div className="transcript-wrap">
                    <div className="transcript-lang-row">
                      <LanguagePicker
                        language={people[side].language}
                        change={(language) => changePerson(side, { language })}
                        label={`Participant ${side.toUpperCase()} language`}
                        compact
                      />
                    </div>
                    <textarea
                      aria-label={`Participant ${side.toUpperCase()} submission`}
                      className="transcript-area"
                      lang={people[side].language}
                      maxLength={12000}
                      placeholder={isA ? t.placeholderA : t.placeholderB}
                      value={people[side].text}
                      onFocus={cancelAutoAdvance}
                      onChange={(e) => {
                        cancelAutoAdvance();
                        setError("");
                        changePerson(side, { text: e.target.value });
                      }}
                    />
                    {people[side].text && (
                      <div className="transcript-meta">
                        <span>
                          {people[side].text.length > 10000
                            ? `${people[side].text.length.toLocaleString()} / 12,000`
                            : ""}
                        </span>
                        <button
                          type="button"
                          className="clear-inline"
                          onClick={() => {
                            cancelAutoAdvance();
                            changePerson(side, { text: "" });
                          }}
                        >
                          <RotateCcw size={12} strokeWidth={2} />
                          {t.clear}
                        </button>
                      </div>
                    )}
                  </div>

                  {error && (
                    <p className="inline-error" role="alert">
                      {error}
                    </p>
                  )}

                  <div className="stage-footer">
                    <button
                      type="button"
                      className="btn btn--quiet"
                      onClick={() => {
                        cancelAutoAdvance();
                        if (returnToEditor) setStage("ready");
                        else if (isRoomA) {
                          setRoomDraftMode(null);
                          setStage("home");
                        } else setStage(isA ? "home" : "capture-a");
                      }}
                    >
                      <ArrowLeft size={16} strokeWidth={1.8} />
                      {t.back}
                    </button>

                    <motion.button
                      type="button"
                      className="btn btn--primary"
                      disabled={!valid || isRecording || roomBusy}
                      whileTap={valid ? { scale: 0.97 } : undefined}
                      transition={{ type: "spring", stiffness: 480, damping: 30 }}
                      onClick={() => {
                        cancelAutoAdvance();
                        if (isRoomA) void lockRoomSideA();
                        else setStage(nextTarget);
                      }}
                    >
                      {isRoomA ? (
                        <>
                          <LockKeyhole size={16} />
                          {roomBusy ? "Locking…" : "Lock & create invite"}
                        </>
                      ) : returnToEditor ? (
                        t.saveSide(side.toUpperCase())
                      ) : isA ? (
                        t.nextB
                      ) : (
                        t.reviewBothBtn
                      )}
                      {!isRoomA && <ArrowRight size={17} strokeWidth={1.9} />}
                    </motion.button>
                  </div>
                </motion.section>
              );
            })()}

            {stage === "room-wait" && (
              <motion.section
                key="room-wait"
                className="stage stage--room"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.28, ease }}
              >
                <RoomInviteView
                  roomId={roomId}
                  label={roomLabel}
                  inviteUrl={inviteUrl}
                  mode={roomDraftMode === "live" ? "live" : "sealed"}
                  otherLocked={otherLocked}
                  seatBJoined={seatBJoined}
                  onOpenRefresh={
                    roomDraftMode === "live" ? () => void refreshLiveRoom() : undefined
                  }
                  onContinueAlone={() => {
                    setRoomDraftMode(null);
                    setMode("single-device-demo");
                    setStage("capture-b");
                  }}
                />
                {error && (
                  <p className="inline-error" role="alert">
                    {error}
                  </p>
                )}
                <div className="stage-footer">
                  <button
                    type="button"
                    className="btn btn--quiet"
                    onClick={() => setActiveSheet("reset")}
                  >
                    <RotateCcw size={15} />
                    {t.startOver}
                  </button>
                  {roomDraftMode === "live" && otherLocked && (
                    <button
                      type="button"
                      className="btn btn--primary"
                      onClick={() => void triggerLiveRoomCompare()}
                    >
                      Reveal & compare
                      <ArrowRight size={17} />
                    </button>
                  )}
                </div>
              </motion.section>
            )}

            {stage === "room-join" && (
              <motion.section
                key="room-join"
                className="stage stage--capture stage--b"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.28, ease }}
              >
                <div className="capture-head">
                  <span className="side-tag side-tag--b">
                    <LockKeyhole size={12} /> Room {roomId} · A is hidden server-side
                  </span>
                  <h1 className="stage-title">
                    {joinPreview?.label || roomLabel}
                  </h1>
                  <p className="stage-sub">
                    Participant A’s version is locked and hidden. Submit your own
                    understanding to unlock and compare both sides.
                  </p>
                </div>

                <VoiceCapture
                  language={people.b.language}
                  side="b"
                  t={t}
                  onText={(text) => appendText("b", text)}
                  onRecordingChange={setIsRecording}
                  amplitudeRef={amplitudeRef}
                  onOpenDocument={() => {
                    setDocTargetSide("b");
                    setActiveSheet("document");
                  }}
                />

                <div className="transcript-wrap">
                  <div className="transcript-lang-row">
                    <LanguagePicker
                      language={people.b.language}
                      change={(language) => changePerson("b", { language })}
                      label="Participant B language"
                      compact
                    />
                  </div>
                  <textarea
                    aria-label="Participant B submission"
                    className="transcript-area"
                    lang={people.b.language}
                    maxLength={12000}
                    placeholder={t.placeholderB}
                    value={people.b.text}
                    onChange={(e) => {
                      setError("");
                      changePerson("b", { text: e.target.value });
                    }}
                  />
                </div>

                {error && (
                  <p className="inline-error" role="alert">
                    {error}
                  </p>
                )}

                <div className="stage-footer">
                  <button
                    type="button"
                    className="btn btn--quiet"
                    onClick={restartAll}
                  >
                    <ArrowLeft size={16} />
                    {t.back}
                  </button>
                  <button
                    type="button"
                    className="btn btn--primary"
                    disabled={!captureValid("b") || isRecording || roomBusy}
                    onClick={() => void lockAndRevealAsB()}
                  >
                    <LockKeyhole size={16} />
                    {roomBusy ? "Revealing…" : "Lock & compare both"}
                    <ArrowRight size={17} />
                  </button>
                </div>
              </motion.section>
            )}

            {stage === "ready" && (
              <motion.section
                key="ready"
                className="stage stage--ready"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.28, ease }}
              >
                <div className="stage-top-copy">
                  <span className="mode-pill mode-pill--demo">
                    {tx.demoModeBadge}
                  </span>
                  <h1 className="stage-title">{t.editTitle}</h1>
                  <p className="stage-sub">{t.editSub}</p>
                </div>

                <div className="ready-pair">
                  {sides.map((side) => (
                    <article
                      key={side}
                      className={`ready-card ready-card--${side}`}
                    >
                      <div className="ready-card-head">
                        <span className={`side-tag side-tag--${side}`}>
                          {side === "a" ? t.participantA : t.participantB}
                        </span>
                        <LanguagePicker
                          language={people[side].language}
                          change={(language) => changePerson(side, { language })}
                          label={`Participant ${side.toUpperCase()} language`}
                          compact
                        />
                      </div>
                      <textarea
                        aria-label={`Participant ${side.toUpperCase()} submission`}
                        className="ready-textarea"
                        lang={people[side].language}
                        maxLength={12000}
                        placeholder={side === "a" ? t.placeholderA : t.placeholderB}
                        value={people[side].text}
                        onChange={(e) => {
                          setError("");
                          changePerson(side, { text: e.target.value });
                        }}
                      />
                      <div className="ready-card-foot">
                        <button
                          type="button"
                          className="text-action"
                          onClick={() => {
                            setReturnToEditor(true);
                            setStage(side === "a" ? "capture-a" : "capture-b");
                          }}
                        >
                          <Mic size={14} strokeWidth={1.8} />
                          {t.voiceDoc}
                        </button>
                        {people[side].text && (
                          <button
                            type="button"
                            className="text-action text-action--subtle"
                            onClick={() => changePerson(side, { text: "" })}
                          >
                            {t.clear}
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>

                {error && (
                  <p className="inline-error" role="alert">
                    {error}
                  </p>
                )}

                <div className="stage-footer">
                  <button
                    type="button"
                    className="btn btn--quiet"
                    onClick={() => setActiveSheet("reset")}
                  >
                    <RotateCcw size={15} strokeWidth={1.8} />
                    {t.startOver}
                  </button>
                  <motion.button
                    type="button"
                    className="btn btn--primary"
                    disabled={!captureValid("a") || !captureValid("b")}
                    whileTap={{ scale: 0.97 }}
                    transition={{ type: "spring", stiffness: 480, damping: 30 }}
                    onClick={() => void runCompare("ready")}
                  >
                    {t.continueCompare}
                    <ArrowRight size={17} strokeWidth={1.9} />
                  </motion.button>
                </div>
              </motion.section>
            )}

            {stage === "processing" && (
              <motion.section
                key="processing"
                className="stage stage--processing"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.32, ease }}
              >
                <div className="processing-center" role="status" aria-live="polite">
                  <h1 className="processing-title">{t.checkingTitle}</h1>
                  <p className="processing-sub">{t.checkingSub}</p>
                  <div className="processing-pulse" aria-hidden="true">
                    <span />
                  </div>
                  <p className="processing-caption">{t.checkingCaption}</p>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => compareAbort.current?.abort()}
                  >
                    {t.cancel}
                  </button>
                </div>
              </motion.section>
            )}

            {stage === "reveal" && result && (
              <motion.section
                key="reveal"
                className="stage-wrap"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.24, ease }}
              >
                <CompareReveal
                  rows={rows}
                  flags={result.flags}
                  meta={result.meta}
                  reviewed={reviewed}
                  version={version}
                  modeLabel={modeBadgeLabel}
                  isSnapshot={isSnapshot}
                  snapshotDate={snapshotDate}
                  t={t}
                  tx={tx}
                  onBack={() =>
                    mode === "single-device-demo"
                      ? leaveReview("ready")
                      : setActiveSheet("details")
                  }
                  onOpenMediator={
                    configured && !showMediator ? openMediator : undefined
                  }
                  onResolve={() => openClarification()}
                  onConfirm={() => leaveReview("confirm")}
                  onOpenDetails={() => {
                    setDetailsTab("notes");
                    setActiveSheet("details");
                  }}
                  onOpenListen={() => {
                    setListenSide(people.b.language !== "en" ? "b" : "a");
                    setActiveSheet("listen");
                  }}
                  onRerunLive={() => void runCompare("ready")}
                  onSelectIssue={(idx) => openClarification(idx)}
                />
              </motion.section>
            )}

            {stage === "clarify" && result && (
              <motion.section
                key="clarify"
                className="stage-wrap"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.24, ease }}
              >
                <ClarifyStage
                  rows={rows}
                  queue={clarifyQueue}
                  cursor={clarifyCursor}
                  flags={result.flags}
                  reviewed={reviewed}
                  dictateLanguage={dictateLanguage}
                  siteLanguage={homeLanguage}
                  configured={configured}
                  t={t}
                  tx={tx}
                  onDictateLanguageChange={setDictateLanguage}
                  onEditRow={(i, val) => void editRow(i, val)}
                  onAcknowledgeFlags={(val) => void toggleReviewed(val)}
                  onPrev={() => setClarifyCursor((c) => Math.max(0, c - 1))}
                  onNext={() => {
                    const totalSteps =
                      clarifyQueue.length + (result.flags.length > 0 ? 1 : 0);
                    if (clarifyCursor < totalSteps - 1) {
                      setClarifyCursor((c) => c + 1);
                    } else if (rows.some((r) => !r.value.trim())) {
                      openClarification();
                    } else {
                      leaveReview("confirm");
                    }
                  }}
                  onBackToReveal={() => setStage("reveal")}
                  onOpenMediator={
                    showMediator || isRecording ? undefined : openMediator
                  }
                  inCall={inCall}
                  onRecordingChange={setIsRecording}
                  amplitudeRef={amplitudeRef}
                />
              </motion.section>
            )}

            {stage === "confirm" && result && (
              <motion.section
                key="confirm"
                className="stage-wrap"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.28, ease }}
              >
                <AgreementStage
                  rows={rows}
                  language={homeLanguage}
                  languagesBySide={{
                    a: people.a.language,
                    b: people.b.language,
                  }}
                  checked={checked}
                  confirmationTimes={confirmTimes}
                  version={version}
                  mode={mode}
                  roomId={roomId || undefined}
                  myRole={mode === "blind-room-live" ? roomRole : undefined}
                  history={history}
                  sources={people}
                  t={t}
                  tx={tx}
                  onToggleCheck={(side, value) => void toggleConfirm(side, value)}
                  onEdit={() => {
                    setChecked({ a: false, b: false });
                    setConfirmTimes({ a: null, b: null });
                    setStage("reveal");
                  }}
                  onReset={() => setActiveSheet("reset")}
                  onOpenListen={() => {
                    setListenSide(people.b.language !== "en" ? "b" : "a");
                    setActiveSheet("listen");
                  }}
                  onOpenDub={() => setActiveSheet("dub")}
                />
              </motion.section>
            )}
          </AnimatePresence>
        </main>

        {showMediator && (
          <MediatorPanel
            rows={rows}
            current={stage === "clarify" ? clarifyQueue[clarifyCursor] : undefined}
            configured={configured}
            recording={isRecording}
            t={t}
            compact={dock === "compact"}
            onDock={setDock}
            onActive={setInCall}
            onSelect={showIssue}
            onApply={(i, val) => void editRow(i, val)}
          />
        )}

        <footer className="bottombar no-print">
          {stage === "home" ? (
            <div className="home-foot">
              <span className="privacy-line">
                <LockKeyhole size={13} strokeWidth={1.9} />
                {t.privacyLine}
              </span>
              <div className="foot-links">
                <button
                  type="button"
                  className="text-action text-action--subtle"
                  onClick={() => setActiveSheet("dub")}
                >
                  <AudioLines size={13} strokeWidth={1.9} />
                  {t.translateRecording}
                </button>
                <span className="dot-sep" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  className="text-action text-action--subtle"
                  onClick={() => {
                    setAboutTab("how");
                    setActiveSheet("about");
                  }}
                >
                  {t.aboutAi}
                </button>
              </div>
            </div>
          ) : (
            <div className="flow-foot">
              <span>
                {languages[homeLanguage]} · {modeBadgeLabel}
              </span>
              {stage !== "confirm" && (
                <button
                  type="button"
                  className="text-action text-action--subtle"
                  onClick={() => setActiveSheet("dub")}
                >
                  <AudioLines size={13} strokeWidth={1.8} />
                  {t.translateRecording}
                </button>
              )}
            </div>
          )}
        </footer>
      </div>

      {/* Interactive Judge Demo Picker */}
      <Sheet
        open={activeSheet === "demo"}
        onClose={() => setActiveSheet(null)}
        title="Interactive demo scenarios"
        subtitle="Edit any line below and run the live Sarvam pipeline — no signup or second device needed"
        wide
      >
        <DemoPicker
          onClose={() => setActiveSheet(null)}
          onViewSnapshot={applyDemoSnapshot}
          onRunLive={({ a, b }) => {
            setActiveSheet(null);
            setMode("single-device-demo");
            void runCompare("ready", { a, b });
          }}
        />
      </Sheet>

      {/* Blind Two-Party Room Setup */}
      <Sheet
        open={activeSheet === "room"}
        onClose={() => setActiveSheet(null)}
        title="Blind two-party room"
        subtitle="Each participant locks their own side before seeing the other’s wording"
      >
        <RoomSetupForm
          modeInfo={roomModeInfo}
          onStartLiveRoom={(room) => void handleStartLiveRoom(room)}
          onStartSealedRoom={handleStartSealedRoom}
          onJoinCode={(code) => {
            setActiveSheet(null);
            window.location.href = `/?room=${encodeURIComponent(code)}`;
          }}
          onClose={() => setActiveSheet(null)}
        />
      </Sheet>

      {/* Document AI */}
      <Sheet
        open={activeSheet === "document"}
        onClose={() => setActiveSheet(null)}
        title={t.addDocTitle}
        subtitle={`${docTargetSide === "a" ? t.participantA : t.participantB} · ${languages[people[docTargetSide].language]}`}
      >
        <EvidencePanel
          language={people[docTargetSide].language}
          onAdd={(text) => appendText(docTargetSide, text)}
          onClose={() => setActiveSheet(null)}
        />
      </Sheet>

      {/* Agreement Details & Evidence */}
      <Sheet
        open={activeSheet === "details" && !!result}
        onClose={() => setActiveSheet(null)}
        title={t.detailsTitle}
        subtitle={`Version v${version} · ${result?.meta ? `${Math.round(result.meta.latencyMs / 100) / 10}s pipeline` : "Model evidence and originals"}`}
        wide
      >
        {result && (
          <div className="details-sheet">
            <div className="segmented" role="tablist" aria-label="Detail view">
              <button
                type="button"
                role="tab"
                aria-selected={detailsTab === "notes"}
                className={detailsTab === "notes" ? "is-active" : ""}
                onClick={() => setDetailsTab("notes")}
              >
                {t.termsReview}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={detailsTab === "originals"}
                className={detailsTab === "originals" ? "is-active" : ""}
                onClick={() => setDetailsTab("originals")}
              >
                {t.originalAccounts}
              </button>
              {history.length > 0 && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={detailsTab === "history"}
                  className={detailsTab === "history" ? "is-active" : ""}
                  onClick={() => setDetailsTab("history")}
                >
                  {tx.changeHistory} ({history.length})
                </button>
              )}
            </div>

            {detailsTab === "notes" ? (
              <div className="details-body">
                {result.flags.length > 0 ? (
                  <div className="audit-box">
                    <h3>Independent review notes (GLM 5.3 Flash)</h3>
                    <ul className="flag-list">
                      {result.flags.map((f, i) => (
                        <li key={i}>
                          <strong>
                            {f.kind} · {f.severity} · {f.affectedSide.toUpperCase()} · {f.topic}
                          </strong>
                          <span>{f.detail}</span>
                        </li>
                      ))}
                    </ul>
                    <label className="check-row">
                      <input
                        type="checkbox"
                        checked={reviewed}
                        onChange={(e) => void toggleReviewed(e.target.checked)}
                      />
                      <span>
                        I’ve checked these notes and updated terms where needed.
                      </span>
                    </label>
                  </div>
                ) : (
                  <p className="sheet-note">
                    {result.meta?.auditStatus === "unavailable"
                      ? "Independent review was temporarily unavailable. Check all terms against the original accounts."
                      : "Independent review found no extraction errors or omissions."}
                  </p>
                )}

                <ul className="evidence-list">
                  {rows.map((term, i) => (
                    <li key={i} className="evidence-row">
                      <div>
                        <strong>{term.topic}</strong>
                        <span className="evidence-meta">
                          {term.status} · {term.decisionSource}
                          {i < result.terms.length
                            ? ` · ${Math.round(term.confidence * 100)}%`
                            : " · Added by participants"}
                        </span>
                        {term.value && (
                          <span className="evidence-agreed">
                            Agreed: {term.value}
                          </span>
                        )}
                      </div>
                      <div className="evidence-row-actions">
                        <button
                          type="button"
                          className="text-action"
                          onClick={() => {
                            setActiveSheet(null);
                            openClarification(i);
                          }}
                        >
                          {t.edit}
                        </button>
                        {mode === "single-device-demo" &&
                          i >= result.terms.length && (
                            <button
                              type="button"
                              className="icon-btn"
                              aria-label={`Remove ${term.topic}`}
                              onClick={() => {
                                setRows((old) => old.filter((_, j) => j !== i));
                                setVersion((v) => v + 1);
                                setChecked({ a: false, b: false });
                                setConfirmTimes({ a: null, b: null });
                              }}
                            >
                              <Trash2 size={14} strokeWidth={1.8} />
                            </button>
                          )}
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="sheet-actions">
                  <button
                    type="button"
                    className="btn btn--chip"
                    disabled={rows.length >= 16}
                    onClick={() => void addExtraTerm()}
                  >
                    <Plus size={15} strokeWidth={1.9} />
                    {t.addTerm}
                  </button>
                </div>
              </div>
            ) : detailsTab === "originals" ? (
              <div className="originals-grid">
                {sides.map((s) => (
                  <div key={s} className={`original-box original-box--${s}`}>
                    <span className={`side-tag side-tag--${s}`}>
                      Participant {s.toUpperCase()} · {languages[people[s].language]}
                    </span>
                    <p lang={people[s].language}>{people[s].text}</p>
                  </div>
                ))}
              </div>
            ) : (
              <ul className="history-list">
                {history.map((h, i) => (
                  <li key={i}>
                    <strong>
                      v{h.version} · {h.topic}
                    </strong>
                    <span>
                      {h.value || "(cleared)"} — {h.by.toUpperCase()} ·{" "}
                      {new Date(h.at).toLocaleTimeString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Sheet>

      {/* Listen & Translate */}
      <Sheet
        open={activeSheet === "listen"}
        onClose={() => setActiveSheet(null)}
        title={stage === "confirm" ? "Listen & translate" : "Listen to differences"}
        subtitle="Powered by Mayura translation and Bulbul speech"
        wide
      >
        <div className="listen-sheet">
          {people.a.language !== people.b.language && (
            <div className="segmented" role="tablist" aria-label="Participant language">
              {sides.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="tab"
                  aria-selected={listenSide === s}
                  className={listenSide === s ? "is-active" : ""}
                  onClick={() => setListenSide(s)}
                >
                  Participant {s.toUpperCase()} ({languages[people[s].language]})
                </button>
              ))}
            </div>
          )}
          <ReadoutPanel
            key={`${stage}-${listenSide}-${people[listenSide].language}`}
            text={
              stage === "confirm"
                ? sharedSummaryText
                : originalIssuesText || sharedSummaryText
            }
            initial={people[listenSide].language}
          />
        </div>
      </Sheet>

      {/* Optional Dubbing */}
      <Sheet
        open={activeSheet === "dub"}
        onClose={() => setActiveSheet(null)}
        title="Translate a recording"
        subtitle="Separate translated audio copy — does not change your agreement"
      >
        <DubPanel
          defaultSource={people.a.language}
          defaultTarget={
            people.b.language !== people.a.language
              ? people.b.language
              : people.a.language === "en"
                ? "hi"
                : "en"
          }
        />
      </Sheet>

      {/* About / AI / Privacy */}
      <Sheet
        open={activeSheet === "about"}
        onClose={() => setActiveSheet(null)}
        title={t.aboutTitle}
        subtitle="Voice-first multilingual agreement verification"
        wide
      >
        <div className="segmented" role="tablist" aria-label="About sections">
          <button
            type="button"
            role="tab"
            aria-selected={aboutTab === "how"}
            className={aboutTab === "how" ? "is-active" : ""}
            onClick={() => setAboutTab("how")}
          >
            {t.howItWorks}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={aboutTab === "tech"}
            className={aboutTab === "tech" ? "is-active" : ""}
            onClick={() => setAboutTab("tech")}
          >
            {t.sarvamTech}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={aboutTab === "privacy"}
            className={aboutTab === "privacy" ? "is-active" : ""}
            onClick={() => setAboutTab("privacy")}
          >
            Privacy & limits
          </button>
        </div>

        {aboutTab === "how" ? (
          <div className="about-copy">
            <ol className="how-list">
              <li>
                Create a <strong>Blind Room</strong> (shareable link & QR code)
                or use single-device demo mode. Each person speaks or types their
                understanding privately.
              </li>
              <li>
                Both submissions stay locked and hidden server-side until both
                participants finish. Only then does PAKKA? compare them.
              </li>
              <li>
                Deterministic checks catch exact money, tax, date, duration, and
                quantity gaps; Sarvam Prism detects ambiguity; Token Factory
                independently audits omissions and errors.
              </li>
              <li>
                Resolve one item at a time by voice or text, confirm the exact
                same version together, and save a bilingual printable receipt.
                Any edit clears both confirmations.
              </li>
            </ol>
          </div>
        ) : aboutTab === "tech" ? (
          <div className="about-copy">
            <p className="sheet-copy">
              PAKKA? integrates all 11 Sarvam products across 10 Indian languages
              plus English. Optional media and agent features only run on request.
            </p>
            <ul className="tech-list">
              {TECH_ROWS.map(([name, role]) => (
                <li key={name}>
                  <strong>{name}</strong>
                  <span>{role}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="about-copy">
            <ul className="how-list">
              <li>
                <strong>Credentials stay server-side.</strong> All Sarvam keys
                and room encryption keys are server-only environment variables.
              </li>
              <li>
                <strong>Explicit media processing.</strong> Audio recordings and
                documents are sent to Sarvam only when you tap Record, Read
                document, or confirm a file upload.
              </li>
              <li>
                <strong>Blind room storage.</strong> Live rooms expire after 24h.
                On stateless deployments without Redis/KV, PAKKA? uses AES-256-GCM
                encrypted sealed links — Participant A’s text is never readable
                until Participant B locks their side.
              </li>
              <li>
                <strong>Not legal advice.</strong> {tx.legalDisclaimer}
              </li>
            </ul>
          </div>
        )}
      </Sheet>

      {/* Reset confirmation */}
      <Sheet
        open={activeSheet === "reset"}
        onClose={() => setActiveSheet(null)}
        title={t.resetTitle}
        subtitle={t.resetSub}
      >
        <div className="sheet-actions">
          <button
            type="button"
            className="btn btn--quiet"
            onClick={() => setActiveSheet(null)}
          >
            {t.keepWorking}
          </button>
          <button
            type="button"
            className="btn btn--danger"
            onClick={restartAll}
          >
            {t.clearRestart}
          </button>
        </div>
      </Sheet>
    </MotionConfig>
  );
}
