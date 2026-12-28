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
  UsersRound,
  MonitorSmartphone,
  Play,
  Trash2,
} from "lucide-react";
import type { Comparison } from "../lib/compare";
import { languages, type Language } from "../lib/languages";
import { canAutoAccept, issues, summary, type Row } from "../lib/summary";
import { DEMO_SCENARIOS, type DemoScenario } from "../lib/demo-scenarios";
import type { ReceiptChange, ReceiptMeta } from "../lib/receipt";
import { guideUI } from "../lib/guide-ui";
import { handoffUI } from "../lib/handoff-ui";
import { dialogUI } from "../lib/dialog-ui";
import { UI } from "../lib/ui";
import { EXTRA_UI } from "../lib/ui-extra";
import { LanguagePicker, deviceHeaders, message, post } from "./controls";
import { Guide, type ResolvedBeat } from "./components/Guide";
import { RoomAccount } from "./components/RoomAccount";
import { Presence } from "./components/Presence";
import {
  decide,
  nextIssue,
  type Proposal,
  type Decision,
} from "../lib/resolution";
import {
  buildMediatorContext,
  createMutationKey,
  type LocalDraft,
  type MediationState,
} from "../lib/mediation-state";
import type { RoomEvent } from "../lib/rooms";
import { LivingField, type FieldState } from "./components/LivingField";
import { StageHeader } from "./components/StageHeader";
import { VoiceCapture, DictateControl } from "./components/VoiceCapture";
import { CompareReveal } from "./components/CompareReveal";
import { ClarifyStage } from "./components/ClarifyStage";
import { AgreementStage } from "./components/AgreementStage";
import { ReadoutPanel } from "./components/ReadoutPanel";
import { Sheet } from "./components/Sheet";
import { EvidencePanel } from "./jobs";
import { MediatorPanel } from "./components/MediatorPanel";
import { DubPanel } from "./optional";
import { DemoPicker } from "./components/DemoPicker";
import { IssueEvidence } from "./components/IssueEvidence";
import { IdleHint } from "./components/IdleHint";
import { FirstTimeTour } from "./components/FirstTimeTour";
import {
  RoomInviteView,
  RoomSetupForm,
  type RoomMode,
} from "./components/RoomPanel";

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
  | "invite"
  | "room";

type LiveRoomPayload = {
  proposal: Proposal | null;
  lastEvent?: RoomEvent | null;
  revision: number;
  outcome?: string;
  deduplicated?: boolean;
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

const ease = [0.22, 1, 0.36, 1] as const;

const TECH_NAMES = [
  "Sarvam 105B",
  "Token Factory (GLM 5.3 Flash)",
  "Sarvam Prism",
  "Saaras v4",
  "Dictate",
  "Mayura v1",
  "Bulbul v4 Flash",
  "Document AI",
  "Voice Agents",
  "Content Studio",
  "Sarvam Cowork",
] as const;

export default function Workspace({ configured }: { configured: boolean }) {
  const [stage, setStage] = useState<Stage>("home");
  const [people, setPeople] = useState<Record<Side, Person>>(blank);
  const [homeLanguage, setHomeLanguage] = useState<Language>("en");
  const [result, setResult] = useState<Comparison>();
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [checked, setChecked] = useState({ a: false, b: false });
  const [confirmTimes, setConfirmTimes] = useState<{
    a: string | null;
    b: string | null;
  }>({
    a: null,
    b: null,
  });
  const [version, setVersion] = useState(1);
  const [history, setHistory] = useState<ReceiptChange[]>([]);
  const [mode, setMode] = useState<ReceiptMeta["mode"]>("single-device-demo");
  const [reviewed, setReviewed] = useState(false);
  const [dictateLanguage, setDictateLanguage] = useState<Language>("en");
  const [focus, setFocus] = useState<number>();
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [localDraft, setLocalDraft] = useState<LocalDraft | null>(null);
  const [counteringProposalId, setCounteringProposalId] = useState<
    string | null
  >(null);
  const [resolvedBeat, setResolvedBeat] = useState<ResolvedBeat | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [sendingProposal, setSendingProposal] = useState(false);
  const [acceptingProposal, setAcceptingProposal] = useState(false);
  const [mediationState, setMediationState] =
    useState<MediationState>("ready");
  const [speaker, setSpeaker] = useState<Side>("a");
  const [lastReply, setLastReply] = useState<{
    index: number;
    version: number;
    text: string;
  }>();
  const [notice, setNotice] = useState("");
  const latest = useRef({ id: "", revision: -1, version: -1, reviewed: false });
  const lastEventKey = useRef("");
  const resolvedTimer = useRef<number | undefined>(undefined);
  const pendingAdvance = useRef<{
    rows: Row[];
    reviewed: boolean;
    after?: number;
  } | null>(null);
  const session = useRef(0);
  const mutating = useRef(false);
  const [dock, setDock] = useState<"closed" | "expanded" | "compact">("closed");
  const [inCall, setInCall] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);
  const [docTargetSide, setDocTargetSide] = useState<Side>("a");
  const [detailsTab, setDetailsTab] = useState<
    "notes" | "originals" | "history"
  >("notes");
  const [aboutTab, setAboutTab] = useState<"how" | "tech" | "privacy">("how");
  const [listenSide, setListenSide] = useState<Side>("a");
  const [returnToEditor, setReturnToEditor] = useState(false);
  const [autoNext, setAutoNext] = useState<null | "capture-b" | "ready">(null);
  const [isSnapshot, setIsSnapshot] = useState(false);
  const [snapshotDate, setSnapshotDate] = useState<string | undefined>();
  const [joining, setJoining] = useState(false);
  const [joinAttempt, setJoinAttempt] = useState(0);
  const [tour, setTour] = useState(false);
  const [roomModeInfo, setRoomModeInfo] = useState<RoomMode | null>(null);
  const [roomId, setRoomId] = useState("");
  const [roomLabel, setRoomLabel] = useState("");
  const [roomToken, setRoomToken] = useState("");
  const [roomRole, setRoomRole] = useState<Side | undefined>();
  const [roomDraftMode, setRoomDraftMode] = useState<"live" | "sealed" | null>(
    null,
  );
  const [sealedEnvelope, setSealedEnvelope] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [otherLocked, setOtherLocked] = useState(false);
  const [seatBJoined, setSeatBJoined] = useState(false);
  const [roomBusy, setRoomBusy] = useState(false);

  const autoTimer = useRef<number | undefined>(undefined);
  const compareAbort = useRef<AbortController | null>(null);
  const amplitudeRef = useRef<number>(0);

  const t = UI[homeLanguage];
  const g = guideUI[homeLanguage];
  const h = handoffUI[homeLanguage];
  const d = dialogUI[homeLanguage];
  const tx = EXTRA_UI[homeLanguage];
  const gRef = useRef(g);
  gRef.current = g;
  const hRef = useRef(h);
  hRef.current = h;
  const tRef = useRef(t);
  tRef.current = t;

  const clearResolvedBeat = useCallback(() => {
    if (resolvedTimer.current !== undefined) {
      clearTimeout(resolvedTimer.current);
      resolvedTimer.current = undefined;
    }
    const pending = pendingAdvance.current;
    pendingAdvance.current = null;
    setResolvedBeat(null);
    if (pending) {
      const idx = nextIssue(pending.rows, pending.after);
      setFocus(idx);
      if (idx === undefined && pending.reviewed) {
        setDock("closed");
        setInCall(false);
        setStage("confirm");
      } else {
        setStage("clarify");
      }
    }
  }, []);

  const triggerResolvedBeat = useCallback(
    (
      beat: ResolvedBeat,
      nextRows: Row[],
      nextReviewed: boolean,
      after?: number,
    ) => {
      if (resolvedTimer.current !== undefined) {
        clearTimeout(resolvedTimer.current);
      }
      pendingAdvance.current = {
        rows: nextRows,
        reviewed: nextReviewed,
        after,
      };
      setResolvedBeat(beat);
      setStage("clarify");
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      resolvedTimer.current = window.setTimeout(
        () => {
          resolvedTimer.current = undefined;
          clearResolvedBeat();
        },
        reduced ? 600 : 1650,
      );
    },
    [clearResolvedBeat],
  );

  useEffect(() => {
    return () => {
      if (resolvedTimer.current !== undefined)
        clearTimeout(resolvedTimer.current);
    };
  }, []);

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

  const syncFromLiveRoom = useCallback(
    (r: LiveRoomPayload, epoch?: number) => {
      if (epoch !== undefined && session.current !== epoch) return;
      const last = latest.current;
      if (last.id === r.id && last.revision >= r.revision) return;
      const isInitialSync = last.id !== r.id || last.version === -1;
      latest.current = {
        id: r.id,
        revision: r.revision,
        version: r.comparison ? r.version : -1,
        reviewed: r.reviewed,
      };
      setReconnecting(false);
      setRoomDraftMode("live");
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
        if (isInitialSync) setError("");
        const ev = r.lastEvent;
        const evKey = ev
          ? `${ev.version}:${ev.type}:${ev.proposalId ?? ""}:${ev.at}`
          : "";
        const isNewEvent = !isInitialSync && !!evKey && evKey !== lastEventKey.current;
        if (evKey) lastEventKey.current = evKey;

        setProposal(r.proposal);
        // Any pending server proposal stops live voice capture so neither side sits on an open mic.
        if (r.proposal) {
          setLocalDraft(null);
          setCounteringProposalId(null);
          setDock("closed");
          setInCall(false);
        }

        const otherLabel =
          r.role === "a" ? tRef.current.participantB : tRef.current.participantA;

        if (
          last.id !== r.id ||
          last.version !== r.version ||
          last.reviewed !== r.reviewed
        ) {
          const accepted =
            isNewEvent &&
            ev?.type === "proposal_accepted" &&
            !r.proposal &&
            !!ev.topic &&
            !!ev.value;

          if (ev?.type === "proposal_withdrawn" && isNewEvent) {
            setCounteringProposalId(null);
            setLocalDraft(null);
            setNotice(
              ev.by === r.role
                ? hRef.current.youWithdrewNotice
                : hRef.current.withdrewNotice(otherLabel),
            );
          } else if (ev?.type === "proposal_declined" && isNewEvent) {
            setCounteringProposalId(null);
            setLocalDraft(null);
            setNotice(hRef.current.declinedNotice(otherLabel));
          } else if (
            (ev?.type === "proposal_sent" ||
              ev?.type === "counteroffer_sent") &&
            isNewEvent &&
            ev.by === r.role
          ) {
            setLocalDraft(null);
            setCounteringProposalId(null);
            setNotice("");
          } else if (!accepted) {
            setNotice(
              !r.proposal &&
                last.version !== r.version &&
                r.history.at(-1)?.version === r.version &&
                r.history.at(-1)?.value !== "(added term)"
                ? gRef.current.resolvedTopic(r.history.at(-1)!.topic)
                : "",
            );
          }

          if (r.proposal) {
            setActiveSheet(null);
            setFocus(r.proposal.index);
            if (resolvedTimer.current !== undefined) {
              clearTimeout(resolvedTimer.current);
              resolvedTimer.current = undefined;
              pendingAdvance.current = null;
              setResolvedBeat(null);
            }
            setStage("clarify");
          } else if (accepted) {
            setActiveSheet(null);
            setCounteringProposalId(null);
            setLocalDraft(null);
            setNotice("");
            triggerResolvedBeat(
              { topic: ev!.topic!, value: ev!.value!, version: r.version },
              r.rows,
              r.reviewed,
              ev!.index,
            );
          } else {
            const needsReview = nextIssue(r.rows) !== undefined || !r.reviewed;
            if (needsReview) {
              setFocus(nextIssue(r.rows));
              setActiveSheet(null);
              setStage("clarify");
            } else {
              setDock("closed");
              setInCall(false);
              setStage("confirm");
            }
          }
        }
        setResult(r.comparison);
        setRows(r.rows);
        setReviewed(r.reviewed);
      }
    },
    [triggerResolvedBeat],
  );

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3400);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    document.querySelector(".stage-host")?.scrollTo(0, 0);
    setIsRecording(false);
  }, [stage, focus, version]);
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
    if (activeSheet !== "room" || roomModeInfo) return;
    fetch("/api/rooms", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((info: RoomMode | null) => {
        if (info) setRoomModeInfo(info);
        else setError(gRef.current.roomsCheckFailed);
      })
      .catch(() => setError(gRef.current.roomsUnreachable));
  }, [activeSheet, roomModeInfo]);

  useEffect(() => {
    const initial = session.current;
    const hash = window.location.hash;
    if (hash.startsWith("#seal=")) {
      let env: string;
      try {
        env = decodeURIComponent(hash.slice(6));
      } catch {
        setError(gRef.current.invalidSealedLink);
        return;
      }
      if (env.startsWith("v1.s.")) {
        const parts = env.split(".");
        const id = parts[2] || "SEALED";
        setSealedEnvelope(env);
        setRoomId(id);
        setRoomLabel(gRef.current.encryptedAgreementTitle);
        setRoomRole("b");
        setRoomDraftMode("sealed");
        setMode("blind-room-sealed");

        setStage("room-join");
        return;
      }
    }

    const params = new URLSearchParams(window.location.search);
    const code = params.get("room")?.trim().toUpperCase();
    if (!code) return;
    if (!/^[A-Z0-9]{6,12}$/.test(code)) {
      setError(gRef.current.roomNotFound);
      return;
    }
    const ctrl = new AbortController();
    const key = "pakka:room:" + code;
    const stale = () => ctrl.signal.aborted || initial !== session.current;
    async function restore() {
      setJoining(true);
      setError("");
      let token = "";
      try { token = sessionStorage.getItem(key) || ""; } catch { /* optional */ }
      try {
        const response = await fetch("/api/rooms/" + code + (token ? "" : "?preview=1"), {
          headers: { ...deviceHeaders(), ...(token ? { Authorization: "Bearer " + token } : {}) },
          cache: "no-store", signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(12000)]),
        });
        if (!response.ok) throw new Error([401,403,404].includes(response.status) ? gRef.current.roomNotFound : gRef.current.roomsUnreachable);
        const data = await response.json();
        if (stale()) return;
        if (token) {
          setRoomToken(token);
          syncFromLiveRoom(data);
          if (data.role === "a") setInviteUrl(location.origin + "/?room=" + code);
          if (!data.comparison) setStage(data.ownSubmission ? "room-wait" : data.role === "a" ? "capture-a" : "room-join");
        } else if (data.seatBJoined) {
          setError("Both places are taken. Return to the original tab or create a new room.");
        } else {
          setRoomId(data.id);
          setRoomLabel(data.label);
          setRoomRole("b");
          setRoomDraftMode("live");
          setMode("blind-room-live");
          setStage("room-join");
        }
      } catch (err) {
        if (!stale()) setError(err instanceof Error && err.message === gRef.current.roomNotFound ? err.message : gRef.current.roomsUnreachable);
      } finally {
        if (!stale()) setJoining(false);
      }
    }
    void restore();
    return () => ctrl.abort();
  }, [syncFromLiveRoom, joinAttempt]);

  // Poll live room when Participant A/B is inside a synced room, with offline/reconnect
  // and clean expired/deleted room handling so clients never spin forever.
  useEffect(() => {
    if (mode !== "blind-room-live" || !roomId || !roomToken) return;
    if (!["room-wait", "reveal", "clarify", "confirm", "processing"].includes(stage)) return;
    let active = true;
    let inFlight = false;
    let backoffUntil = 0;
    const poll = async () => {
      if (inFlight || !active || Date.now() < backoffUntil) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        if (active) setReconnecting(true);
        return;
      }
      try {
        inFlight = true;
        const res = await fetch(`/api/rooms/${roomId}`, {
          headers: {
            Authorization: `Bearer ${roomToken}`,
            ...deviceHeaders(),
          },
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        });
        if (!active) return;
        if (res.status === 404 || res.status === 401 || res.status === 403) {
          // Room expired, deleted, or token revoked: stop polling cleanly!
          active = false;
          try {
            window.sessionStorage.removeItem("pakka:room:" + roomId);
          } catch {
            // optional
          }
          restartAll();
          setError(
            res.status === 404
              ? "This room has expired or was deleted. Start a new room to continue."
              : "Your access to this room is no longer valid. Reopen your room link or start a new room.",
          );
          return;
        }
        if (res.status === 429) {
          backoffUntil = Date.now() + Math.min(60, Number(res.headers.get("Retry-After")) || 10) * 1000;
          setReconnecting(true);
          return;
        }
        if (!res.ok) throw new Error();
        const data: LiveRoomPayload = await res.json();
        if (!active) return;
        syncFromLiveRoom(data);
        setReconnecting(false);
        setError((old) => (old === gRef.current.syncPaused ? "" : old));
      } catch {
        if (active) {
          setReconnecting(true);
          setError(gRef.current.syncPaused);
        }
      } finally {
        inFlight = false;
      }
    };
    const onOffline = () => {
      if (active) setReconnecting(true);
    };
    const onOnline = () => {
      if (active) void poll();
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    if (!navigator.onLine) onOffline();
    const timer = window.setInterval(poll, 1800);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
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

  const live = mode === "blind-room-live";
  const effectiveRole: Side = live && roomRole ? roomRole : speaker;
  async function onDecision(
    command: Decision,
    by: Side,
    transcript?: string,
  ): Promise<{ ok: boolean; action?: string; code?: string }> {
    if (mutating.current) return { ok: false };
    const current = session.current;
    if (command.action === "update" || command.action === "send_proposal") {
      setLastReply(
        transcript
          ? { index: command.index, version: version + 1, text: transcript }
          : undefined,
      );
    }
    setError("");
    if (live) {
      if (!roomToken || !roomId || by !== roomRole) return { ok: false };
      const isSending =
        command.action === "send_proposal" ||
        (command.action === "update" && !!command.confirmSend);
      const isAccepting = command.action === "approve";
      const idempotencyKey =
        command.idempotencyKey ?? createMutationKey(command.action);
      mutating.current = true;
      setRoomBusy(true);
      if (isSending) setSendingProposal(true);
      if (isAccepting) setAcceptingProposal(true);
      try {
        const bodyPayload: Record<string, unknown> = {
          expectedVersion: version,
          idempotencyKey,
        };
        if (
          command.action === "update" ||
          command.action === "send_proposal"
        ) {
          bodyPayload.index = command.index;
          bodyPayload.value = command.value;
          if (command.action === "send_proposal" || command.confirmSend) {
            bodyPayload.confirmSend = true;
          }
          if (command.expectedProposalId !== undefined) {
            bodyPayload.expectedProposalId = command.expectedProposalId;
          }
        } else if (command.proposalId) {
          bodyPayload.proposalId = command.proposalId;
        }
        const endpointAction =
          command.action === "send_proposal" ? "send_proposal" : command.action;
        const res = await fetch(`/api/rooms/${roomId}/${endpointAction}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + roomToken,
            ...deviceHeaders(),
          },
          body: JSON.stringify(bodyPayload),
          signal: AbortSignal.timeout(15000),
        });
        const data = (await res.json().catch(() => ({}))) as LiveRoomPayload & {
          error?: string;
          code?: string;
          room?: LiveRoomPayload;
        };
        if (current !== session.current) return { ok: false };
        if (!res.ok) {
          if (data.room) {
            syncFromLiveRoom(data.room);
          }
          const errMsg = data.error || g.couldNotSave;
          setError(errMsg);
          return { ok: false, code: data.code };
        }
        syncFromLiveRoom(data);
        setReconnecting(false);
        return { ok: true, action: data.outcome as string };
      } catch (e) {
        if (current === session.current) {
          const isTimeout =
            (e as { name?: string })?.name === "TimeoutError" ||
            (e as { name?: string })?.name === "AbortError";
          setError(
            isTimeout
              ? "The request timed out. Tap retry to safely sync."
              : message(e),
          );
          if (isTimeout) setReconnecting(true);
        }
        return { ok: false, code: "network_error" };
      } finally {
        mutating.current = false;
        setRoomBusy(false);
        setSendingProposal(false);
        setAcceptingProposal(false);
      }
    }
    const result = decide(rows, proposal, by, command);
    if (!result.ok) {
      setError(result.error);
      return { ok: false, code: result.code };
    }
    setChecked({ a: false, b: false });
    setConfirmTimes({ a: null, b: null });
    setProposal(result.proposal);
    if (result.action !== "await_other") setVersion(version + 1);
    if (result.action === "await_other") {
      setDictateLanguage(people[by === "a" ? "b" : "a"].language);
    }
    if (result.action === "apply") {
      const { index, value, by: author } = result.applied;
      const topic = rows[index].topic;
      setRows(result.rows);
      setHistory((old) => [
        ...old.slice(-49),
        {
          version: version + 1,
          by: author,
          topic,
          value,
          at: new Date().toISOString(),
        },
      ]);
      setNotice("");
      setSpeaker(isSnapshot ? "a" : by);
      setDictateLanguage(people[isSnapshot ? "a" : by].language);
      setDock("closed");
      setInCall(false);
      triggerResolvedBeat(
        { topic, value, version: version + 1 },
        result.rows,
        reviewed,
        index,
      );
    } else if (result.action === "withdrawn") {
      const otherLabel = by === "a" ? t.participantB : t.participantA;
      setNotice(h.withdrewNotice(otherLabel));
      setLocalDraft(null);
      setCounteringProposalId(null);
    } else if (result.action === "declined") {
      const otherLabel = by === "a" ? t.participantB : t.participantA;
      setNotice(h.declinedNotice(otherLabel));
      setLocalDraft(null);
      setCounteringProposalId(null);
    } else if (result.proposal) {
      setSpeaker(result.proposal.by);
      setFocus(result.proposal.index);
      setStage("clarify");
    } else {
      advance(rows);
    }
    return { ok: true, action: result.action };
  }

  const hasDraft =
    sides.some((s) => people[s].text.trim().length > 0) || !!result || !!roomId;
  const bothConfirmed = checked.a && checked.b;
  const openCount = rows.filter((r) => !r.value.trim()).length;
  const hasConflictOrUnclear =
    rows.some((r) => r.status !== "aligned") || (result?.flags.length ?? 0) > 0;

  const isOnlineHandoffFocused =
    stage === "clarify" &&
    (!!resolvedBeat || sendingProposal ||
      (!!proposal &&
        (!live || proposal.approvals[effectiveRole] ||
          (proposal.by !== effectiveRole &&
            counteringProposalId !== proposal.id))));

  const fieldState: FieldState = useMemo(() => {
    if (isRecording) return "listening";
    if (resolvedBeat) return "agreed";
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
        return "awaiting";
      case "capture-b":
        return people.b.text.trim().length >= 2 ? "ready" : "waiting";
      case "processing":
        return "comparing";
      case "reveal":
        if (openCount === 0 && (reviewed || !(result?.flags.length ?? 0)))
          return "agreed";
        return hasConflictOrUnclear ? "conflict" : "ready";
      case "clarify":
        if (live && reconnecting) return "reconnecting";
        if (live && proposal) {
          if (proposal.approvals[effectiveRole]) return "awaiting";
          if (
            proposal.by !== effectiveRole &&
            counteringProposalId !== proposal.id
          ) {
            return "incoming";
          }
        }
        return "clarifying";
      case "confirm":
        return bothConfirmed ? "agreed" : "clarifying";
      default:
        return "idle";
    }
  }, [
    bothConfirmed,
    counteringProposalId,
    effectiveRole,
    hasConflictOrUnclear,
    live,
    isRecording,
    live,
    openCount,
    people,
    proposal,
    reconnecting,
    resolvedBeat,
    result?.flags.length,
    reviewed,
    roomRole,
    stage,
  ]);

  const activeSide: Side =
    stage === "clarify"
      ? live && roomRole
        ? roomRole
        : speaker
      : stage === "capture-b" || stage === "room-join"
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
    if (roomRole && (stage === "capture-a" || stage === "room-join"))
      changePerson(roomRole, { language: lang });
  }

  function clearRoomUrl() {
    if (window.location.search || window.location.hash) {
      window.history.replaceState({}, "", window.location.pathname);
    }
  }

  function startFresh() {
    session.current++;
    setSpeaker("a");
    setDictateLanguage(homeLanguage);
    if (resolvedTimer.current !== undefined) {
      clearTimeout(resolvedTimer.current);
      resolvedTimer.current = undefined;
    }
    pendingAdvance.current = null;
    lastEventKey.current = "";
    latest.current = { id: "", revision: -1, version: -1, reviewed: false };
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
    setProposal(null);
    setLocalDraft(null);
    setCounteringProposalId(null);
    setResolvedBeat(null);
    setReconnecting(false);
    setSendingProposal(false);
    setAcceptingProposal(false);
    setMediationState("ready");
    setNotice("");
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

  function restartAll() {
    session.current++;
    if (resolvedTimer.current !== undefined) {
      clearTimeout(resolvedTimer.current);
      resolvedTimer.current = undefined;
    }
    pendingAdvance.current = null;
    lastEventKey.current = "";
    setLastReply(undefined);
    latest.current = { id: "", revision: -1, version: -1, reviewed: false };
    setFocus(undefined);
    setProposal(null);
    setLocalDraft(null);
    setCounteringProposalId(null);
    setResolvedBeat(null);
    setReconnecting(false);
    setSendingProposal(false);
    setAcceptingProposal(false);
    setMediationState("ready");
    setSpeaker("a");
    setNotice("");
    setDictateLanguage("en");
    setIsRecording(false);
    setDock("closed");
    setInCall(false);
    cancelAutoAdvance();
    compareAbort.current?.abort();
    compareAbort.current = null;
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
    setLastReply(undefined);
    setStage("processing");
    setSpeaker("a");
    setNotice("");
    try {
      const response = await post("compare", payload, ctrl.signal);
      const data: Comparison = await response.json();
      if (ctrl.signal.aborted) return;
      setPeople(payload);
      setResult(data);
      const initialRows = data.terms.map((item) => ({
        ...item,
        value: canAutoAccept(item) ? item.a : "",
      }));
      setRows(initialRows);
      setVersion(1);
      setHistory([]);
      setReviewed(!data.flags.length);
      setChecked({ a: false, b: false });
      setConfirmTimes({ a: null, b: null });
      setDictateLanguage(payload.a.language);
      setListenSide(payload.b.language !== "en" ? "b" : "a");
      advance(initialRows, !data.flags.length);
    } catch (e) {
      if (ctrl.signal.aborted) {
        if (compareAbort.current === ctrl) setStage(returnStage);
        return;
      }
      setError(message(e));
      setStage(returnStage);
    }
  }

  function applyDemoSnapshot(scenario: DemoScenario) {
    if (!scenario.snapshot) return;
    setLastReply(undefined);
    session.current++;
    clearRoomUrl();
    setDock("closed");
    setInCall(false);
    setSpeaker("a");
    setNotice("");
    setError("");
    setLocalDraft(null);
    setCounteringProposalId(null);
    setProposal(null);
    setResolvedBeat(null);
    setReconnecting(false);
    setActiveSheet(null);
    setMode("single-device-demo");
    setIsSnapshot(true);
    setSnapshotDate(scenario.snapshotCapturedAt);
    setPeople({ a: { ...scenario.a }, b: { ...scenario.b } });
    setResult(scenario.snapshot);
    const initialRows = scenario.snapshot.terms.map((item) => ({
      ...item,
      value: canAutoAccept(item) ? item.a : "",
    }));
    setRows(initialRows);
    setVersion(1);
    setHistory([]);
    setReviewed(!scenario.snapshot.flags.length);
    setChecked({ a: false, b: false });
    setConfirmTimes({ a: null, b: null });
    advance(initialRows, !scenario.snapshot.flags.length);
  }

  // Blind Room handlers
  async function handleStartLiveRoom(created: {
    id: string;
    label: string;
    token: string;
  }) {
    setActiveSheet(null);
    setInviteUrl(window.location.origin + "/?room=" + created.id);
    window.history.replaceState({}, "", "/?room=" + created.id);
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
    setActiveSheet("invite");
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
    const attempt = session.current;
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
          signal: AbortSignal.timeout(15000),
        });
        const data = await res.json();
        if (attempt !== session.current) return;
        if (!res.ok)
          throw new Error(data.error || g.couldNotLock);
        syncFromLiveRoom(data);
        setInviteUrl(`${window.location.origin}/?room=${roomId}`);
        window.history.replaceState({}, "", `/?room=${roomId}`);
        if (data.otherLocked) await triggerLiveRoomCompare();
        else setStage("room-wait");
      } else {
        const res = await (
          await post("rooms/seal", {
            label: roomLabel || g.sharedAgreementDefault,
            text: people.a.text,
            language: people.a.language,
          })
        ).json();
        if (attempt !== session.current) return;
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
    const attempt = session.current;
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
        if (attempt !== session.current) return;
        setRoomId(res.roomId);
        setRoomLabel(res.label);
        setPeople({
          a: {
            text: res.submissions.a.text,
            language: res.submissions.a.language,
          },
          b: {
            text: res.submissions.b.text,
            language: res.submissions.b.language,
          },
        });
        setResult(res.comparison);
        setRows(res.rows);
        setReviewed(!res.comparison.flags.length);
        setVersion(res.version || 1);
        setHistory([]);
        setChecked({ a: false, b: false });
        setConfirmTimes({ a: null, b: null });
        setMode("blind-room-sealed");
        advance(res.rows, !res.comparison.flags.length);
        return;
      }

      // Live synced room: join seat B if we don't have a token yet, then lock B and compare
      let tok = roomToken;
      if (!tok) {
        const joinRes = await fetch(`/api/rooms/${roomId}/join`, {
          method: "POST",
        });
        const joinData = await joinRes.json();
        if (attempt !== session.current) return;
        if (!joinRes.ok)
          throw new Error(joinData.error || g.couldNotJoin);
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
        signal: AbortSignal.timeout(15000),
      });
      const subData = await subRes.json();
      if (attempt !== session.current) return;
      if (!subRes.ok)
        throw new Error(subData.error || g.couldNotLock);
      syncFromLiveRoom(subData);
      if (subData.otherLocked) await triggerLiveRoomCompare(tok);
      else setStage("room-wait");
    } catch (e) {
      if (attempt === session.current) {
        setError(message(e));
        setStage("room-join");
      }
    } finally {
      setRoomBusy(false);
    }
  }

  async function triggerLiveRoomCompare(tok = roomToken) {
    const epoch = session.current;
    if (!roomId || !tok) return;
    setError("");
    setStage("processing");
    try {
      const res = await fetch(`/api/rooms/${roomId}/compare`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tok}` },
        signal: AbortSignal.timeout(120000),
      });
      const data = await res.json();
      if (epoch !== session.current) return;
      if (latest.current.version !== -1) return;
      if (data.code === "compare_in_progress") {
        setStage("room-wait");
        return;
      }
      if (!res.ok) throw new Error(data.error || g.couldNotCompare);
      syncFromLiveRoom(data);
    } catch (e) {
      if (epoch !== session.current || latest.current.version !== -1) return;
      setError(message(e));
      setStage("room-wait");
    }
  }

  async function refreshLiveRoom() {
    const epoch = session.current;
    if (!roomId || !roomToken) return;
    try {
      const res = await fetch(`/api/rooms/${roomId}`, {
        headers: { Authorization: `Bearer ${roomToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        if (epoch === session.current) {
          setReconnecting(true);
          setError(g.couldNotRefresh);
        }
        return;
      }
      const data: LiveRoomPayload = await res.json();
      if (epoch !== session.current) return;
      setReconnecting(false);
      setError((old) =>
        old === gRef.current.syncPaused || old === gRef.current.couldNotRefresh
          ? ""
          : old,
      );
      syncFromLiveRoom(data);
      if (!data.comparison && data.locked.a && data.locked.b) {
        await triggerLiveRoomCompare();
      }
    } catch {
      if (epoch === session.current) {
        setReconnecting(true);
        setError(g.couldNotRefresh);
      }
    }
  }

  async function toggleConfirm(side: Side, value: boolean) {
    const epoch = session.current;
    if (live) {
      if (!roomId || !roomToken || roomRole !== side || roomBusy || reconnecting) return;
      setRoomBusy(true);
      setError("");
      try {
        const res = await fetch(`/api/rooms/${roomId}/confirm`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${roomToken}`,
          },
          body: JSON.stringify({ agreed: value, version }),
          signal: AbortSignal.timeout(15000),
        });
        const data = await res.json();
        if (!res.ok) {
          if (epoch !== session.current) return;
          setError(data.error || g.couldNotConfirm);
          await refreshLiveRoom();
          return;
        }
        syncFromLiveRoom(data, epoch);
      } catch {
        if (epoch === session.current) setError(g.connectionConfirmError);
      } finally {
        if (epoch === session.current) setRoomBusy(false);
      }
      return;
    }
    const now = value ? new Date().toISOString() : null;
    setChecked((old) => ({ ...old, [side]: value }));
    setConfirmTimes((old) => ({ ...old, [side]: now }));
  }

  async function toggleReviewed(val: boolean) {
    const epoch = session.current;
    if (!live) {
      setReviewed(val);
      if (!val) {
        setChecked({ a: false, b: false });
        setConfirmTimes({ a: null, b: null });
      }
    }
    if (live && roomId && roomToken) {
      try {
        const res = await fetch(`/api/rooms/${roomId}/review-notes`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${roomToken}`,
          },
          body: JSON.stringify({ reviewed: val, expectedVersion: version }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        syncFromLiveRoom(data, epoch);
      } catch (e) {
        setError(message(e));
      }
    }
  }

  function advance(items: Row[], notesDone = reviewed, after?: number) {
    const index = nextIssue(items, after);
    setFocus(index);
    if (index === undefined && notesDone) {
      setDock("closed");
      setInCall(false);
      setStage("confirm");
    } else setStage("clarify");
  }

  function openClarification(index?: number) {
    setFocus(proposal?.index ?? index ?? nextIssue(rows));
    setStage("clarify");
  }

  async function addExtraTerm() {
    const epoch = session.current;
    if (mode === "blind-room-live" && roomId && roomToken) {
      try {
        const res = await fetch(`/api/rooms/${roomId}/add-term`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${roomToken}`,
          },
          body: JSON.stringify({
            topic: g.additionalTerm,
            expectedVersion: version,
          }),
        });
        if (!res.ok) throw new Error(g.couldNotAddTerm);
        if (res.ok) {
          const data: LiveRoomPayload = await res.json();
          if (epoch !== session.current) return;
          syncFromLiveRoom(data);
          setActiveSheet(null);
          openClarification(data.rows.length - 1);
        }
      } catch {
        setError(g.couldNotAddTerm);
      }
      return;
    }
    const newIndex = rows.length;
    setRows((old) => [
      ...old,
      {
        topic: g.additionalTerm,
        category: "other",
        value: "",
        a: "",
        b: "",
        sourceExcerptA: "",
        sourceExcerptB: "",
        status: "missing",
        confidence: 1,
        explanation: d.addedByParticipants,
        question: g.agreedOnFor(g.additionalTerm),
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
    if (roomDraftMode || roomId) {
      setActiveSheet("reset");
      return;
    }
    if (!hasDraft || stage === "home") {
      setStage("home");
      return;
    }
    setActiveSheet("reset");
  }

  const activeMediatorRole: Side = effectiveRole;
  const mediatorContext = useMemo(
    () =>
      buildMediatorContext({
        mode: live ? "online_room" : "in_person",
        role: activeMediatorRole,
        rows,
        issueIndex: focus,
        version,
        serverProposal: proposal,
        localDraft,
        state: mediationState,
      }),
    [live, activeMediatorRole, rows, focus, version, proposal, localDraft, mediationState],
  );

  const showMediator =
    dock !== "closed" &&
    (!live || !isOnlineHandoffFocused) &&
    (stage === "reveal" || stage === "clarify");
  const openMediator = () => setDock("expanded");

  function leaveReview(next: "ready" | "confirm") {
    if (inCall && !window.confirm(d.endCallConfirm))
      return;
    setDock("closed");
    setInCall(false);
    setStage(next);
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
      : mode === "blind-room-sealed" ||
          (stage === "room-join" && !!sealedEnvelope)
        ? `${tx.sealedLinkBadge} · ${roomId}`
        : isSnapshot
          ? tx.demoModeBadge
          : g.person;

  const headerStep = (() => {
    switch (stage) {
      case "home":
        return {};
      case "capture-a":
        return {
          onHome: goHomeFromHeader,
          stepLabel: t.stepA,
          stepIndex: 0,
          stepTotal: 4,
        };
      case "room-wait":
        return {
          onHome: goHomeFromHeader,
          stepLabel: g.waitingStep,
          stepIndex: 1,
          stepTotal: 4,
        };
      case "room-join":
        return {
          onHome: goHomeFromHeader,
          stepLabel: t.stepB,
          stepIndex: 1,
          stepTotal: 4,
        };
      case "capture-b":
        return {
          onHome: goHomeFromHeader,
          stepLabel: t.stepB,
          stepIndex: 1,
          stepTotal: 4,
        };
      case "ready":
        return {
          onHome: goHomeFromHeader,
          stepLabel: t.stepEdit,
          stepIndex: 1,
          stepTotal: 4,
        };
      case "processing":
        return { stepLabel: t.stepComparing, stepIndex: 2, stepTotal: 4 };
      case "reveal":
        return {
          onHome: goHomeFromHeader,
          stepLabel: t.stepCompare,
          stepIndex: 2,
          stepTotal: 4,
        };
      case "clarify":
        return {
          onHome: goHomeFromHeader,
          stepLabel: t.stepClarify,
          stepIndex: 2,
          stepTotal: 4,
        };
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

  const hintMode = isSnapshot
    ? "example"
    : live || roomDraftMode || sealedEnvelope
      ? "online"
      : "in-person";
  const hint = (() => {
    if (
      tour ||
      activeSheet ||
      error ||
      autoNext ||
      roomBusy ||
      isRecording ||
      reconnecting ||
      showMediator ||
      resolvedBeat ||
      sendingProposal ||
      acceptingProposal
    )
      return;
    const tip = (step: string, en: string, localized: string) => (
      <IdleHint step={hintMode + "-" + step} language={homeLanguage}>
        {homeLanguage === "en" ? en : localized}
      </IdleHint>
    );
    switch (stage) {
      case "capture-a":
      case "capture-b":
        if (roomDraftMode) return; // RoomAccount handles its own review step.
        if (returnToEditor)
          return tip(
            "edit",
            "Edit the original words, then use the arrow to save this side.",
            t.editSub,
          );
        return stage === "capture-a"
          ? tip(
              stage,
              "Start with the price, deadline or what’s included. Tap the arrow to hand over to B.",
              t.placeholderA + " · " + t.nextB,
            )
          : tip(
              stage,
              "Enter your own version before comparing. The arrow opens both accounts for review.",
              t.placeholderB + " · " + t.reviewBothBtn,
            );
      case "ready":
        return tip(
          stage,
          "Check both accounts. Edit either one here, then continue to compare the terms.",
          t.editSub,
        );
      case "reveal":
        return tip(
          stage,
          "Open a term to see the original words. Resolve any differences before confirming.",
          t.details + " · " + t.resolveDiffs,
        );
      case "clarify":
        if (["processing", "listening", "error"].includes(mediationState))
          return;
        if (focus === undefined)
          return tip(
            "notes",
            "Review the flagged items together, then check the box when you’re done.",
            t.checkNotesSub,
          );
        if (localDraft)
          return tip(
            "draft",
            "Your draft is private. Check the wording, then send it for the other person to review.",
            h.draftPrompt(roomRole === "a" ? t.participantB : t.participantA),
          );
        if (counteringProposalId)
          return tip(
            "counter",
            "Type or say the replacement wording. You can review it before sending.",
            h.counterPlaceholder,
          );
        if (proposal) {
          if (live)
            return proposal.by === roomRole
              ? tip(
                  "pending",
                  "The other person has the proposal. You can withdraw it if you need to change it.",
                  h.waitingSupport + " · " + h.withdrawProposal,
                )
              : tip(
                  "incoming",
                  "Accept only if the wording is right. Suggest a change to send a counteroffer.",
                  h.acceptProposal + " · " + h.suggestChange,
                );
          return tip(
            "approve",
            isSnapshot
              ? "You play both parts here. Approve once as A and once as B, or dismiss to change the wording."
              : "Each person approves separately. Pass the device when the name changes.",
            g.agreeOrDismissFirst,
          );
        }
        return tip(
          "choose",
          isSnapshot
            ? "Tap either person’s wording to try it, or type a compromise. You’ll take both turns."
            : "Choose either version or speak or type a compromise to preview it.",
          t.pickOrEnter,
        );
      case "confirm":
        if (bothConfirmed)
          return tip(
            "receipt",
            "Use Print or save PDF to keep a copy. Original excerpts are optional.",
            t.printPdf,
          );
        if (live && roomRole && checked[roomRole]) return;
        return tip(
          stage,
          live
            ? "Check the terms and tick your own box. Both participants must confirm the same version."
            : "Read every page, then take turns checking the two confirmation boxes.",
          t.confirmSub,
        );
    }
  })();

  return (
    <MotionConfig reducedMotion="user">
      <LivingField
        state={fieldState}
        activeSide={activeSide}
        amplitudeRef={amplitudeRef}
      />

      <div className={stage === "home" ? "shell landing" : "shell"}>
        <StageHeader
          {...headerStep}
          showLanguage
          language={homeLanguage}
          onLanguageChange={handleHomeLanguage}
          languageLabel={t.siteLanguage}
          homeAria={d.homeAria}
          stepAria={d.stepAria}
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

        {hint}
        <main className="stage-host">
          <div className="stage-clip">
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
                    <button className="mode-choice" disabled={joining} onClick={startFresh}>
                      <UsersRound size={24} />
                      <span>
                        <strong>{g.person}</strong>
                        <small>{g.device}</small>
                      </span>
                      <ArrowRight size={19} />
                    </button>
                    <button
                      className="mode-choice" disabled={joining}
                      onClick={() => setActiveSheet("room")}
                    >
                      <MonitorSmartphone size={24} />
                      <span>
                        <strong>{g.room}</strong>
                        <small>{g.separate}</small>
                      </span>
                      <ArrowRight size={19} />
                    </button>
                  </div>
                  <button
                    className="text-action try-link" disabled={joining}
                    onClick={() => applyDemoSnapshot(DEMO_SCENARIOS[0])}
                  >
                    <Play size={14} fill="currentColor" />
                    <span>{t.tryExample}</span>
                  </button>
                  {joining && <p role="status">{g.checkingRooms}</p>}
                  {error && (
                    <p className="inline-error" role="alert">
                      {error}
                      {error === g.roomsUnreachable && new URLSearchParams(location.search).has("room") && (
                        <button className="text-action" onClick={() => setJoinAttempt(v => v + 1)}>{h.retrySync}</button>
                      )}
                    </p>
                  )}
                </div>
                <div
                  className="voices-art"
                  role="img"
                  aria-label={g.voicesArtLabel}
                />
              </motion.section>
            )}

            {(stage === "room-join" ||
              (stage === "capture-a" && roomDraftMode)) &&
              roomRole && (
                <motion.section key="room-account" className="stage-wrap" initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-6}} transition={{duration:0.22,ease}}>
                  <RoomAccount
                    side={roomRole}
                    text={people[roomRole].text}
                    language={people[roomRole].language}
                    label={roomLabel}
                    siteLanguage={homeLanguage}
                    change={(fields) => {
                      setError("");
                      changePerson(roomRole, fields);
                    }}
                    recording={isRecording}
                    onRecording={setIsRecording}
                    amplitudeRef={amplitudeRef}
                    onDocument={() => {
                      setDocTargetSide(roomRole);
                      setActiveSheet("document");
                    }}
                    onInvite={
                      roomRole === "a" && live
                        ? () => setActiveSheet("invite")
                        : undefined
                    }
                    busy={roomBusy}
                    error={error}
                    onLock={roomRole === "a" ? lockRoomSideA : lockAndRevealAsB}
                  />
                </motion.section>
              )}

            {!roomDraftMode &&
              (stage === "capture-a" || stage === "capture-b") &&
              (() => {
                const side: Side = stage === "capture-a" ? "a" : "b";
                const isA = side === "a";

                const valid = captureValid(side);
                const nextTarget: "capture-b" | "ready" = returnToEditor
                  ? "ready"
                  : isA
                    ? "capture-b"
                    : "ready";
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
                        {isA ? t.sideA : t.sideBHidden}
                      </span>
                      <h1 className="stage-title">{t.tellSideTitle}</h1>
                      <p className="stage-sub">
                        {isA ? t.tellSideSubA : t.tellSideSubB}
                      </p>
                    </div>

                    <div className="transcript-lang-row">
                      <button
                        type="button"
                        className="text-action"
                        onClick={() => {
                          cancelAutoAdvance();
                          if (returnToEditor) setStage("ready");
                          else setStage(isA ? "home" : "capture-a");
                        }}
                      >
                        <ArrowLeft size={16} strokeWidth={1.8} />
                        {t.back}
                      </button>

                      <LanguagePicker
                        language={people[side].language}
                        change={(language) => changePerson(side, { language })}
                        label={g.languageLabel(side === "a" ? "A" : "B")}
                        compact
                      />
                    </div>
                    <VoiceCapture
                      composer={{
                        field: (
                          <textarea
                            aria-label={g.submissionLabel(
                              side === "a" ? "A" : "B",
                            )}
                            className="transcript-area"
                            rows={1}
                            lang={people[side].language}
                            maxLength={12000}
                            placeholder={t.placeholderA}
                            value={people[side].text}
                            onFocus={cancelAutoAdvance}
                            onChange={(e) => {
                              cancelAutoAdvance();
                              setError("");
                              changePerson(side, { text: e.target.value });
                            }}
                          />
                        ),
                        disabled: !valid || roomBusy,
                        nextLabel: returnToEditor
                          ? t.saveSide(side.toUpperCase())
                          : isA
                            ? t.nextB
                            : t.reviewBothBtn,
                        onNext: () => {
                          cancelAutoAdvance();
                          setStage(nextTarget);
                        },
                      }}
                      language={people[side].language}
                      siteLanguage={homeLanguage}
                      side={side}
                      t={t}
                      onText={(text) => {
                        appendText(side, text);
                        if (text.trim().length >= 2) {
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
                      <div
                        className="auto-advance-bar"
                        role="status"
                        aria-live="polite"
                      >
                        <span className="auto-advance-info">
                          <span
                            className="auto-advance-dot"
                            aria-hidden="true"
                          />
                          {autoNext === "capture-b"
                            ? t.autoToB
                            : t.autoToReview}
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
                <div className="guide">
                  <Presence state={otherLocked ? "thinking" : "waiting_remote"} />
                  <h1 className="guide-title" role="status">
                    {live
                      ? otherLocked
                        ? g.waitingBothLocked
                        : g.waitingFor(
                            roomRole === "a" ? t.participantB : t.participantA,
                          )
                      : g.shareSealedInvite}
                  </h1>
                  <p className="guide-note">
                    {live ? otherLocked ? (error || t.checkingTitle) : g.liveWaitNote : g.sealedWaitNote}
                  </p>
                  {roomRole === "a" && !otherLocked && (
                    <RoomInviteView
                      siteLanguage={homeLanguage}
                      roomId={roomId}
                      label={roomLabel}
                      inviteUrl={inviteUrl}
                      mode={live ? "live" : "sealed"}
                      otherLocked={otherLocked}
                      seatBJoined={seatBJoined}
                      onContinueAlone={() => {
                        setRoomDraftMode(null);
                        setMode("single-device-demo");
                        setRoomRole(undefined);
                        setRoomToken("");
                        setRoomId("");
                        clearRoomUrl();
                        setStage("capture-b");
                      }}
                    />
                  )}
                  {error && !otherLocked && (
                    <p role="alert" className="inline-error">
                      {error}
                    </p>
                  )}
                  {live && (
                    <button
                      className="text-action"
                      onClick={() => void refreshLiveRoom()}
                    >
                      {otherLocked ? g.retryComparison : g.checkStatus}
                    </button>
                  )}
                  <button
                    className="text-action"
                    onClick={() => setActiveSheet("reset")}
                  >
                    {t.startOver}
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
                    {modeBadgeLabel}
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
                          change={(language) =>
                            changePerson(side, { language })
                          }
                          label={g.languageLabel(side === "a" ? "A" : "B")}
                          compact
                        />
                      </div>
                      <textarea
                        aria-label={g.submissionLabel(side === "a" ? "A" : "B")}
                        className="ready-textarea"
                        lang={people[side].language}
                        maxLength={12000}
                        placeholder={
                          side === "a" ? t.placeholderA : t.placeholderB
                        }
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
                <div
                  className="processing-center"
                  role="status"
                  aria-live="polite"
                >
                  <Presence state="thinking" />
                  <h1 className="processing-title">{t.checkingTitle}</h1>
                  <p className="processing-sub">{t.checkingSub}</p>
                  <div className="processing-pulse" aria-hidden="true">
                    <span />
                  </div>

                  {!roomDraftMode && (
                    <button
                      type="button"
                      className="btn btn--ghost"
                      onClick={() => compareAbort.current?.abort()}
                    >
                      {t.cancel}
                    </button>
                  )}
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
                  siteLanguage={homeLanguage}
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
                {focus !== undefined && rows[focus] ? (
                  <Guide
                    transcript={
                      lastReply?.index === focus &&
                      lastReply.version === version &&
                      proposal?.by === (live ? roomRole : speaker)
                        ? lastReply.text
                        : undefined
                    }
                    rows={rows}
                    index={focus}
                    version={version}
                    proposal={proposal}
                    language={homeLanguage}
                    dictateLanguage={dictateLanguage}
                    changeLanguage={setDictateLanguage}
                    amplitudeRef={amplitudeRef}
                    onRecording={setIsRecording}
                    inCall={inCall}
                    room={
                      live && roomRole
                        ? { id: roomId, role: roomRole, token: roomToken }
                        : undefined
                    }
                    speaker={speaker}
                    setSpeaker={(s) => {
                      setSpeaker(s);
                      setDictateLanguage(people[s].language);
                    }}
                    localDraft={localDraft}
                    onLocalDraftChange={setLocalDraft}
                    counteringProposalId={counteringProposalId}
                    onCounteringChange={setCounteringProposalId}
                    resolvedBeat={resolvedBeat}
                    onDismissResolved={clearResolvedBeat}
                    reconnecting={reconnecting}
                    onRetrySync={() => void refreshLiveRoom()}
                    onSyncRoom={(roomPayload) =>
                      syncFromLiveRoom(roomPayload as LiveRoomPayload)
                    }
                    sendingProposal={sendingProposal}
                    acceptingProposal={acceptingProposal}
                    onStateChange={setMediationState}
                    onDecision={onDecision}
                    onSelect={openClarification}
                    onAll={() => setStage("reveal")}
                    onDetails={() => {
                      setDetailsTab("notes");
                      setActiveSheet("details");
                    }}
                    onTalk={
                      configured && !showMediator ? openMediator : undefined
                    }
                    onNext={() => advance(rows, reviewed, focus)}
                    demo={isSnapshot}
                    onDemo={
                      isSnapshot && !proposal
                        ? () => setActiveSheet("demo")
                        : undefined
                    }
                    busy={roomBusy}
                    error={error}
                    onClearError={() => setError("")}
                    notice={notice}
                  />
                ) : (
                  <ClarifyStage
                    rows={rows}
                    queue={[]}
                    cursor={0}
                    flags={result.flags}
                    reviewed={reviewed}
                    dictateLanguage={dictateLanguage}
                    siteLanguage={homeLanguage}
                    configured={configured}
                    t={t}
                    tx={tx}
                    onDictateLanguageChange={setDictateLanguage}
                    onEditRow={() => {}}
                    onAcknowledgeFlags={toggleReviewed}
                    onPrev={() => {}}
                    onNext={() => advance(rows)}
                    onBackToReveal={() => setStage("reveal")}
                    inCall={inCall}
                    onRecordingChange={setIsRecording}
                    amplitudeRef={amplitudeRef}
                  />
                )}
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
                  busy={roomBusy || reconnecting}
                  snapshot={isSnapshot}
                  version={version}
                  mode={mode}
                  roomId={roomId || undefined}
                  myRole={
                    mode === "blind-room-live"
                      ? roomRole
                      : undefined
                  }
                  history={history}
                  sources={people}
                  t={t}
                  tx={tx}
                  onToggleCheck={(side, value) =>
                    void toggleConfirm(side, value)
                  }
                  onEdit={() => {
                    if (!live) {
                      setChecked({ a: false, b: false });
                      setConfirmTimes({ a: null, b: null });
                    }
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
          </div>
        </main>

        {reconnecting && stage !== "clarify" && (
          <div className="resolution-toast no-print" role="status">{h.reconnectingTitle}
            <button className="text-action" onClick={() => void refreshLiveRoom()}>{h.retrySync}</button>
          </div>
        )}
        {notice && stage !== "clarify" && !bothConfirmed && (
          <div className="resolution-toast no-print" role="status">
            {notice}
          </div>
        )}
        {error && result && !(stage === "clarify" && focus !== undefined) && (
          <div className="resolution-toast no-print" role="alert">
            {error}
            <button className="text-action" onClick={() => setError("")}>
              {g.dismissAlert}
            </button>
          </div>
        )}
        {showMediator && (
          <MediatorPanel
            rows={rows}
            current={stage === "clarify" ? focus : undefined}
            configured={configured}
            recording={isRecording}
            siteLanguage={homeLanguage}
            t={t}
            compact={dock === "compact"}
            mode={live ? "online_room" : "in_person"}
            context={mediatorContext}
            onDock={setDock}
            onActive={setInCall}
            onSelect={(i) => {
              if (!proposal) openClarification(i);
              setDock("compact");
            }}
            onApply={(index, value) => {
              setDock("compact");
              setLocalDraft(null);
              void onDecision(
                { action: "update", index, value },
                effectiveRole,
              );
            }}
            onDraft={(index, value, source) => {
              if (!live || !rows[index] || rows[index].value || proposal) return;
              setFocus(index);
              setLocalDraft({
                index,
                value,
                inReplyTo: counteringProposalId ?? null,
                source,
              });
              setStage("clarify");
              setDock("compact");
            }}
            onSendProposal={
              live
                ? async (index, value, source) => {
                    const out = await onDecision(
                      {
                        action: "send_proposal",
                        index,
                        value,
                        expectedProposalId: counteringProposalId ?? null,
                      },
                      effectiveRole,
                      source,
                    );
                    if (out.ok) {
                      setLocalDraft(null);
                      setCounteringProposalId(null);
                    }
                    return out;
                  }
                : undefined
            }
            onSwitchToText={() => {
              window.setTimeout(
                () => document.getElementById("mediator-reply")?.focus(),
                80,
              );
            }}
          />
        )}

        {!isOnlineHandoffFocused && stage !== "confirm" && !(isSnapshot && stage === "clarify") && (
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
                  {modeBadgeLabel}
                </span>
                <button
                  type="button"
                  className="text-action text-action--subtle"
                  onClick={() => setActiveSheet("dub")}
                >
                  <AudioLines size={13} strokeWidth={1.8} />
                  {t.translateRecording}
                </button>
              </div>
            )}
          </footer>
        )}
      </div>

      <FirstTimeTour
        onFinish={() => setTour(false)}
        active={tour &&
          !activeSheet &&
          (stage === "home" ||
            (stage === "capture-a" && !roomDraftMode) ||
            stage === "room-join" ||
            (stage === "capture-a" && !!roomDraftMode) ||
            (isSnapshot &&
              stage === "clarify" &&
              !proposal &&
              !resolvedBeat))
        }
        variant={
          stage === "home"
            ? "home"
            : stage === "capture-a" && !roomDraftMode
              ? "in-person"
              : stage === "room-join" ||
                  (stage === "capture-a" && !!roomDraftMode)
                ? "online"
                : "example"
        }
      />

      {/* Interactive Judge Demo Picker */}
      <Sheet
        open={activeSheet === "demo"}
        onClose={() => setActiveSheet(null)}
        title={d.demoSheetTitle}
        subtitle={d.demoSheetSubtitle}
        closeLabel={t.close}
        wide
      >
        <DemoPicker
          siteLanguage={homeLanguage}
          onClose={() => setActiveSheet(null)}
          onViewSnapshot={applyDemoSnapshot}
          onRunLive={({ a, b }) => {
            setActiveSheet(null);
            setMode("single-device-demo");
            setPeople({ a, b });
            void runCompare("ready", { a, b });
          }}
        />
      </Sheet>

      <Sheet
        open={activeSheet === "invite"}
        onClose={() => setActiveSheet(null)}
        title={g.inviteTitle}
        closeLabel={t.close}
      >
        <RoomInviteView
          siteLanguage={homeLanguage}
          roomId={roomId}
          label={roomLabel}
          inviteUrl={inviteUrl}
          mode="live"
        />
        <div className="sheet-actions">
          <button
            className="btn btn--primary"
            onClick={() => setActiveSheet(null)}
          >
            {g.continueToAccount} <ArrowRight size={16} />
          </button>
        </div>
      </Sheet>
      <Sheet
        open={activeSheet === "room"}
        onClose={() => setActiveSheet(null)}
        title={g.room}
        subtitle={g.roomSubtitle}
        closeLabel={t.close}
      >
        <Presence />
        {!roomModeInfo ? (
          <p className="sheet-note">{error || g.checkingRooms}</p>
        ) : (
          <RoomSetupForm
            siteLanguage={homeLanguage}
            modeInfo={roomModeInfo}
            onStartLiveRoom={(room) => void handleStartLiveRoom(room)}
            onStartSealedRoom={handleStartSealedRoom}
            onJoinCode={(code) => {
              setActiveSheet(null);
              window.location.href = `/?room=${encodeURIComponent(code)}`;
            }}
          />
        )}
      </Sheet>

      {/* Document AI */}
      <Sheet
        open={activeSheet === "document"}
        onClose={() => setActiveSheet(null)}
        title={t.addDocTitle}
        subtitle={`${docTargetSide === "a" ? t.participantA : t.participantB} · ${languages[people[docTargetSide].language]}`}
        closeLabel={t.close}
      >
        <EvidencePanel
          language={people[docTargetSide].language}
          siteLanguage={homeLanguage}
          onAdd={(text) => appendText(docTargetSide, text)}
          onClose={() => setActiveSheet(null)}
        />
      </Sheet>

      {/* Agreement Details & Evidence */}
      <Sheet
        open={activeSheet === "details" && !!result}
        onClose={() => setActiveSheet(null)}
        title={t.detailsTitle}
        subtitle={`${tx.version} v${version} · ${result?.meta ? d.pipelineLatency(String(Math.round(result.meta.latencyMs / 100) / 10)) : d.modelEvidenceSub}`}
        closeLabel={t.close}
        wide
      >
        {result && (
          <div className="details-sheet">
            <div className="segmented" role="tablist" aria-label={d.detailViewLabel}>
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
                {stage === "clarify" && focus !== undefined && rows[focus] && (
                  <IssueEvidence
                    key={focus + "-" + version + "-" + (localDraft?.value ?? "")}
                    row={rows[focus]} rows={rows} language={homeLanguage}
                    wording={localDraft?.index === focus ? localDraft.value : proposal?.value || rows[focus].value}
                  />
                )}
                {result.flags.length > 0 ? (
                  <div className="audit-box">
                    <h3>{d.auditNotesHeading}</h3>
                    <ul className="flag-list">
                      {result.flags.map((f, i) => (
                        <li key={i}>
                          <strong>
                            {f.kind} · {f.severity} ·{" "}
                            {f.affectedSide.toUpperCase()} · {f.topic}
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
                      <span>{d.auditCheckConfirm}</span>
                    </label>
                  </div>
                ) : (
                  <p className="sheet-note">
                    {result.meta?.auditStatus === "unavailable"
                      ? d.auditUnavailableNote
                      : d.auditCleanNote}
                  </p>
                )}

                {result.meta.prismStatus === "unavailable" && <p className="sheet-note">{d.prismUnavailable}</p>}
                <ul className="evidence-list">
                  {rows.map((term, i) => (
                    <li key={i} className="evidence-row">
                      <div>
                        <strong>{term.topic}</strong>
                        <span className="evidence-meta">
                          {term.status} · {term.decisionSource}
                          {i < result.terms.length
                            ? ` · ${Math.round(term.confidence * 100)}%`
                            : ` · ${d.addedByParticipants}`}
                        </span>
                        {term.value.trim() && (
                          <span className="evidence-agreed">
                            {d.agreedPrefix} {term.value}
                          </span>
                        )}
                      </div>
                      <div className="evidence-row-actions">
                        {!proposal && (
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
                        )}
                        {mode === "single-device-demo" &&
                          i >= result.terms.length && (
                            <button
                              type="button"
                              className="icon-btn"
                              aria-label={d.removeTermAria(term.topic)}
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
                  {stage === "clarify" && focus !== undefined && !isOnlineHandoffFocused && (
                    <DictateControl
                      language={dictateLanguage}
                      siteLanguage={homeLanguage}
                      t={t}
                      onApply={(value) => {
                        setActiveSheet(null);
                        if (live) {
                          setLocalDraft({
                            index: focus,
                            value,
                            inReplyTo: counteringProposalId ?? null,
                          });
                        } else {
                          void onDecision(
                            { action: "update", index: focus, value },
                            speaker,
                          );
                        }
                      }}
                      onRecordingChange={setIsRecording}
                      amplitudeRef={amplitudeRef}
                    />
                  )}
                  {live &&
                    roomRole &&
                    proposal &&
                    proposal.by !== roomRole &&
                    !proposal.approvals[roomRole] && (
                      <button
                        type="button"
                        className="text-action text-action--subtle"
                        disabled={roomBusy}
                        onClick={() => {
                          setActiveSheet(null);
                          void onDecision(
                            { action: "decline", proposalId: proposal.id },
                            roomRole,
                          );
                        }}
                      >
                        {h.declineProposal}
                      </button>
                    )}
                  <button
                    type="button"
                    className="btn btn--chip"
                    disabled={rows.length >= 16 || !!proposal}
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
                      {s === "a" ? t.participantA : t.participantB} ·{" "}
                      {languages[people[s].language]}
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
                      {h.value || d.clearedLabel} — {h.by.toUpperCase()} ·{" "}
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
        title={stage === "confirm" ? t.listenTranslate : d.listenDifferences}
        subtitle={d.listenSubtitle}
        closeLabel={t.close}
        wide
      >
        <div className="listen-sheet">
          {people.a.language !== people.b.language && (
            <div
              className="segmented"
              role="tablist"
              aria-label={d.participantLangTab}
            >
              {sides.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="tab"
                  aria-selected={listenSide === s}
                  className={listenSide === s ? "is-active" : ""}
                  onClick={() => setListenSide(s)}
                >
                  {s === "a" ? t.participantA : t.participantB} (
                  {languages[people[s].language]})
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
            siteLanguage={homeLanguage}
          />
        </div>
      </Sheet>

      {/* Optional Dubbing */}
      <Sheet
        open={activeSheet === "dub"}
        onClose={() => setActiveSheet(null)}
        title={d.dubTitle}
        subtitle={d.dubSubtitle}
        closeLabel={t.close}
      >
        <DubPanel
          siteLanguage={homeLanguage}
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
        subtitle={d.aboutSubtitle}
        closeLabel={t.close}
        wide
      >
        <div
          className="segmented"
          role="tablist"
          aria-label={d.aboutSectionsLabel}
        >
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
            {d.privacyLimitsTab}
          </button>
        </div>

        {aboutTab === "how" ? (
          <div className="about-copy">
            <ol className="how-list">
              {d.howSteps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
            {homeLanguage === "en" && (stage === "home" || stage === "capture-a" || stage === "room-join" || (isSnapshot && stage === "clarify" && !proposal && !resolvedBeat)) && (
              <button className="text-action" onClick={() => { setActiveSheet(null); setTour(true); }}>Show me around <ArrowRight size={15} /></button>
            )}
          </div>
        ) : aboutTab === "tech" ? (
          <div className="about-copy">
            <p className="sheet-copy">{d.techIntro}</p>
            <ul className="tech-list">
              {TECH_NAMES.map((name, i) => (
                <li key={name}>
                  <strong>{name}</strong>
                  <span>{d.techRoles[i]}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="about-copy">
            <ul className="how-list">
              {d.privacyItems.map((item, i) => (
                <li key={i}>
                  <strong>{item.title}</strong>{" "}
                  {item.body || tx.legalDisclaimer}
                </li>
              ))}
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
        closeLabel={t.close}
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
