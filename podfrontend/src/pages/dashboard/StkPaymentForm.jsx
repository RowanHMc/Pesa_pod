import { useState } from "react";
import { refreshStkPayment, startStkPayment } from "../../api/payments";

const button =
    "rounded-lg bg-orange-light px-4 py-2 text-sm font-semibold text-ink ring-1 ring-orange hover:bg-orange/20 disabled:opacity-50";

export default function StkPaymentForm({
    contribution,
    initialPhone = "",
    existingPayment = null,
    onConfirmed,
}) {
    const [phone, setPhone] = useState(initialPhone);
    const [payment, setPayment] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const attempt = payment ?? existingPayment;
    const pending = attempt?.status === "pending";
    const paid = contribution.status === "paid" || attempt?.status === "confirmed";

    async function updatePayment(request) {
        setBusy(true);
        setError("");

        try {
            const result = await request();
            setPayment(result);

            if (result.status === "confirmed") {
                await onConfirmed?.();
            }
        } catch (error) {
            const data = error.response?.data;

            // The start endpoint can return a failed attempt with HTTP 502.
            if (data?.id && data.status === "failed") setPayment(data);

            setError(
                data?.phone_number?.[0] ||
                    data?.detail ||
                    data?.daraja_result_description ||
                    "Couldn’t update the payment. Check its status before trying again.",
            );
        } finally {
            setBusy(false);
        }
    }

    function handleSubmit(event) {
        event.preventDefault();
        if (busy || pending || paid) return;
        void updatePayment(() => startStkPayment(contribution.id, phone.trim()));
    }

    return (
        <div className="space-y-3">
            {paid ? (
                <p role="status" className="text-sm font-semibold text-green-700">
                    Contribution paid.
                </p>
            ) : pending ? (
                <>
                    <p role="status" className="text-sm text-muted">
                        {attempt.checkout_request_id
                            ? "Check your phone for the M-Pesa prompt. After paying, check the status here."
                            : "This payment is pending. Check its status before trying again."}
                    </p>
                    <button
                        type="button"
                        disabled={busy}
                        className={button}
                        onClick={() => void updatePayment(() => refreshStkPayment(attempt.id))}
                    >
                        {busy ? "Checking…" : "Check payment status"}
                    </button>
                </>
            ) : (
                <form onSubmit={handleSubmit} className="space-y-3">
                    {attempt?.status === "failed" && (
                        <p className="text-sm text-red-700">
                            {attempt.daraja_result_description || "The payment failed. You can try again."}
                        </p>
                    )}
                    <label className="block text-sm font-semibold text-ink">
                        M-Pesa phone number
                        <input
                            type="tel"
                            autoComplete="tel"
                            value={phone}
                            onChange={(event) => setPhone(event.target.value)}
                            placeholder="07XXXXXXXX"
                            required
                            className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2"
                        />
                    </label>
                    <button type="submit" disabled={busy || !phone.trim()} className={button}>
                        {busy ? "Requesting prompt…" : "Pay with M-Pesa"}
                    </button>
                </form>
            )}

            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        </div>
    );
}