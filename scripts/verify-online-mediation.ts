import { chromium, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import {
  initialRowsFromComparison,
  loadRoom,
  saveRoom,
} from "../lib/rooms";
import { DEMO_SCENARIOS } from "../lib/demo-scenarios";
import { resolveTogether } from "./guided-flow";

const BASE = process.argv[2] || "http://localhost:3000";

async function main() {
  if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(BASE) || !process.env.PAKKA_ROOM_STORE_PATH) throw new Error("Use an isolated local room store on both server and test.");
  const outDir = ".local/mediation-acceptance";
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({
    args: ["--disable-background-timer-throttling", "--disable-webgl"],
  });

  const errors: string[] = [];
  const results: string[] = [];
  const record = (name: string) => {
    results.push(`PASS: ${name}`);
    console.log(`PASS: ${name}`);
  };

  try {
    const ctxA = await browser.newContext({
      viewport: { width: 1365, height: 850 },
      permissions: ["microphone"],
    });
    const ctxB = await browser.newContext({
      viewport: { width: 1280, height: 820 },
      permissions: ["microphone"],
    });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    for (const [label, p] of [
      ["A", pageA],
      ["B", pageB],
    ] as const) {
      p.on("pageerror", (e) => errors.push(`${label} pageerror: ${e.message}`));
    }

    // Create a real room via API and join Seat B in a separate context.
    await pageA.goto(BASE);
    const created = await pageA.evaluate(async () => {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: "Acceptance Test Deal" }),
      });
      if (!res.ok) throw new Error("Room creation failed: " + res.status);
      return res.json();
    });
    const roomId: string = created.room.id;
    const tokenA: string = created.token;
    const inviteUrl = `${BASE}/?room=${roomId}`;

    await pageB.goto(BASE);
    const joined = await pageB.evaluate(async (id) => {
      const res = await fetch(`/api/rooms/${id}/join`, { method: "POST" });
      if (!res.ok) throw new Error("Join failed: " + res.status);
      return res.json();
    }, roomId);
    const tokenB: string = joined.token;

    await pageA.evaluate(
      ({ id, tok }) => sessionStorage.setItem("pakka:room:" + id, tok),
      { id: roomId, tok: tokenA },
    );
    await pageB.evaluate(
      ({ id, tok }) => sessionStorage.setItem("pakka:room:" + id, tok),
      { id: roomId, tok: tokenB },
    );

    const scenario = DEMO_SCENARIOS[0];
    for (const [pg, tok, body] of [
      [pageA, tokenA, scenario.a],
      [pageB, tokenB, scenario.b],
    ] as const) {
      await pg.evaluate(
        ({ id, tok, body }) =>
          fetch(`/api/rooms/${id}/submit`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tok}`,
            },
            body: JSON.stringify(body),
          }),
        { id: roomId, tok, body },
      );
    }

    // Seed pre-captured comparison so zero LLM credits are spent for sync E2E.
    const room = await loadRoom(roomId);
    room.comparison = scenario.snapshot!;
    room.rows = initialRowsFromComparison(scenario.snapshot!);
    room.reviewed = !(scenario.snapshot!.flags.length > 0);
    room.phase = "reviewing";
    await saveRoom(room);

    // Deterministic facilitator routing while all room sync, CAS, versioning,
    // proposals, waiting/incoming screens and state transitions run against the real server.
    await pageA.route("**/api/mediation/guide", async (route) => {
      const body = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          version: body.version,
          action: "propose",
          index: body.index,
          value: "₹50,000 + 18% GST",
          reply: "I'll send this proposed wording to Participant B for confirmation.",
        }),
      });
    });

    await pageB.route("**/api/mediation/guide", async (route) => {
      const body = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          version: body.version,
          action: "propose",
          index: body.index,
          value: "₹54,000 all-inclusive of GST",
          reply: "I'll send this proposed wording to Participant A for confirmation.",
        }),
      });
    });

    await pageA.goto(inviteUrl);
    await pageB.goto(inviteUrl);

    // 1. Both clients enter centered mediator with NO redundant Edit button.
    await expect(pageA.locator(".guide .reply")).toBeVisible({ timeout: 15000 });
    await expect(pageB.locator(".guide .reply")).toBeVisible({ timeout: 15000 });
    await expect(pageA.getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);
    await expect(pageB.getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);
    record("Redundant Edit modal removed from primary journey on both clients");

    // 2. A proposes wording -> local confirmation draft ONLY (not visible to B yet!).
    await pageA.getByLabel("Reply to mediator").fill("Let's do 50,000 plus 18% GST.");
    await pageA.getByRole("button", { name: "Send", exact: true }).click();
    await expect(
      pageA.locator("[data-mediation-state='awaiting_local_confirmation']"),
    ).toBeVisible({ timeout: 10000 });
    await expect(pageA.locator(".proposal-hero-value")).toContainText("₹50,000 + 18% GST");
    await expect(pageA.locator(".guide-title")).toContainText("Participant B");
    await pageA.waitForTimeout(300);
    await pageA.screenshot({ path: `${outDir}/local-confirm-a.png` });
    await pageB.waitForTimeout(2100);
    await expect(pageB.locator(".guide.is-incoming-screen")).toHaveCount(0);
    record("Local confirmation keeps unconfirmed draft private until A confirms sending");

    // 3. A confirms via mediator reply ("Yes, send it") -> triggers real handoff & waiting screen!
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    await pageA.route("**/api/rooms/*/send_proposal", async route => {
      await gate;
      await route.continue();
    }, {times:1});
    await pageA.getByLabel("Reply to mediator").fill("Yes, send it.");
    await pageA.getByRole("button", { name: "Send", exact: true }).click();
    await expect(pageA.locator(".guide.is-waiting-screen")).toBeVisible({ timeout: 10000 });
    try {
      await expect(pageA.locator(".guide-title")).toContainText("Sending proposal");
      await expect(pageA.locator(".waiting-support")).toHaveCount(0);
    } finally { release(); }
    record("No sent message before server acknowledgement");
    await expect(pageA.locator(".guide-title")).toContainText("Waiting for Participant B.");
    await expect(pageA.locator(".waiting-support")).toContainText("Your proposal has been sent.");
    await expect(pageA.locator(".guide .reply")).toHaveCount(0);
    await expect(pageA.locator(".bottombar")).toHaveCount(0);
    await expect(pageA.getByRole("button", { name: "Listen" })).toHaveCount(0);
    await expect(pageA.getByRole("button", { name: "All terms" })).toHaveCount(0);
    await expect(pageA.getByRole("button", { name: /Talk to Mediator/i })).toHaveCount(0);
    await pageA.waitForTimeout(450);
    await pageA.screenshot({ path: `${outDir}/outgoing-waiting-a.png` });
    record("Dedicated outgoing waiting screen hides composer, tools & bottombar (via explicit typed command)");

    // 4. B immediately receives focused incoming approval screen!
    await expect(pageB.locator(".guide.is-incoming-screen")).toBeVisible({ timeout: 10000 });
    await expect(pageB.locator(".guide-kicker")).toContainText("Proposal from Participant A");
    await expect(pageB.locator(".proposal-hero-value--incoming")).toContainText("₹50,000 + 18% GST");
    await expect(pageB.getByRole("button", { name: "Accept", exact: true })).toBeVisible();
    await expect(pageB.getByRole("button", { name: "Suggest a change", exact: true })).toBeVisible();
    await expect(pageB.locator(".guide .reply")).toHaveCount(0);
    await expect(pageB.locator(".bottombar")).toHaveCount(0);
    await expect(pageB.locator(".alternatives")).toHaveCount(0);
    await pageB.waitForTimeout(450);
    await pageB.screenshot({ path: `${outDir}/incoming-proposal-b.png` });
    record("Dedicated incoming approval screen hides composer, conflict dashboard & bottombar");

    // 5. Mobile overflow sanity check on incoming proposal screen (390x844)
    await pageB.setViewportSize({ width: 390, height: 844 });
    await pageB.waitForTimeout(250);
    expect(
      await pageB.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await pageB.screenshot({ path: `${outDir}/incoming-proposal-mobile-b.png` });
    await pageB.setViewportSize({ width: 1280, height: 820 });
    record("Incoming approval screen fits mobile 390px viewport with zero horizontal overflow");

    // 6. Full page refresh recovers BOTH waiting (A) and incoming (B) states!
    await pageA.reload();
    await pageB.reload();
    await expect(pageA.locator(".guide.is-waiting-screen")).toBeVisible({ timeout: 10000 });
    await expect(pageB.locator(".guide.is-incoming-screen")).toBeVisible({ timeout: 10000 });
    record("Waiting and incoming states persist and recover accurately after page reload");

    // 7. Reopening a room in a fresh tab after a proposal was sent lands directly on incoming screen!
    await pageB.goto("about:blank");
    await pageA.waitForTimeout(3200);
    await expect(pageA.locator(".guide.is-waiting-screen")).toBeVisible();
    const ctxB2 = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const pageB2 = await ctxB2.newPage();
    await pageB2.goto(BASE);
    await pageB2.evaluate(
      ({ id, tok }) => sessionStorage.setItem("pakka:room:" + id, tok),
      { id: roomId, tok: tokenB },
    );
    await pageB2.goto(inviteUrl);
    await expect(pageB2.locator(".guide.is-incoming-screen")).toBeVisible({ timeout: 10000 });
    await ctxB2.close();
    await pageB.goto(inviteUrl);
    await expect(pageB.locator(".guide.is-incoming-screen")).toBeVisible({timeout:10000});
    record("Recipient leaving never approves a pending proposal. Reopening with the seat token restores the decision.");

    // 8. Counteroffer reverses roles cleanly!
    await pageB.getByRole("button", { name: "Suggest a change", exact: true }).click();
    await expect(pageB.locator("[data-mediation-state='counteroffer']")).toBeVisible({ timeout: 8000 });
    await expect(pageB.locator(".counter-context")).toContainText("₹50,000 + 18% GST");
    await pageB.getByLabel("Reply to mediator").fill("How about 54,000 all-inclusive of GST?");
    await pageB.getByRole("button", { name: "Send", exact: true }).click();
    await expect(pageB.locator("[data-mediation-state='awaiting_local_confirmation']")).toBeVisible({ timeout: 10000 });
    await pageB.waitForTimeout(300);
    await pageB.screenshot({ path: `${outDir}/counteroffer-draft-b.png` });
    await pageB.getByRole("button", { name: "Send to Participant A" }).click();
    await expect(pageB.locator(".guide.is-waiting-screen")).toBeVisible({ timeout: 10000 });
    await expect(pageB.locator(".guide-title")).toContainText("Waiting for Participant A.");
    await expect(pageA.locator(".guide.is-incoming-screen")).toBeVisible({ timeout: 10000 });
    await expect(pageA.locator(".proposal-hero-value--incoming")).toContainText("₹54,000 all-inclusive of GST");
    record("Counteroffer reverses roles atomically in real time");

    // 9. Sender withdraws pending proposal -> both clients revert cleanly with notice!
    await pageB.getByRole("button", { name: "Withdraw proposal" }).click();
    await expect(pageB.locator(".guide .reply")).toBeVisible({ timeout: 10000 });
    await expect(pageA.locator(".guide .reply")).toBeVisible({ timeout: 10000 });
    await expect(pageA.locator(".resolved-note")).toContainText(/withdrew/i);
    record("Proposal withdrawal updates both clients cleanly with clear notice");

    // 10. Failed API request surfaces error cleanly without losing local draft, and retry succeeds!
    await pageA.locator(".option-card").first().click();
    await expect(pageA.locator("[data-mediation-state='awaiting_local_confirmation']")).toBeVisible();
    let failOnce = true;
    await pageA.route("**/api/rooms/*/send_proposal", async (route) => {
      if (failOnce) {
        failOnce = false;
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: "Temporary server outage. Please retry." }),
        });
        return;
      }
      await route.continue();
    });
    await pageA.getByRole("button", { name: "Send to Participant B" }).click();
    await expect(pageA.locator(".inline-error")).toContainText("Temporary server outage", { timeout: 8000 });
    await pageA.getByRole("button", { name: "Send to Participant B" }).click();
    await expect(pageA.locator(".guide.is-waiting-screen")).toBeVisible({ timeout: 10000 });
    await expect(pageB.locator(".guide.is-incoming-screen")).toBeVisible({ timeout: 10000 });
    record("Failed send_proposal keeps draft intact and retry succeeds seamlessly");

    // 11. Offline disconnect shows calm reconnect banner and recovers automatically!
    await ctxA.setOffline(true);
    await expect(pageA.locator(".reconnect-banner")).toBeVisible({ timeout: 8000 });
    await expect(pageA.locator(".guide.is-waiting-screen")).toBeVisible();
    await pageA.waitForTimeout(300);
    await pageA.screenshot({ path: `${outDir}/reconnecting-a.png` });
    await ctxA.setOffline(false);
    await expect(pageA.locator(".reconnect-banner")).toHaveCount(0, { timeout: 10000 });
    record("Offline disconnect preserves waiting state, shows reconnect banner, and recovers automatically");

    // 12. Mutual acceptance shows resolved confirmation beat and advances both clients to next issue!
    await pageB.getByRole("button", { name: "Accept", exact: true }).click();
    await Promise.all([pageA, pageB].map(p => expect(p.locator(".resolved-seal")).toBeVisible({ timeout: 10000 })));
    await pageA.waitForTimeout(150);
    await pageA.screenshot({ path: `${outDir}/resolved-beat-a.png` });
    await expect(pageA.locator(".guide .reply")).toBeVisible({ timeout: 10000 });
    await expect(pageB.locator(".guide .reply")).toBeVisible({ timeout: 10000 });
    record("Mutual acceptance shows resolved confirmation beat and advances both clients smoothly");

    // 13. Details disclosure works on incoming screen and exposes original evidence + decline without counteroffer!
    await pageA.locator(".option-card").first().click();
    await pageA.getByRole("button", { name: "Send to Participant B" }).click();
    await expect(pageB.locator(".guide.is-incoming-screen")).toBeVisible({ timeout: 10000 });
    await pageB.getByRole("button", { name: "Details", exact: true }).click();
    await expect(pageB.getByRole("button", { name: "Decline without counteroffer" })).toBeVisible();
    await pageB.getByRole("button", { name: "Decline without counteroffer" }).click();
    await expect(pageB.locator(".guide .reply")).toBeVisible({ timeout: 10000 });
    await expect(pageA.locator(".guide .reply")).toBeVisible({ timeout: 10000 });
    await expect(pageA.locator(".resolved-note")).toContainText(/declined/i);
    record("Details sheet preserves evidence and allows declining without counteroffer");

    await resolveTogether(pageA, pageB);
    await expect(pageB.locator(".stage--agreement")).toBeVisible({ timeout: 12000 });
    await pageA.locator(".confirm-card--a").click();
    await expect(pageB.locator(".confirm-card--a input")).toBeChecked({ timeout: 12000 });
    await pageB.locator(".confirm-card--b").click();
    await expect(pageA.locator(".stage--agreement.is-complete")).toBeVisible({ timeout: 12000 });
    await expect(pageA.locator(".agreement-meta-pills")).toContainText(/PAKKA-[A-F0-9]{10}/);
    expect(await pageB.locator(".agreement-meta-pills").innerText()).toEqual(await pageA.locator(".agreement-meta-pills").innerText());
    record("Final confirmation and receipt match on two devices");

    // Clean up test room.
    await pageA.evaluate(
      ({ id, tok }) =>
        fetch(`/api/rooms/${id}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${tok}` },
        }),
      { id: roomId, tok: tokenA },
    );

    // 14. In-person mode preserved (smoke test via classic flow with cached demo snapshot)!
    const ctxIn = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const pageIn = await ctxIn.newPage();
    await pageIn.goto(BASE);
    await pageIn.getByText("Try an example").click();
    await expect(pageIn.locator(".guide .reply")).toBeVisible({ timeout: 10000 });
    await pageIn.locator(".option-card").first().click();
    await expect(pageIn.locator(".proposal .btn")).toContainText("Participant A");
    await pageIn.locator(".proposal .btn").click();
    await expect(pageIn.locator(".proposal .btn")).toContainText("Participant B");
    await pageIn.locator(".proposal .btn").click();
    await expect(pageIn.locator(".guide.is-resolved-screen")).toBeVisible({ timeout: 8000 });
    await ctxIn.close();
    record("In-person shared-device mode & interactive judge demo preserved");

    // The test never targets a deployment or a shared store.

    expect(errors, `Page errors: ${errors.join(" | ")}`).toEqual([]);
    console.log("\nSUMMARY:");
    results.forEach((r) => console.log(r));
    console.log(`\nALL ${results.length} ACCEPTANCE CHECKS PASSED!`);
    await ctxA.close();
    await ctxB.close();
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error("ONLINE MEDIATION ACCEPTANCE FAILED:", e);
  process.exitCode = 1;
});
