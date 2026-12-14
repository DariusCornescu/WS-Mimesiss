import type { Payment } from "@/types/models";
import { Counter, IssuedTicket, Payment as PaymentModel, Ticket } from "@/models";
import { requireRole } from "@/lib/auth";
import connectDB from "@/lib/mongodb";

type ManualPaymentInput = Partial<Payment> & {
	paymentType?: "ticket" | "workshop" | "other";
};

export async function createTicketPayment(paymentData: ManualPaymentInput): Promise<Payment> {
	await requireRole("admin");
	await connectDB();

	const ticketDoc = paymentData.ticketId
		? await Ticket.findById(paymentData.ticketId).lean()
		: null;
	const quantity = Math.max(1, paymentData.quantity ?? 1);
	const ticketCategory = paymentData.ticketCategory ?? ticketDoc?.category ?? "workshop";
	const ticketType = paymentData.ticketType || ticketDoc?.type || "manual";
	const ticketTitle = ticketDoc?.title || ticketType;
	const status = paymentData.status ?? "completed";
	const paymentType = paymentData.paymentType ?? "ticket";

	const payment = new PaymentModel({
		...paymentData,
		quantity,
		ticketCategory,
		ticketType,
		status,
		fulfillmentComplete: status === "completed",
		stripeSessionId:
			paymentData.stripeSessionId || `manual_${Date.now()}_${paymentData.clerkId ?? "admin"}`,
	});
	await payment.save();

	const isAddOn = Boolean(ticketDoc && (ticketDoc.extraWorkshops ?? 0) > 0);
	if (
		status === "completed" &&
		paymentType === "ticket" &&
		(ticketCategory === "workshop" || ticketCategory === "ball") &&
		!isAddOn
	) {
		const sequence = await Counter.findOneAndUpdate(
			{ _id: "issuedTicket" },
			{ $inc: { seq: quantity } },
			{ upsert: true, new: true },
		);
		const firstNumber = sequence!.seq - quantity + 1;
		const baseAmount = payment.amount;
		const paymentId = String(payment._id);
		const ticketTypeId = String(payment.ticketId || ticketDoc?._id || payment._id);

		for (let i = 0; i < quantity; i++) {
			await IssuedTicket.create({
				ticketNumber: firstNumber + i,
				clerkId: payment.clerkId,
				paymentId,
				ticketTypeId,
				ticketTitle,
				ticketType,
				category: ticketCategory,
				pricePerTicket:
					Math.floor(baseAmount / quantity) + (i < baseAmount % quantity ? 1 : 0),
				currency: payment.currency || "RON",
			});
		}
	}

	return JSON.parse(JSON.stringify(payment)) as Payment;
}
