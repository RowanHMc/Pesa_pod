import { useState } from "react";
import { confirmPayment, rejectPayment } from "../../api/payments";
import { startB2CPayout, getB2CPayoutDetails } from "../../api/payouts";
import usePendingPayments from "../../hooks/usePendingPayments";
import usePayouts from "../../hooks/usePayouts";
import useTreasurerOverview from "../../hooks/useTreasurerOverview";

const panel = "space-y-3 rounded-xl border border-slate-100 bg-white p-5";
const button =
    "rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-powder-light disabled:opacity-50";

const currency = new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
});

const payoutMessages = {
    pending: "Waiting for Safaricom’s result.",
    sent: "Waiting for the recipient to confirm receipt.",
    confirmed: "The recipient confirmed receipt.",
    failed: "The transfer failed.",
    rejected: "The recipient reported that they did not receive the payout.",
};

export default function TreasurerDashboard({ chama, cycle }) {
    const [refreshVersion, setRefreshVersion] = useState(0);
    const [busy, setBusy] = useState(false);
    const [actionError, setActionError] = useState("");
    const [payoutDetails, setPayoutDetails] = useState(null);
    const [payoutPhone, setPayoutPhone] = useState("");

    const overview = useTreasurerOverview(cycle, refreshVersion);
    const { round, contributions, confirmedAmount, expectedAmount, overdueCount } = overview;
    const review = usePendingPayments(round ? chama.chama_id : null, round?.id);
    const payoutData = usePayouts(chama.chama_id);

    const currentPayout = payoutData.payouts.find((payout) => payout.round === round?.id);
    const payoutStatus = currentPayout?.status ?? round?.payout_status;
    const canSend = round?.status === "collected"
        && !payoutData.loading
        && !payoutData.error
        && !["pending", "sent", "confirmed"].includes(payoutStatus);

    async function runAction(action) {
        if (busy) return;
        setBusy(true);
        setActionError("");

        try {
            await action();
        } catch (error) {
            setActionError(
                error.response?.data?.detail ||
                error.response?.data?.reference?.[0] ||
                "Couldn’t complete the action. Check the current status before retrying.",
            );
        } finally {
            review.refetch();
            await payoutData.refreshPayouts();
            setRefreshVersion((version) => version + 1);
            setBusy(false);
        }
    }

    async function openPayoutForm() {
        if (busy || !canSend) return;

        setBusy(true);
        setActionError("");

        try {
            const details = await getB2CPayoutDetails(round.id);
            setPayoutDetails({ ...details, roundId: round.id });
            setPayoutPhone(details.phone_number ?? "");
        } catch (error) {
            setActionError(
                error.response?.data?.detail || "Couldn’t load the payout details.",
            );
        } finally {
            setBusy(false);
        }
    }

    function sendPayout(event) {
        event.preventDefault();
        const phone = payoutPhone.trim();

        if (busy || !canSend || !phone || payoutDetails?.roundId !== round.id) return;

        const confirmed = window.confirm(
            `Send ${currency.format(Number(payoutDetails.amount))} for ` +
            `${payoutDetails.recipient_username} to ${phone} in the Daraja sandbox?`,
        );
        if (!confirmed) return;

        void runAction(async () => {
            await startB2CPayout(round.id, phone);
            setPayoutDetails(null);
        });
    }

    function rejectReport(paymentId) {
        const reason = window.prompt("Why are you rejecting this payment report?")?.trim();
        if (reason) void runAction(() => rejectPayment(paymentId, reason));
    } 

    function recordExternalPayout(event) {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const reference = data.get("reference").trim();

        if (!reference) {
            setActionError("Enter the reference for the transfer already made.");
            return;
        }

        if (window.confirm("Record this payout as already sent?")) {
            void runAction(() => payoutData.createPayout(round.id, data.get("method"), reference));
        }
    }

    if (!round) {
        return (
            <p className="py-3 text-sm text-muted">
                {overview.error || (overview.loading ? "Loading round…" : "No current round.")}
            </p>
        );
    }

    return (
        <div className="space-y-4 pt-2 text-ink">
            {actionError && <p role="alert" className="text-sm text-red-700">{actionError}</p>}
            {overview.error && <p role="alert" className="text-sm text-red-700">{overview.error}</p>}

            <section className={panel}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-bold">Round {round.round_number}</h2>
                    <button type="button" className={button} disabled={busy || overview.loading}
                        onClick={() => void runAction(() => payoutData.refreshPayouts())}>
                        Refresh status 
                    </button>
                </div>
                <p className="text-sm text-muted">Due {round.due_date} · Recipient {round.recipient_username}</p>
                <p className="text-lg font-semibold">
                    {currency.format(confirmedAmount)} of {currency.format(expectedAmount)} collected
                </p>
                {overdueCount > 0 && (
                    <p className="text-sm text-red-700">Overdue contributions: {overdueCount}</p>
                )}
            </section>

            <section className={panel}>
                <h2 className="font-bold">Current payout</h2>
                <p className="text-sm text-muted">
                    {payoutMessages[payoutStatus] ||
                        (canSend ? "All contributions are in. Ready to send." : "Available once the round is collected.")}
                </p>
                {currentPayout && (
                    <p className="text-sm">{currency.format(Number(currentPayout.amount))}</p>
                )}
                {payoutData.error && <p role="alert" className="text-sm text-red-700">{payoutData.error}</p>}
                {canSend && (
                    <>
                    {payoutDetails?.roundId === round.id ? (
                        <form onSubmit={sendPayout} className="space-y-3">
                            <p className="text-sm text-muted">
                                Sandbox payout · {payoutDetails.recipient_username} ·{" "}
                                {currency.format(Number(payoutDetails.amount))}
                            </p>

                            <label className="block text-sm font-semibold text-ink">
                                M-Pesa destination number
                                <input
                                    type="tel"
                                    value={payoutPhone}
                                    onChange={(event) => setPayoutPhone(event.target.value)}
                                    autoComplete="off"
                                    required
                                    disabled={busy}
                                    className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2"
                                />
                            </label>

                            <div className="flex flex-wrap gap-2">
                                <button
                                    type="submit"
                                    disabled={busy || overview.loading || !payoutPhone.trim()}
                                    className={`${button} bg-orange-light text-ink`}
                                >
                                    {busy ? "Sending…" : "Send payout"}
                                </button>
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => setPayoutDetails(null)}
                                    className={button}
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    ) : (
                        <button
                            type="button"
                            disabled={busy || overview.loading}
                            onClick={openPayoutForm}
                            className={`${button} bg-orange-light text-ink`}
                        >
                            Send M-Pesa payout
                        </button>
                    )}
                        <details className="text-sm">
                            <summary className="cursor-pointer font-medium">Record an external payout</summary>
                            <form onSubmit={recordExternalPayout} className="mt-3 flex flex-wrap gap-2">
                                <select name="method" aria-label="Payout method" className={button}>
                                    <option value="mpesa">M-Pesa</option>
                                    <option value="bank">Bank transfer</option>
                                    <option value="cash">Cash</option>
                                </select>
                                <input name="reference" aria-label="Transfer reference"
                                    placeholder="Transfer reference" maxLength={100} required className={button} />
                                <button type="submit" disabled={busy || overview.loading} className={button}>
                                    Record payout
                                </button>
                            </form>
                        </details>
                    </>
                )}
            </section>

            <details className={panel} open>
                <summary className="cursor-pointer font-semibold">Manual payment reports</summary>
                {review.loading ? (
                    <p className="text-sm text-muted">Loading reports…</p>
                ) : review.error ? (
                    <p role="alert" className="text-sm text-red-700">{review.error}</p>
                ) : review.payments.length === 0 ? (
                    <p className="text-sm text-muted">No reports awaiting review.</p>
                ) : (
                    <ul className="divide-y divide-slate-100">
                        {review.payments.map((payment) => (
                            <li key={payment.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                                <div>
                                    <p className="font-medium">{payment.reported_by_username}</p>
                                    <p className="text-sm text-muted">
                                        {currency.format(Number(payment.amount))} · {payment.method} · {payment.reference}
                                    </p>
                                </div>
                                <div className="flex gap-2">
                                    <button type="button" disabled={busy} className={button}
                                        onClick={() => void runAction(() => confirmPayment(payment.id))}>
                                        Approve
                                    </button>
                                    <button type="button" disabled={busy} className={`${button} text-red-700`}
                                        onClick={() => rejectReport(payment.id)}>
                                        Reject
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </details>

            <details className={panel}>
                <summary className="cursor-pointer font-semibold">Member contributions</summary>
                <ul className="divide-y divide-slate-100 text-sm">
                    {contributions.map((item) => (
                        <li key={item.id} className="flex flex-wrap justify-between gap-2 py-2">
                            <span>{item.member_username}</span>
                            <span className="capitalize text-muted">
                                {currency.format(Number(item.total_due ?? item.amount_due))} · {item.status}
                            </span>
                        </li>
                    ))}
                </ul>
            </details>

            <details className={panel}>
                <summary className="cursor-pointer font-semibold">Payout history</summary>
                {payoutData.payouts.length === 0 ? (
                    <p className="text-sm text-muted">No payout records yet.</p>
                ) : (
                    <ul className="divide-y divide-slate-100 text-sm">
                        {payoutData.payouts.map((payout) => (
                            <li key={payout.id} className="py-2">
                                Round {payout.round_number} · {payout.recipient_username}
                                {" · "}{currency.format(Number(payout.amount))}
                                {" · "}<span className="capitalize">{payout.status}</span>
                                {payout.reference && <p className="text-muted">{payout.reference}</p>}
                            </li>
                        ))}
                    </ul>
                )}
            </details>
        </div>
    );
}