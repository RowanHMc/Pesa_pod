import api from "./axios";

export const getPendingPayments = async (chamaId) => {
    const response = await api.get("transactions/payments/", {
        params: {
            status: "pending",
            chama: chamaId,
            round: roundId, 
            manual_only: "true",
        },
    });

    return response.data;
};

export const getMyPayments = async () => {
    const response = await api.get("transactions/payments/");
    return response.data;
};
// Member reports an externally made contribution payment.
export const reportPayment = async (contributionId, amount, method, reference) => {
    const response = await api.post("transactions/payments/", {
        contribution: contributionId,
        amount,
        method,
        reference,
    });

    return response.data;
};
export const confirmPayment = async (paymentId) => {
    const response = await api.post(
        `transactions/payments/${paymentId}/confirm/`
    );

    return response.data;
};

export const rejectPayment = async (paymentId, rejectionReason) => {
    const response = await api.post(
        `transactions/payments/${paymentId}/reject/`,
        {
            rejection_reason: rejectionReason,
        }
    );

    return response.data;
};

export const startStkPayment = async (contributionId, phoneNumber) => {
    const response = await api.post(
        `transactions/contributions/${contributionId}/stk-push/`,
        { phone_number: phoneNumber },
    );
    return response.data;
};

export const refreshStkPayment = async (paymentId) => {
    const response = await api.post(
        `transactions/payments/${paymentId}/stk-status/`,
    );
    return response.data;
};
