import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { getCurrentCycleRound } from "../../api/cycles";
import useChama from "../../hooks/useChama";
import useCycles from "../../hooks/useCycles";
import { getChamaMembers, getChamaFinancialSummary } from "../../api/chamas";

const panel = "space-y-2 rounded-xl border border-slate-100 bg-white p-5";
const money = new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
});
const kenyaDate = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
});

const payoutLabels = {
    pending: "Processing with Safaricom",
    sent: "Awaiting recipient confirmation",
    confirmed: "Receipt confirmed",
    failed: "Transfer failed",
    rejected: "Recipient rejected the payout",
};

function RoundInsight({ cycle }) {
    const [round, setRound] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;

        getCurrentCycleRound(cycle.id)
            .then((data) => {
                if (!cancelled) setRound(data);
            })
            .catch(() => {
                if (!cancelled) setError("Unable to load this round’s financial summary.");
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [cycle.id]);

    if (loading) return <p className="text-sm text-muted">Loading round…</p>;
    if (error) return <p role="alert" className="text-sm text-red-700">{error}</p>;
    if (!round) return <p className="text-sm text-muted">No current round found.</p>;

    const { paid_count: paid, contribution_count: total, payout_status: payoutStatus } = round;
    const baseAmount = Number(cycle.contribution_amount);
    const overdue = paid < total && round.due_date < kenyaDate.format(new Date());
    const payoutProblem = payoutStatus === "failed" || payoutStatus === "rejected";
    const payoutLabel = payoutLabels[payoutStatus] ?? (
        round.status === "collected"
            ? "Ready for the treasurer to send"
            : "Waiting for contributions"
    );

    return (
        <>
            <div className="grid gap-4 md:grid-cols-2">
                <section className={panel}>
                    <h2 className="font-semibold text-ink">Round {round.round_number}</h2>
                    <p className="text-sm text-muted">Due {round.due_date}</p>
                    <p className="text-lg font-semibold text-ink">
                        {money.format(paid * baseAmount)} of {money.format(total * baseAmount)}
                    </p>
                    <p className="text-sm text-muted">
                        {paid} of {total} contributions paid. Amounts exclude late penalties.
                    </p>
                </section>

                <section className={panel}>
                    <h2 className="font-semibold text-ink">Payout status</h2>
                    <p className="text-sm text-muted">
                        Recipient: {round.recipient_username}
                    </p>
                    <p className="font-medium text-ink">{payoutLabel}</p>
                </section>
            </div>

            {(overdue || payoutProblem) && (
                <section className={`${panel} bg-orange-light`}>
                    <h2 className="font-semibold text-ink">Needs attention</h2>
                    {overdue && (
                        <p className="text-sm text-ink">
                            Overdue contributions: {total - paid}
                        </p>
                    )}
                    {payoutProblem && (
                        <p className="text-sm text-ink">
                            {payoutLabel}. Follow up with the treasurer.
                        </p>
                    )}
                </section>
            )}
        </>
    );
}

function FinancialInsight({ chamaId, chamaName }) {
    const { cycles, loading, error } = useCycles(chamaId);
    const cycle = cycles.find(({ status }) => status === "active");

    return (
        <>
            <h1 className="text-2xl font-bold text-ink">{chamaName} · Financial Insight</h1>

            {loading ? (
                <p className="text-sm text-muted">Loading cycle…</p>
            ) : error ? (
                <p role="alert" className="text-sm text-red-700">{error}</p>
            ) : cycle ? (
                <RoundInsight key={cycle.id} cycle={cycle} />
            ) : (
                <p className="text-sm text-muted">This chama has no active savings cycle.</p>
            )}
            <ChamaTransactions chamaId={chamaId} />
            <MembershipHistory chamaId={chamaId} />
            <Link
                to={`/dashboard/chamas/${chamaId}/cycles`}
                className="inline-block text-sm font-semibold text-ink underline"
            >
                View cycles and history
            </Link>
        </>
    );
}

function ChamaTransactions({ chamaId }) {
    const [summary, setSummary] = useState(null);
    const [error, setError] = useState("");

    useEffect(() => {
        let ignore = false;

        getChamaFinancialSummary(chamaId)
            .then((data) => {
                if (!ignore) setSummary(data);
            })
            .catch((error) => {
                if (!ignore) {
                    setError(error.response?.data?.detail || "Unable to load transaction totals.");
                }
            });

        return () => {
            ignore = true;
        };
    }, [chamaId]);

    const totals = [
        ["Confirmed contributions", summary?.confirmed_contributions],
        ["Confirmed payouts", summary?.confirmed_payouts],
        ["Payouts awaiting receipt", summary?.awaiting_receipt],
        ["Disputed payouts", summary?.disputed_payouts],
    ];

    return (
        <section className={panel}>
            <h2 className="font-semibold text-ink">Chama transactions</h2>
            <p className="text-sm text-muted">Totals across all savings cycles.</p>

            {error ? (
                <p role="alert" className="text-sm text-red-700">{error}</p>
            ) : !summary ? (
                <p className="text-sm text-muted">Loading transaction totals…</p>
            ) : (
                <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {totals.map(([label, amount]) => (
                        <div key={label} className="rounded-lg bg-powder-light p-4">
                            <dt className="text-sm text-muted">{label}</dt>
                            <dd className="mt-1 text-lg font-semibold text-ink">
                                {money.format(amount)}
                            </dd>
                        </div>
                    ))}
                </dl>
            )}
        </section>
    );
}

function MembershipHistory({ chamaId }) {
    const [page, setPage] = useState(1);
    const [result, setResult] = useState(null);
    const [error, setError] = useState("");
    const loading = !error && result?.page !== page;

    useEffect(() => {
        let ignore = false;

        getChamaMembers(chamaId, true, page)
            .then((data) => {
                if (!ignore) {
                    setResult({
                        page,
                        members: Array.isArray(data) ? data : data.results,
                        hasNext: Boolean(data.next),
                    });
                }
            })
            .catch((error) => {
                if (!ignore) {
                    setError(error.response?.data?.detail || "Unable to load membership history.");
                }
            });

        return () => {
            ignore = true;
        };
    }, [chamaId, page]);

    function changePage(nextPage) {
        setError("");
        setPage(nextPage);
    }

    return (
        <details className={panel}>
            <summary className="cursor-pointer font-semibold text-ink">
                Membership history
            </summary>

            {loading ? (
                <p className="text-sm text-muted">Loading members…</p>
            ) : error ? (
                <p role="alert" className="text-sm text-red-700">{error}</p>
            ) : result.members.length === 0 ? (
                <p className="text-sm text-muted">No membership records yet.</p>
            ) : (
                <ul className="divide-y divide-slate-100 text-sm">
                    {result.members.map((member) => (
                        <li key={member.membership_id} className="flex flex-wrap justify-between gap-2 py-3">
                            <span className="font-medium text-ink">{member.username}</span>
                            <span className="capitalize text-muted">
                                {member.is_active ? `Current · ${member.role}` : "Former member"}
                            </span>
                        </li>
                    ))}
                </ul>
            )}

            {(page > 1 || result?.hasNext) && (
                <div className="flex items-center gap-4 text-sm">
                    <button
                        type="button"
                        disabled={loading || page === 1}
                        onClick={() => changePage(page - 1)}
                        className="font-semibold text-ink underline disabled:opacity-40"
                    >
                        Previous
                    </button>
                    <span className="text-muted">Page {page}</span>
                    <button
                        type="button"
                        disabled={loading || Boolean(error) || !result?.hasNext}
                        onClick={() => changePage(page + 1)}
                        className="font-semibold text-ink underline disabled:opacity-40"
                    >
                        Next
                    </button>
                </div>
            )}
        </details>
    );
}
export default function ChamaFinancialInsight() {
    const { chamaId } = useParams();
    const { chama, loading, error } = useChama(chamaId);

    return (
        <div className="mx-auto max-w-5xl space-y-5">
            <Link
                to={`/dashboard/chamas/${chamaId}`}
                className="text-sm text-muted hover:text-ink"
            >
                ← Back to chama
            </Link>

            {loading ? (
                <p className="text-sm text-muted">Loading chama…</p>
            ) : error ? (
                <p role="alert" className="text-sm text-red-700">{error}</p>
            ) : chama?.my_role === "chairperson" ? (
                <FinancialInsight key={chamaId} chamaId={chamaId} chamaName={chama.name} />
            ) : (
                <p className="text-sm text-muted">
                    Financial Insight is available to this chama’s chairperson.
                </p>
            )}
        </div>
    );
}
