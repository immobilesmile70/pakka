"use client";

import { useState, useRef, useEffect } from "react";
import { Check, Copy, LockKeyhole, RefreshCw, ShieldCheck } from "lucide-react";
import { QrCode } from "./QrCode";
import { IdleHint } from "./IdleHint";
import { message, post } from "../controls";
import type { Language } from "../../lib/languages";
import { guideUI } from "../../lib/guide-ui";

export type RoomMode = {
  storage: "redis" | "file" | "sealed-only";
  supportsLiveSync: boolean;
};

export function RoomInviteView({
  siteLanguage = "en",
  roomId,
  label,
  inviteUrl,
  mode,
  otherLocked,
  seatBJoined,
  onCopyFallback,
  onOpenRefresh,
  onContinueAlone,
}: {
  siteLanguage?: Language;
  roomId: string;
  label: string;
  inviteUrl: string;
  mode: "live" | "sealed";
  otherLocked?: boolean;
  seatBJoined?: boolean;
  onCopyFallback?: () => void;
  onOpenRefresh?: () => void;
  onContinueAlone?: () => void;
}) {
  const g = guideUI[siteLanguage];
  const [copied, setCopied] = useState(false);
  const link = useRef<HTMLInputElement>(null);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      link.current?.focus();
      link.current?.select();
      onCopyFallback?.();
    }
  }

  return (
    <div className="room-invite">
      <h2 className="room-invite-title">
        {label} · {roomId}
      </h2>
      <p className="sheet-note">
        {mode === "live" ? g.inviteLiveHint : g.inviteSealedHint}
      </p>
      <IdleHint step="online-invite" language={siteLanguage}>
        {siteLanguage === "en" ? "Let the other person scan the QR code or send them the link privately." : g.copyLink + " · " + g.inviteParticipantB}
      </IdleHint>
      <div className="room-share-grid">
        <QrCode
          value={inviteUrl}
          size={172}
          label={g.qrLabel(roomId)}
          fallbackBefore={g.qrTooLong}
          copyLinkLabel={g.copyLink}
          fallbackAfter={g.qrTooLongAction}
        />
        <div className="room-share-meta">
          <label htmlFor={`invite-${roomId}`} className="field-label">
            {g.shareableLink}
          </label>
          <input
            id={`invite-${roomId}`}
            ref={link}
            readOnly
            className="text-input room-link-input"
            value={inviteUrl}
            onFocus={(e) => e.currentTarget.select()}
          />
          <div className="room-share-actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={copyLink}
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? g.copiedLink : g.copyLink}
            </button>
            {onOpenRefresh && (
              <button
                type="button"
                className="btn btn--quiet"
                onClick={onOpenRefresh}
              >
                <RefreshCw size={15} />
                {g.checkStatus}
              </button>
            )}
          </div>

          <div className="room-status-line" role="status" aria-live="polite">
            <ShieldCheck size={15} strokeWidth={2} />
            {otherLocked
              ? g.bLocked
              : seatBJoined
                ? g.waitingBLock
                : mode === "live"
                  ? g.waitingBOpen
                  : g.sealedNoSync}
          </div>
        </div>
      </div>

      {onContinueAlone && (
        <p className="sheet-note">
          {g.testingSolo}{" "}
          <button
            type="button"
            className="text-action"
            onClick={onContinueAlone}
          >
            {g.switchDemoMode}
          </button>
          .
        </p>
      )}
    </div>
  );
}

export function RoomSetupForm({
  siteLanguage = "en",
  modeInfo,
  onStartLiveRoom,
  onStartSealedRoom,
  onJoinCode,
}: {
  siteLanguage?: Language;
  modeInfo: RoomMode | null;
  onStartLiveRoom: (room: { id: string; label: string; token: string }) => void;
  onStartSealedRoom: (label: string) => void;
  onJoinCode: (code: string) => void;
}) {
  const g = guideUI[siteLanguage];
  const [joining, setJoining] = useState(false);
  const [label, setLabel] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function createLive() {
    const ctrl = (request.current = new AbortController());
    setBusy(true);
    setError("");
    try {
      const res = await (
        await post(
          "rooms",
          { label: label.trim() || g.sharedAgreementDefault },
          ctrl.signal,
        )
      ).json();
      if (ctrl.signal.aborted) return;
      onStartLiveRoom({
        id: res.room.id,
        label: res.room.label,
        token: res.token,
      });
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="room-setup">
      {modeInfo?.supportsLiveSync && (
        <div className="segmented" role="tablist" aria-label={g.room}>
          <button
            type="button"
            role="tab"
            aria-selected={!joining}
            disabled={busy}
            className={!joining ? "is-active" : ""}
            onClick={() => setJoining(false)}
          >
            {g.createRoomTab}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={joining}
            disabled={busy}
            className={joining ? "is-active" : ""}
            onClick={() => setJoining(true)}
          >
            {g.joinWithCodeTab}
          </button>
        </div>
      )}
      {!busy && !error && modeInfo?.supportsLiveSync && (
        <IdleHint step={joining ? "online-join" : "online-create"} language={siteLanguage}>
          {siteLanguage === "en"
            ? joining ? "Enter the code from your invitation, or open the shared link directly." : "You can leave the title blank. Create a room for a shareable link, or join with a code."
            : joining ? g.joinCodePlaceholder + " · " + g.joinRoom : g.roomTitleLabel + " · " + g.joinWithCodeTab}
        </IdleHint>
      )}
      {!joining && (
        <div className="room-setup-block">
          <label htmlFor="room-deal-label" className="field-label">
            {g.roomTitleLabel}
          </label>
          <input
            id="room-deal-label"
            className="text-input"
            maxLength={100}
            placeholder={g.roomTitlePlaceholder}
            value={label}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing && !busy && modeInfo?.supportsLiveSync) void createLive(); }}
            onChange={(e) => setLabel(e.target.value)}
          />

          <div className="room-create-actions">
            {modeInfo?.supportsLiveSync ? (
              <>
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={busy}
                  onClick={createLive}
                >
                  <LockKeyhole size={15} />
                  {busy ? g.creatingRoom : g.createRoom}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  disabled={busy}
                  onClick={() =>
                    onStartSealedRoom(label.trim() || g.sharedAgreementDefault)
                  }
                >
                  {g.useSealedLink}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn--primary"
                disabled={busy}
                onClick={() =>
                  onStartSealedRoom(label.trim() || g.sharedAgreementDefault)
                }
              >
                <LockKeyhole size={15} />
                {g.createSealedLink}
              </button>
            )}
          </div>

          <p className="sheet-note">
            {modeInfo?.supportsLiveSync ? g.liveRoomNote : g.sealedRoomNote}
          </p>
        </div>
      )}

      {joining && modeInfo?.supportsLiveSync && (
        <div className="room-join-block">
          <label htmlFor="room-join-code" className="field-label">
            {g.haveRoomCode}
          </label>
          <div className="room-join-row">
            <input
              id="room-join-code"
              className="text-input"
              autoFocus
              autoCapitalize="characters"
              maxLength={12}
              onKeyDown={(e) => { if (e.key === "Enter" && /^[A-Z0-9]{6,12}$/.test(joinCode.trim())) onJoinCode(joinCode.trim()); }}
              placeholder={g.joinCodePlaceholder}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/\s/g, ""))}
            />
            <button
              type="button"
              className="btn btn--chip"
              disabled={!/^[A-Z0-9]{6,12}$/.test(joinCode.trim())}
              onClick={() => onJoinCode(joinCode.trim().toUpperCase())}
            >
              {g.joinRoom}
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
