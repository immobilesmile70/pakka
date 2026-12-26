"use client";

import { useState } from "react";
import { Check, Copy, LockKeyhole, RefreshCw, ShieldCheck } from "lucide-react";
import { QrCode } from "./QrCode";
import { message, post } from "../controls";

export type RoomMode = {
  storage: "redis" | "file" | "sealed-only";
  supportsLiveSync: boolean;
};

export function RoomInviteView({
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
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      onCopyFallback?.();
    }
  }

  return (
    <div className="room-invite">
      <div className="room-badges">
        <span className="mode-pill mode-pill--blind">
          <LockKeyhole size={12} strokeWidth={2.2} />
          {mode === "live"
            ? "Blind two-device room · Live synced"
            : "Blind two-device room · Encrypted sealed link"}
        </span>
        <span className="room-code-pill">Room {roomId}</span>
      </div>

      <h2 className="room-invite-title">{label}</h2>
      <p className="sheet-copy">
        {mode === "live"
          ? "Participant A’s submission is locked and hidden server-side. Share this invite with Participant B — they cannot view A’s answer until they lock their own."
          : "Participant A’s submission is encrypted server-side (AES-256-GCM). Share this sealed link or QR with Participant B — nobody can read A’s answer until B submits and locks theirs."}
      </p>

      <div className="room-share-grid">
        <QrCode value={inviteUrl} size={172} label={`QR code for room ${roomId}`} />
        <div className="room-share-meta">
          <label htmlFor={`invite-${roomId}`} className="field-label">
            Shareable invite link
          </label>
          <input
            id={`invite-${roomId}`}
            readOnly
            className="text-input room-link-input"
            value={inviteUrl}
            onFocus={(e) => e.currentTarget.select()}
          />
          <div className="room-share-actions">
            <button type="button" className="btn btn--primary" onClick={copyLink}>
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? "Copied link" : "Copy link"}
            </button>
            {onOpenRefresh && (
              <button type="button" className="btn btn--quiet" onClick={onOpenRefresh}>
                <RefreshCw size={15} />
                Check status
              </button>
            )}
          </div>

          <div className="room-status-line" role="status" aria-live="polite">
            <ShieldCheck size={15} strokeWidth={2} />
            {otherLocked
              ? "Participant B has locked their side — ready to reveal!"
              : seatBJoined
                ? "Participant B joined — waiting for them to lock their side."
                : mode === "live"
                  ? "Waiting for Participant B to open the link and submit."
                  : "No server database needed on this deployment: once B opens the link and locks their side, the server decrypts A and reveals the comparison to B."}
          </div>
        </div>
      </div>

      {onContinueAlone && (
        <p className="sheet-note">
          Testing solo? Open the invite link in an incognito window or second
          device to play Participant B, or{" "}
          <button type="button" className="text-action" onClick={onContinueAlone}>
            switch to single-device demo mode
          </button>
          .
        </p>
      )}
    </div>
  );
}

export function RoomSetupForm({
  modeInfo,
  onStartLiveRoom,
  onStartSealedRoom,
  onJoinCode,
  onClose,
}: {
  modeInfo: RoomMode | null;
  onStartLiveRoom: (room: { id: string; label: string; token: string }) => void;
  onStartSealedRoom: (label: string) => void;
  onJoinCode: (code: string) => void;
  onClose: () => void;
}) {
  const [label, setLabel] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function createLive() {
    setBusy(true);
    setError("");
    try {
      const res = await (
        await post("rooms", { label: label.trim() || "Shared Agreement" })
      ).json();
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
      <p className="sheet-copy">
        Each participant writes or speaks their understanding privately. The
        server hides both answers until both sides are locked.
      </p>

      <div className="room-setup-block">
        <label htmlFor="room-deal-label" className="field-label">
          Agreement title (visible to both sides)
        </label>
        <input
          id="room-deal-label"
          className="text-input"
          maxLength={100}
          placeholder="e.g. Website redesign, 2BHK painting, Flat rental"
          value={label}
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
                {busy ? "Creating room…" : "Create blind room"}
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                disabled={busy}
                onClick={() => onStartSealedRoom(label.trim() || "Shared Agreement")}
              >
                Use sealed link (no DB)
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={() => onStartSealedRoom(label.trim() || "Shared Agreement")}
            >
              <LockKeyhole size={15} />
              Create encrypted blind link
            </button>
          )}
        </div>

        <p className="sheet-note">
          {modeInfo?.storage === "redis"
            ? "Live synced room active: both devices stay updated in real time (24h TTL)."
            : modeInfo?.storage === "file"
              ? "Local server storage active: share link across browser tabs or devices on this network."
              : "Stateless deployment: PAKKA? encrypts Participant A’s submission with AES-256-GCM inside the shareable link/QR so zero plaintext is exposed before Participant B locks theirs."}
        </p>
      </div>

      {modeInfo?.supportsLiveSync && (
        <div className="room-join-block">
          <label htmlFor="room-join-code" className="field-label">
            Have a room code?
          </label>
          <div className="room-join-row">
            <input
              id="room-join-code"
              className="text-input"
              maxLength={12}
              placeholder="e.g. K7P4M9QX"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            />
            <button
              type="button"
              className="btn btn--chip"
              disabled={joinCode.trim().length < 6}
              onClick={() => onJoinCode(joinCode.trim().toUpperCase())}
            >
              Join room
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}

      <div className="sheet-actions">
        <button type="button" className="btn btn--quiet" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
